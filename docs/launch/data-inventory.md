# Observed processing and control inventory

**5 December 2026 — code inspection, not an operational audit.**

## Evidence map

Paths below are relative to the repository root:

- `artifacts/api-server/src/routes/orbit.ts`: owner-scoped profile, goal, contact,
  document, Google disconnect and companion-revoke endpoints.
- `artifacts/api-server/src/routes/companion.ts` and
  `artifacts/api-server/companion/{manifest.json,popup.js,background.js}`:
  pairing, capabilities, browser permissions, dispatch and reply import.
- `artifacts/api-server/src/lib/orbit/{store,google,ai,document-profile,journey}.ts`:
  PostgreSQL workspace, Google tokens/API use, model payloads, call snapshots.
- `lib/integrations-openai-ai-server/src/client.ts`: OpenAI SDK through configured
  Replit AI integration endpoint, not proof of vendor contract terms.
- `artifacts/api-server/src/{app.ts,lib/logger.ts}`: request/error logging.
- `artifacts/network-agent/src/pages/{connections,settings,people,campaigns}.tsx`
  and `components/document-upload.tsx`: exposed controls.
- `docs/operations.md`, `docs/introkind-brand-integration.md`,
  `artifacts/api-server/companion/README.md`: earlier checks and limitations.

## Data categories and destinations

| Category/source | Observed processing/storage | Recipient or boundary |
| --- | --- | --- |
| App identity | Clerk sign-in/session and owner identifier associate a user with a workspace. | Clerk and application hosting; precise tenant settings, logs and retention require owner confirmation. |
| Profile/settings | Name, headline, biography, objectives, targeting, tone, exclusions, timezone, work hours and delegation/channel limits in per-owner PostgreSQL JSON workspace. | Profile enters AI planning/research/drafting contexts; grants/secrets are not part of the profile object. |
| Documents | Optional PDF/DOCX/TXT, up to 5 MB each and ten document records; signed direct upload to private object storage. Server extracts text; up to 15,000 characters and generated suggestions saved in workspace. | Object-storage provider plus server extraction. Extracted text is sent to AI for profile suggestions, not just processed locally. Filled profile persists separately. |
| Goals/contacts | Goals, strategies, public-source URLs, names, roles, company, email/social URLs, fit rationale and owner evidence/attestation. | PostgreSQL; selected profile/goal/contact fields sent to AI. Research sends profile/goal plus existing names to AI web search; upstream search queries may contain derived context. Public data remains personal data. |
| Messages | Exact drafts, approvals, dispatch status, IDs, sent bodies and imported/manual replies. Gmail full-message reads precede thread/sender matching; HTML is reduced to text. | Gmail sends/reads; local browser social pages; saved workspace. AI reply context can include up to twelve saved sent actions and twelve replies for that contact, available slots and earlier offers. |
| Google grant | Connected email, timestamps/error state and encrypted token bundle. AES-256-GCM key derived from server session secret; OAuth state hash/expiry. | Google OAuth/API and workspace. No claim that all workspace data is application-encrypted or that the key lifecycle is production-audited. |
| Calendar | Primary-calendar busy intervals; offered slots, attendee email, title/body, time/timezone, provider event IDs, URLs and Meet links. Call/briefing snapshots and notifications stored. | Google Calendar/attendee; slots can enter AI context. No observed meeting recording, transcript ingestion or general calendar-content import. |
| Companion | App HTTPS origin, revocable device bearer capability, run/status/current-action metadata in Chrome local storage; hashed capability and last-seen/pairing state on server. Visible social DOM checked for identity, message and reply text. | User's browser, platform and app backend; recognized LinkedIn reply text uploaded. Not exclusively local processing. Passwords/cookies are not requested/exported by this design. |
| Activity/usage | Activity entries, evidence, notification bodies/read state, tool/token reservations and sync cursors. Activity array trimmed to newest 250 entries. | PostgreSQL; record-count trimming is not a time-based retention policy. |
| Technical logs | Request ID/method/path without query string and response status; error objects logged. Header redaction for authorization/cookie/set-cookie. | Hosting/log systems. No proof that all exception data is free of content, or verified log retention/access controls. |
| Payments | Separate subscription work, not established by this inspection. | Do not describe Stripe customer/payment data as already processed without reconciling the billing handover. No payment/card-data guarantee here. |

Only the OpenAI-compatible model path (`gpt-5.4-mini`) was observed for these
features. Provisioned Anthropic/Gemini/OpenRouter configuration does not itself
mean this product sends user data to those providers. AI inference, web-search
subprocessing, provider retention/training settings, data locations, contracts
and access practices must be verified with the actual service arrangements.
Briefings currently concatenate stored facts/history deterministically; they
are not independently researched credentials or a meeting recording.

## Existing controls and exact limits

| Control | What inspection supports | What it does NOT establish |
| --- | --- | --- |
| Edit profile, remove document | UI/API editing; document deletion attempts object deletion then removes document record/text/suggestions. | Does not erase profile fields copied earlier, AI/provider copies, old activity or backups. Awaiting-upload deletion catches storage errors; abandoned/direct-upload orphan cleanup is not established. |
| Delete person | Removes that contact and linked actions/replies from active arrays; running-action guards. | Evidence entries, call/briefing snapshots, notifications, activity and suppression hashes are not comprehensively cascaded. Not complete erasure. |
| Delete goal | Removes goal, its contacts, linked actions/replies; running-action guards. | Does not fully purge other snapshots/metadata or delete provider messages/events. |
| Opt-out/exclude | Queue stopping and suppression; hashed email/social identities persist across contact deletion. | Hashes are pseudonymous matching identifiers, not guaranteed anonymous or time-expired. Owner must set lawful basis, access and retention. |
| Google Disconnect | Removes local token/connection and OAuth state. Users can separately revoke access in Google account. | Does not invoke provider token-revocation API, clear historic imported messages/calls or recall delivered mail/invites. |
| Revoke companion | Removes server device/pairing. Popup Forget clears local origin/token; uninstall removes extension separately. | Server revocation is not remote deletion of all local metadata. Pause/revocation cannot recall an already authorized/dispatched action. |
| Pause/live off/channel controls | Stop future eligible dispatch subject to in-flight boundaries. | Not erasure; not proof all research/sync processing ceases. Disconnect/revoke separately. |
| Account deletion/export | No complete end-to-end product path or Clerk-deletion cascade established in inspected code. | Deleting an identity at an auth provider cannot be claimed to purge workspace/files/billing/vendors. |

## Missing operational evidence

No verified retention schedule, automatic workspace expiry, backup purge
schedule, full data-subject export/erasure procedure, incident process, recipient
privacy contact, access-review process, processing-region inventory or
subprocessor contract register was established. Choose and implement these
before making public promises. Separate third-party deletion remains governed
by those services and applicable law; do not promise instant removal everywhere.
