# Deploy Introkind

Keep GitHub as the source of truth. The root `Dockerfile` builds one image containing the web UI, API, and in-process queue worker. GitHub Actions publishes `ghcr.io/taemed/introkind:latest` and short-SHA tags from `main`. Keep secrets in your hosting platform, not in Git or Docker build arguments.

## 1. Supabase Postgres

Create a Supabase project. Under **Connect**, copy the **session pooler** URI (port `5432`, useful from IPv4 hosts) or the **direct connection** URI (use it where IPv6 is available). Set that URI as `DATABASE_URL` and use TLS (`sslmode=require`). Do **not** use the transaction pooler (port `6543`): Introkind uses a long-lived `pg.Pool`. Use a direct or session connection for migration, too.

For a new install, set `DATABASE_URL` for the target and run `pnpm run db:push` from the repository. For a migration, restore into a fresh target before running schema changes. Back up the source, stop the old app and worker for the final dump, and set the two connection strings securely in your shell. The restore list skips creating or commenting on `public`, which Supabase already provides:

```sh
pg_dump --format=custom --schema=public --file=introkind.dump "$REPLIT_DATABASE_URL"
pg_restore --list introkind.dump \
  | sed -E '/ (SCHEMA - public|COMMENT - SCHEMA public) /s/^/;/' > introkind.restore-list
pg_restore --dbname="$SUPABASE_DATABASE_URL" --no-owner --no-privileges \
  --exit-on-error --single-transaction --use-list=introkind.restore-list introkind.dump
```

Use PostgreSQL client tools compatible with the source version. Treat the dump as private data. Verify restored workspace counts before cutover. A database restore moves document records, not file bytes: copy the existing Replit objects separately to R2 with matching keys. For example, a saved `/objects/uploads/<id>` path needs the R2 key `uploads/<id>`; strip the Replit bucket and private directory prefix, not `uploads/`.

## 2. Cloudflare R2

Create a **private** bucket in the Cloudflare R2 dashboard. Generate an R2 S3 API token with **Object Read & Write** access scoped to that bucket. Use the account ID, the token’s S3 access key ID and secret access key, and the bucket name as `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, and `R2_BUCKET` respectively. Set all four outside Replit. On Replit, `REPL_ID` still selects the sidecar.

Under the bucket’s **CORS Policy**, allow the exact production app origin (scheme and host, no trailing slash), `PUT`, `GET`, and `HEAD`, and the `Content-Type` request header. R2 handles the browser’s `OPTIONS` preflight from that policy; do not list `OPTIONS` as an allowed method.

```json
[
  {
    "AllowedOrigins": ["https://app.example.com"],
    "AllowedMethods": ["PUT", "GET", "HEAD"],
    "AllowedHeaders": ["Content-Type"]
  }
]
```

To verify CORS, set `APP_ORIGIN` to that same origin and run `pnpm --filter @workspace/api-server test:storage` with the R2 variables exported. It uploads and deletes disposable test files.

## 3. OpenAI or Azure OpenAI

- **Standard OpenAI:** Set `OPENAI_API_KEY`. Leave `OPENAI_BASE_URL` unset (or use `https://api.openai.com/v1/`). The default `OPENAI_MODEL` is `gpt-5.4-mini`.
- **Azure OpenAI:** Create a deployment for the model using **Data Zone Standard** or **Global Standard**, never Batch or Provisioned. Use the exact **deployment name** for `OPENAI_MODEL`, set `OPENAI_BASE_URL=https://<resource>.openai.azure.com/openai/v1/`, and set `OPENAI_API_KEY` to the Azure resource key.

Research uses the Responses API with web search. If Azure rejects the optional `include` field for search sources, Introkind retries once and uses URL citation annotations instead. Uncited contacts are still excluded, and the app’s metered budget is unchanged. On Replit, the injected `AI_INTEGRATIONS_OPENAI_*` settings retain precedence.

## 4. Clerk, Google OAuth, and the Chrome companion

