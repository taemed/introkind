# Private prototype operation

## First controlled LinkedIn test

1. Sign into Orbit and finish onboarding.
2. Create a goal; generate a strategy; discover or manually add a sample person.
3. Verify the person's current role, exact LinkedIn `/in/` URL and displayed profile name.
4. Approve the strategy and sample, then activate the goal.
5. Generate a connection note, inspect the exact recipient/text, and approve it in Approvals.
6. In Connections download and unzip the companion. Install with Chrome's **Load unpacked** in Developer mode.
7. Create a pairing code in Orbit; enter the app origin and code in the companion popup. Sign into LinkedIn directly.
8. Set a daily limit of **1** for the controlled test. Explicitly enable live sending in Settings, then Start the companion.
9. Observe the LinkedIn tab and check the actual invitation on LinkedIn. Pause everything afterward.

No live outreach was performed during development. DOM-based sending and
reply recognition require this controlled test in the owner's browser.
The companion supports English-language LinkedIn, exact name matching,
personalized connection notes up to 200 characters and existing direct
message conversations. It does not purchase InMail or bypass gates.

The extension obtains a fresh, single-action authorization immediately before
clicking Send. Revoking/pause stops future authorization, not an already
dispatched platform request. Interrupted or unconfirmed sends are uncertain,
not automatically retried. Verify on LinkedIn before retrying or confirming.

Reply recognition is conservative and is not guaranteed real-time coverage.
If a conversation cannot be recognized, record its reply manually in Inbox.

## Google account connection

The app supports per-user Gmail and Calendar OAuth, but a Google OAuth web
client must be configured first:

- Enable Gmail and Google Calendar APIs for the OAuth project.
- Register the app's actual origin plus
  `/api/orbit/connections/google/callback` as its authorized redirect URI.
- Configure `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` through workspace
  Secrets. Never put credentials in chat or source control.
- Optional `GOOGLE_REDIRECT_URI` overrides the callback URI when a stable
  production/custom-domain callback is deliberately needed.
- Connect from Orbit Connections and grant the listed permissions.
- For Google OAuth testing, add the intended account to that client's test users.

OAuth refresh tokens are encrypted using `SESSION_SECRET`; rotating that
secret invalidates stored Google authorizations, so users must reconnect.
Disconnecting removes the local authorization; users can additionally revoke
access in their Google account.

Gmail emails are only marked delivered after the Gmail send API returns its
message ID. A timeout after dispatch is uncertain. Inbox sync currently reads
plain-text replies from contacts who have actually been contacted.
Calendar bookings recheck availability and use a deterministic event ID.

## Optional documents

Private App Storage is configured. Initial automatic provisioning failed;
after manual bucket creation in App Storage, setup succeeded and populated the
required configuration. The storage SDK is kept on the compatible major
version for the provided Replit authentication template. Do not replace
sidecar authentication with personal Google Cloud credentials.

Run `pnpm --filter @workspace/api-server test:storage` to check signed upload,
metadata and download access, TXT/PDF/DOCX extraction, anonymous-read protection,
browser CORS and deletion using disposable fixtures. This intentionally writes
and removes small test objects in the configured private bucket.

PDF, DOCX and TXT files are limited to 5 MB and 10 documents per user. Uploads
go directly to private object storage using signed URLs. After extraction, the
app generates document-grounded name, headline and bio suggestions and fills
the editable onboarding draft automatically. The user reviews these before
finishing onboarding; unknown facts stay blank. Existing handwritten edits
are preserved when another document is used.

Previously uploaded documents have a **Fill profile** action, so users do not
need to reupload them. Onboarding saves the prefilled draft; Settings keeps
changes editable until **Save changes** is selected.

## Verification performed

- Type checks for all packages and production builds.
- AI strategy generation and real web-search-backed research with source citations.
- Queue guardrails, first-send gating, opt-out propagation, private response
  stripping, atomic persistence and owner isolation.
- Public preview, unauthorized private API rejection and extension ZIP contents.
- Desktop public preview rendered without application errors.

Not verified live: LinkedIn UI sending, a user's Google authorization, live
emails or live meetings.
