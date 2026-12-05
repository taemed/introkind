# Introkind — Your personal networking concierge

A private, goal-driven networking prototype for finding relevant people and turning introductions into conversations.

## Run & verify

- Managed API workflow: `artifacts/api-server: API Server`
- Managed web workflow: `artifacts/network-agent: web`
- `pnpm run typecheck` — all packages
- `pnpm --filter @workspace/api-server test` — queue safeguards, suppression, data isolation
- `PORT=20292 BASE_PATH=/ node artifacts/network-agent/scripts/check-concierge.mjs` — offline concierge rendering checks
- `PORT=20292 BASE_PATH=/ node artifacts/network-agent/scripts/check-instagram.mjs` — offline Instagram forms and first-send approval rendering
- `PORT=20292 BASE_PATH=/ node artifacts/network-agent/scripts/check-linkedin-profile.mjs` — offline onboarding import rendering and preservation of handwritten fields
- `PORT=20292 BASE_PATH=/ node artifacts/network-agent/scripts/check-onboarding-targeting.mjs` — city/industry/ICP choices, custom entries and broad-selection checks
- `PORT=20292 BASE_PATH=/ node artifacts/network-agent/scripts/check-network.mjs` — offline network directory, relationship evidence and demo privacy checks
- `PORT=20292 BASE_PATH=/ node artifacts/network-agent/scripts/check-admin.mjs` — offline admin report, adoption rates, unknown historical visits and user pagination
- `pnpm --filter @workspace/api-spec run codegen` — regenerate clients and validation
- `pnpm --filter @workspace/db run push` — development schema only
- Workflows supply `PORT` and frontend `BASE_PATH`. Do not hardcode ports or start duplicate servers.

## Stack & locations

- React + Vite + Wouter + React Query frontend: `artifacts/network-agent`
- Express backend: `artifacts/api-server/src`
- OpenAPI contract: `lib/api-spec/openapi.yaml`
- Database schema: `lib/db/src/schema`; private state and transactional operations: API `lib/orbit/store.ts`
- Clerk-managed sign-in; browser cookies authenticate the web app.
- `/admin` is read-only and owner-restricted. The server matches a freshly retrieved Clerk account's verified primary email against `INTROKIND_ADMIN_EMAILS` (server-only, comma-separated); absent configuration, unverified emails, or provider failures never grant access. Configure each deployment environment; do not hardcode account IDs or auto-promote the first signup.
- Admin accounts/signup dates come from the current Clerk instance, with complete bounded pagination (10,000 accounts / 100 pages maximum; incomplete reports fail explicitly). Workspace metrics are joined only to those accounts and project allowed counts, never credentials, message/document content or third-party contact details.
- Product activity is authenticated foreground app presence with server UTC dates and 90-day daily retention; no page text, browsing history or third-party analytics events. Workers, companion polling and workspace refreshes never count as active users. Previous visits cannot be reconstructed; history before tracking began is marked untracked. Adoption metrics reflect retained current records, not historical milestones after deletion.
- AI uses Replit AI Integrations through the shared OpenAI SDK package.
- Unpacked Chrome companion source: `artifacts/api-server/companion`; downloadable from Connections.

## Product

- Branching multiple-choice profile onboarding; LinkedIn and documents optional. The Background step can pair Chrome companion 0.5.3 and request a short-lived, read-only own-profile import. LinkedIn details or an uploaded document prefill editable name, headline and bio fields. Unknown facts stay blank and existing user-written edits are preserved. Pairing and read consent must use the same app origin; popup progress/errors appear above the controls and are persisted through refresh.
- Goal campaigns with strategies, source-backed contact research, sample approval, personalization and follow-ups.
- Manual approvals or Auto mode, with per-goal overrides, daily limits, exclusions, pause and an activity log.
- Product direction: a fully integrated personal networking agent that uses the user's information and life goals to arrange relevant conversations, rather than just generating outreach text.
- Target Auto experience (not a claim of completed implementation): find relevant people, reach out, handle routine replies, find mutual availability, schedule an agreed call, send the user the meeting link and prepare research about the person. The intended normal experience is that the user only needs to take the call.
- Target Manual experience: retain approval for each action; once someone replies, hand control to the user and provide editable draft replies and calendar-aware scheduling help rather than continuing the conversation autonomously.
- Separate queued, running, confirmed-delivered, failed and uncertain states.
- LinkedIn uses the user's own browser. Gmail/Calendar use a per-user OAuth authorization, not a shared mailbox.
- My Network stores account-bound, partial LinkedIn relationship observations via companion 0.5.3 and separate ten-minute read consent. People/campaigns show observed 1st/2nd/3rd+/Unknown degrees, source/time and named mutuals. Missing rows never imply disconnection; stale or unknown evidence must not establish an introduction. Verified first-degree contacts cannot receive another connection request. No live network compatibility has been verified.
- Instagram outbound uses the same companion with optional Instagram site access, a distinct channel permission and an exact-recipient/message first-send approval. It is experimental, not Meta-approved or live-verified. Missing legacy permissions mean false; never infer Instagram consent from LinkedIn.
- Instagram reply capture is manual through Inbox in this release. Recorded replies stop sequences and use the same opt-out, Manual handoff and narrow Auto scheduling rules.
- Replies stop cold-outreach sequences in both modes. Auto may then continue the conversation toward an agreed meeting; Manual hands off to the user. Opt-outs suppress the same identity across the workspace.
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

## Integrated journey

- `/api/orbit/journey` supplies owner-private chronological conversations, actual provider call details, sourced briefings, in-app notifications and usage.
- New delegation approval is required before legacy or new live work. Target evidence is explicitly owner-attested, expires after 30 days and invalidates on contact edits.
- Auto uses grounded templates for outreach and narrow routine replies; unknown facts and unsupported replies become pending human-review exceptions. Manual always requires exact external-action approval.
- Scheduling honors saved working days/hours, timezone, notice, duration and buffers on the primary calendar. Time proposals are messages, not invitations. No automatic retry or reconciliation of uncertain bookings.
- Provider event and real conference links are stored separately; conference-pending is not callable confirmation. Booking notifications and reminders are persistent in-app delivery, not email/SMS/push.
- Per-owner UTC token reservations and tool budgets bound worker activity. Provider search consumption may differ from reservations; these are prototype limits, not finalized paid allowances. No model switch or commercialization was performed.
