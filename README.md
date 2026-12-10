# Introkind

Introkind is a personal networking concierge monorepo built with React, Vite, Express, Drizzle ORM, PostgreSQL, Clerk, and OpenAI.

## Repository Structure

- `artifacts/network-agent` — React + Vite + Wouter + React Query frontend
- `artifacts/api-server` — Express 5 API server, background worker, and unpacked Chrome companion (`companion/`)
- `lib/api-spec` — OpenAPI 3.1 contract (`openapi.yaml`) and Orval codegen config
- `lib/api-client-react` — Generated React Query hooks
- `lib/api-zod` — Generated Zod request/response schemas
- `lib/db` — Drizzle ORM schema and PostgreSQL connection pool
- `lib/integrations-openai-ai-server` — Shared OpenAI client (supports `OPENAI_API_KEY` locally and Replit AI Integrations on Replit)

## Local Development (VS Code, Cursor, Claude Code, Codex, Terminal)

### Prerequisites

- **Node.js 20.12+** (tested on Node 24)
- **pnpm 10+** (`corepack enable && corepack prepare pnpm@latest --activate`)
- **PostgreSQL** (local Postgres, Docker, Neon, Supabase, etc.)
- A **Clerk** development application (`pk_test_...` and `sk_test_...`)
- An **OpenAI** API key (`OPENAI_API_KEY`)

### Quick Start

1. Install dependencies:
   ```bash
   pnpm install
   ```

2. Create your local environment file from the template:
   ```bash
   cp .env.example .env
   ```
   Fill in `DATABASE_URL`, `CLERK_PUBLISHABLE_KEY`, `VITE_CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY`, and `OPENAI_API_KEY`.

3. Push the database schema:
   ```bash
   pnpm run db:push
   ```

4. Start the API server and frontend in two terminals:
   ```bash
   pnpm run dev:api
   ```
   ```bash
   pnpm run dev:web
   ```

   - API server listens on `http://localhost:8080` by default.
   - Frontend listens on `http://localhost:5173` by default and automatically proxies `/api/*` requests to `http://127.0.0.1:8080` when running outside Replit.

## Common Commands

- `pnpm run typecheck` — Typecheck all workspace libraries and apps
- `pnpm run build` — Typecheck and build all packages
- `pnpm test` — Run API server unit/guardrail/companion tests
- `pnpm run db:push` — Push Drizzle schema changes to `DATABASE_URL`
- `pnpm run codegen` — Regenerate `lib/api-zod` and `lib/api-client-react` after editing `lib/api-spec/openapi.yaml`

## Platform Notes

- **Document uploads (App Storage):** Optional file uploads use Replit App Storage when running on Replit. Locally, leave `PRIVATE_OBJECT_DIR` unset; the app runs normally and onboarding/profile entry work without uploads.
- **Replit Vite plugins:** Replit-specific Vite plugins only load when `REPL_ID` is set, so local dev uses standard Vite behavior.
- **Safety constraints:** See `replit.md` and `docs/operations.md` for operational guardrails around outreach approvals, owner data isolation, and browser companion behavior.
