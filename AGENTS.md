# Agent Instructions

This repository is a pnpm monorepo for **Introkind** (a personal networking concierge). It is developed both on Replit and in external editors/agents (Cursor, Claude Code, Codex, VS Code, etc.).

## Key Locations

- Frontend (React + Vite + Wouter + React Query): `artifacts/network-agent`
- Backend (Express 5 + Drizzle + PostgreSQL): `artifacts/api-server/src`
- Chrome companion extension source: `artifacts/api-server/companion`
- OpenAPI contract & generated clients: `lib/api-spec/openapi.yaml`, `lib/api-zod`, `lib/api-client-react`
- Database schema: `lib/db/src/schema`
- Shared OpenAI client: `lib/integrations-openai-ai-server`
- Detailed product & operational rules: `replit.md` and `docs/operations.md`

## Commands

- Use `pnpm` (never `npm` or `yarn`).
- `pnpm run typecheck` — Full monorepo typecheck
- `pnpm test` — API server & companion test suite
- `pnpm run codegen` — Regenerate Zod schemas and React Query hooks after editing `lib/api-spec/openapi.yaml`
- `pnpm run db:push` — Push Drizzle schema changes to the configured development `DATABASE_URL`
- `pnpm run dev:api` / `pnpm run dev:web` — Run local API (`:8080`) and Vite frontend (`:5173`, proxying `/api` to `:8080`)

## Core Constraints

- **Keep Replit compatibility intact:** Do not break `REPL_ID`-gated plugins, `PORT`/`BASE_PATH` env overrides, or `AI_INTEGRATIONS_OPENAI_*` precedence.
- **Never commit secrets:** Keep `.env` and `.env.local` untracked.
- **Contract-first API:** When changing API endpoints or payloads, update `lib/api-spec/openapi.yaml` and run `pnpm run codegen`.
- **Owner isolation & safety:** All workspace records are owner-scoped; live outreach starts OFF and requires explicit user approval. Never bypass guardrails or send live messages in tests.