- **Clerk:** Configure the final app domain on your Clerk production instance and complete the DNS/domain verification Clerk provides, including its Frontend API domain. Set `CLERK_PUBLISHABLE_KEY` and `CLERK_SECRET_KEY` from that instance in the hosting platform. Set `VITE_CLERK_PUBLISHABLE_KEY` to the same **public** publishable key before building the frontend; changing it at runtime does not rebuild Vite. Workspace ownership is keyed by Clerk user ID. If changing Clerk instances, plan user ID migration before cutover; a Postgres restore alone does not link new Clerk accounts to old workspaces.
- **Google OAuth (Gmail and Calendar):** In Google Cloud Console, add the exact authorized redirect URI `https://<domain>/api/orbit/connections/google/callback` to the OAuth web client. Set `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, and `GOOGLE_REDIRECT_URI` in the app settings. Keep the original `SESSION_SECRET` if migrating encrypted Google credentials; otherwise users must reconnect.
- **Chrome companion:** Ask users to change the app address in the extension popup to the new production URL and pair again if prompted. Keep live sending off while verifying the migration.

## 5. Deploy to Azure App Service

1. Create a **Linux Web App for Containers** on a **B1** App Service plan. Select Docker Hub or another registry (GHCR), with registry URL `https://ghcr.io` and image `ghcr.io/taemed/introkind:latest`. For a private GHCR package, configure registry credentials with permission to read it; the workflow’s `GITHUB_TOKEN` is for publishing, not for Azure to pull.
2. Add these settings under **Settings → Environment variables** (App Settings):

   | Setting | Value |
   | --- | --- |
   | `PORT`, `WEBSITES_PORT` | `8080` for both. `PORT` sets the listener; `WEBSITES_PORT` routes traffic to port `8080` for classic custom containers. If using a sidecar-enabled App Service, set the main container’s target port to `8080`. |
   | `NODE_ENV`, `SERVE_WEB` | `production`, `true` (also the image defaults). |
   | `DATABASE_URL` | Supabase session pooler or direct URI. |
   | `CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY` | Clerk production instance keys. |
   | `OPENAI_API_KEY`, `OPENAI_BASE_URL`, `OPENAI_MODEL` | Provider settings from step 3. |
   | `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET` | Private R2 bucket settings. |
   | `SESSION_SECRET` | Strong random secret for a new install, or the existing secret for migrated Google credentials. |
   | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI` | Set if enabling Gmail or Calendar. |
   | `INTROKIND_ADMIN_EMAILS` | Optional comma-separated allowlist of verified Clerk admin emails. |

3. Under **Configuration → General settings**, enable **Always On** so the worker stays alive without browser traffic. Set the App Service health check path to `/api/healthz`. Check that it returns `{"status":"ok"}`, then verify `/`, sign-in, and private uploads on the final domain. Do not enable live sending as a deployment check.
4. In GitHub Actions **Variables**, set `VITE_CLERK_PUBLISHABLE_KEY` before publishing the image (the workflow also accepts it as a secret, but the key is public). For automatic deployment, add `AZURE_WEBAPP_NAME` as a variable or secret and `AZURE_WEBAPP_PUBLISH_PROFILE` as a secret. If using publish-profile deployment, Azure must allow SCM basic authentication. Without a publish profile, the workflow still publishes the image and skips the Azure deployment. With it, the workflow deploys the new SHA-tagged image and restarts the app.

## 6. Move to Render later

Create a Render Blueprint from the same GitHub repository and `render.yaml`. It uses Docker and `/api/healthz`. Supply the environment variables when prompted, including the public `VITE_CLERK_PUBLISHABLE_KEY` for the Docker build. For standard OpenAI, enter `https://api.openai.com/v1/` if prompted for `OPENAI_BASE_URL`. Keep the same Supabase database and R2 bucket, and update the allowed origin, Clerk domain and Google redirect URI if the hostname changes.

Render **Free** spins down after inactivity. For the background worker, configure an HTTPS request to `/api/healthz` every **10 minutes** via [cron-job.org](https://cron-job.org/); this is not an uptime guarantee. **Starter** does not spin down for inactivity and needs no ping. Stop the old worker before cutting over to avoid two hosts working the same database.
