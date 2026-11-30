# Orbit — Your networking agent

A private, goal-driven networking prototype for finding relevant people and turning introductions into conversations.

## Run & verify

- Managed API workflow: `artifacts/api-server: API Server`
- Managed web workflow: `artifacts/network-agent: web`
- `pnpm run typecheck` — all packages
- `pnpm --filter @workspace/api-server test` — queue safeguards, suppression, data isolation
- `pnpm --filter @workspace/api-spec run codegen` — regenerate clients and validation
- `pnpm --filter @workspace/db run push` — development schema only
- Workflows supply `PORT` and frontend `BASE_PATH`. Do not hardcode ports or start duplicate servers.

## Stack & locations

- React + Vite + Wouter + React Query frontend: `artifacts/network-agent`
- Express backend: `artifacts/api-server/src`
- OpenAPI contract: `lib/api-spec/openapi.yaml`
- Database schema: `lib/db/src/schema`; private state and transactional operations: API `lib/orbit/store.ts`
- Clerk-managed sign-in; browser cookies authenticate the web app.
- AI uses Replit AI Integrations through the shared OpenAI SDK package.
- Unpacked Chrome companion source: `artifacts/api-server/companion`; downloadable from Connections.

## Product

- Branching multiple-choice profile onboarding; documents optional. An uploaded document automatically prefills editable name, headline and bio fields rather than requiring manual copying. Unknown facts stay blank and existing user-written edits are preserved.
- Goal campaigns with strategies, source-backed contact research, sample approval, personalization and follow-ups.
- Manual approvals or Auto mode, with per-goal overrides, daily limits, exclusions, pause and an activity log.
- Separate queued, running, confirmed-delivered, failed and uncertain states.
- LinkedIn uses the user's own browser. Gmail/Calendar use a per-user OAuth authorization, not a shared mailbox.
- Replies stop outreach sequences; opt-outs suppress the same identity across the workspace.
- Auto mode can draft replies using real available calendar slots and propose/book only an unambiguously accepted, previously offered slot.

## Operational constraints

- Live sending starts OFF. The first test's exact recipient and message must be approved before enabling sending; only that action may run until its delivery is confirmed.
- Never send test outreach without the user's explicit recipient/message approval.
- Never label an action sent without platform confirmation or explicit user verification of an uncertain result.
- Never automatically retry an uncertain send. Pause cannot recall a send already dispatched.
- Every user record is owner-scoped. Row locks serialize state changes and queue claims.
- LinkedIn passwords, cookies and session tokens are never collected. Stop on verification, restriction, premium gates or unknown UI; do not bypass them.
- Calendar/Gmail are unavailable until Google OAuth credentials are configured and a user connects.
- Optional document uploads use private App Storage. Signed uploads, authenticated downloads, PDF/DOCX/TXT extraction, anonymous-read protection, browser CORS and deletion have been verified. Run `pnpm --filter @workspace/api-server test:storage` for a storage round-trip check with disposable fixtures.
- Signed-out example workspace is fictional and read-only, never copied into a user's real records.
- This is a private prototype, not a production launch. Consult `docs/operations.md` before live tests.
