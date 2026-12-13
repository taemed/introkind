# Migration off Replit — plan and decisions

Last updated: 13 December 2026. This records decisions made with the owner so any
agent (Claude Code, Devin) can continue the work. Read alongside `docs/deploy.md`,
which has the step-by-step instructions.

## Goal

Own every part of the stack instead of depending on Replit-managed services.
GitHub (`taemed/introkind`) is the source of truth for code. Replit may still be
used as an editor, but the app must not depend on it.

## Decided target stack

| Piece | Service | Cost | Notes |
| --- | --- | --- | --- |
| Code + CI | GitHub, Actions, GHCR image `ghcr.io/taemed/introkind` | Free | Keep GitHub spending limit at $0. Free Packages storage is 500 MB shared with Actions artifacts; prune old image versions. |
| Hosting (now) | Azure App Service, Linux B1, Web App for Containers | ~$13/mo from Azure credits | **Always On must be enabled** so the in-process worker keeps running. |
| Hosting (after credits) | Render, via `render.yaml` | Free (with 10-min cron-job.org ping) or $7/mo Starter | Owner will pay for Starter once there are real active users. |
| Database | Supabase free | Free (500 MB) | Use the session pooler or direct connection, not the transaction pooler. Chosen over Neon because the worker queries every 30 s and would exhaust Neon's free compute hours. |
| File storage | Cloudflare R2 | Free (10 GB) | Private bucket; CORS for the app origin. |
| AI | Azure OpenAI via `OPENAI_BASE_URL` / `OPENAI_MODEL` | From Azure credits | Use Data Zone Standard or Global Standard deployments only, never Batch or Provisioned. gpt-5.4-mini hit a quota limit; fall back to another model and set `OPENAI_MODEL` if needed. |
| Sign-in | Owner's own Clerk app (free plan) | Free | See "Clerk" below. |

## Azure credits

- $200 Microsoft for Startups credits, **expire 10 March 2027**. More credits unlock
  after business verification on the Microsoft for Startups page in the Azure portal.
- Only Azure first-party services are covered (not Marketplace or third-party
  models). Keep resources in the sponsorship subscription and keep a budget alert.
- Plan to be off Azure hosting by early March unless more credits are unlocked.

## Clerk: fresh start (decided)

The current Clerk instance is Replit-managed (no external dashboard). The owner
decided **not** to migrate users: the few existing real users may lose their
accounts. Plan:

1. Create a Clerk app under the owner's own account; production instance on
   `introkind.com`, proxy URL `https://introkind.com/api/__clerk` (or Clerk DNS).
2. Start with a **fresh Supabase database** (`pnpm run db:push`), no `pg_dump`.
3. Remove `introkind.com` from the Replit deployment, then point it to the new host.
4. Email existing users that they need to create a new account and their old data
   was deleted.
5. After the new setup is verified, delete the Replit production database and
   unpublish the Replit app.

Workspaces are keyed by Clerk user ID; do not try to reuse old workspace rows.

## Status

- [x] Code on GitHub.
- [x] PR #1 merged: portable Docker image, R2 storage, single-port serving,
      configurable AI provider, deploy docs. Reviewed: 147/147 tests pass,
      typecheck clean, single-port serving smoke-tested.
- [ ] Own Clerk app + `VITE_CLERK_PUBLISHABLE_KEY` set as a GitHub Actions
      variable, then rebuild the image.
- [ ] Supabase project, R2 bucket, Azure OpenAI deployment.
- [ ] Azure App Service with GHCR pull credentials, all app settings, Always On.
- [ ] Domain move, user email, Replit shutdown.

## Follow-ups noticed in review

- Verify the first real Azure OpenAI call (client sends both `api-key` and Bearer).
- `render.yaml` is missing `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`,
  `GOOGLE_REDIRECT_URI` and `INTROKIND_ADMIN_EMAILS`.
- Consider an Actions step that prunes old GHCR image versions.

## Other decisions

- Netlify (owner has 3,300 credits) is for static sites only: marketing/landing
  page with waitlist form, privacy/terms, extension help. The app backend cannot
  run there because of the always-on worker.
- Feature suggestions: run `/suggest-features` in Claude Code. Accepted and
  rejected ideas are recorded in `docs/feature-ideas.md`.
