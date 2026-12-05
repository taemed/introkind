# Private prototype operation

## Public-launch preparation

See [the internal launch preparation packet](launch/README.md) for dated provider
and preliminary name/logo checks, observed data processing, privacy/terms
drafts, release gates and an exact-action live-test checklist. These are review
documents, not approved public policies or permission to publish. Historical
verification below must not be treated as current provider/legal clearance.

## Experimental Instagram outbound

The companion now includes an opt-in Instagram browser adapter, not Meta's
official messaging API. Live Instagram compatibility has not been verified.
Existing email/LinkedIn settings and records do not grant Instagram consent.
See `artifacts/api-server/companion/README.md` for optional site permission,
direct sign-in, exact profile/handle verification and the separate controlled
first-send approval. Keep live sending OFF until a separately approved
recipient/message test. Never collect passwords/cookies, bypass challenges,
or automatically retry an uncertain send.

Instagram campaigns, exact recipient URLs, editable drafts, Manual/Auto rules,
shared daily limits, suppression and owner-scoped state use the existing app.
Version 0.3.0 adds bounded experimental reply checks, not bulk inbox collection
or a guarantee of live compatibility. Unknown markup stops the companion.
Confirmed delivery requires a recognizable outgoing copy of the exact message
and a cleared composer; otherwise check Instagram and resolve uncertainty
manually. Enabling Instagram site permission is not proof of sign-in or sending.

The new profile fields are optional on legacy records; missing Instagram
permission means false. The JSON workspace is extended in place, without a
database migration or changing internal endpoint/record identifiers. Any
Instagram identity edit invalidates evidence and pending/queued drafts.

### Instagram reply provenance and limits

Only a uniquely owner-verified handle in an active, approved Instagram goal
with a confirmed prior send is eligible. The original outgoing message must
have captured a visible sender account, exact recipient, thread ID, message ID
and timestamp. Legacy sends and manually confirmed sends lacking this proof
stay manual-only. **Never resend outreach just to enable reply scanning.**

The companion requests the `instagramReplies: 1` capability when polling;
older versions cannot receive scans. A server-issued, device/owner-bound lease
expires after 60 seconds and snapshots the contact, evidence, goal and anchor.
Immediately before inspecting the loaded thread the companion calls
`POST /api/orbit/companion/instagram/authorize-scan` with `{leaseId}` to
recheck server-side pause, consent, owner/device and conversation state.
It checks at most one contacted conversation per three minutes, only when no
send is running, charging one tool to the shared sync allowance before opening
the thread. That lane preserves at least 60% of tool capacity for other work.
No scrolling, sidebar inbox traversal, private APIs or whole-inbox scraping is
performed. The visible thread must contain the outgoing anchor and a recognized,
loaded semantic message list (at most 200 rows, 50 incoming replies per check).

Each message requires an ID, absolute timestamp, explicit self/recipient
direction and a single unquoted text body. Unknown/nested/quoted rows fail
closed. Only recipient messages after outreach are ingested, sorted by time;
stable owner/account/thread/message IDs deduplicate repeated scans. The shared
reply handler stops cold follow-ups, propagates opt-outs and preserves existing
Manual/Auto scheduling boundaries. No calendar algorithm or autonomy rule changed.

Pause, revoked device/site/channel permission, duplicate handles across goals,
account/thread changes, loading/unknown selectors and restrictions prevent
ingestion. Interrupted scans are not silently replayed. A failed/expired scan
requires manual review, then revoke/re-pair to resume. Inbox and Connections
show last-check/error details and explicitly label offline-fixture verification
separately from live compatibility; pairing is not proof of a working Instagram
session. Manual import remains available for legacy or unrecognized conversations.

Internal companion result contract: `POST /api/orbit/companion/instagram/replies`
accepts `{leaseId,status:"checked"|"failed",detail,proof?,messages?}`. Proof is the
issued `{account,recipient,thread,messageId,timestamp}` anchor. Messages contain
`{messageId,timestamp,sender,direction:"incoming",body}`. The server derives owner,
contact and channel from the lease and returns `{ok:true,count}`. No generated
public web-client contract changed; Connections uses its existing detail field.

Verification uses synthetic DOM/provider fixtures only. No real private inbox
was read and no DM was sent. A separately approved exact-account/recipient test
must validate current selectors in the owner's visible browser before relying
on this feature live; unknown markup must never be worked around by bypasses.

## First controlled LinkedIn test

1. Sign into Introkind and finish onboarding.
2. Create a goal; generate a strategy; discover or manually add a sample person.
3. Verify the person's current role, exact LinkedIn `/in/` URL and displayed profile name.
4. Approve the strategy and sample, then activate the goal.
5. Generate a connection note, inspect the exact recipient/text, and approve it in Approvals.
6. In Connections download and unzip the companion. Install with Chrome's **Load unpacked** in Developer mode.
7. Create a pairing code in Introkind; enter the app origin and code in the companion popup. Sign into LinkedIn directly.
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
- Connect from Introkind Connections and grant the listed permissions.
- For Google OAuth testing, add the intended account to that client's test users.

OAuth refresh tokens are encrypted using `SESSION_SECRET`; rotating that
secret invalidates stored Google authorizations, so users must reconnect.
Disconnecting removes the local authorization; users can additionally revoke
access in their Google account.

Gmail emails are only marked delivered after the Gmail send API returns its
message ID and thread ID. A timeout after dispatch is uncertain. Inbox sync uses
durable thread IDs AND exact sender addresses, never sender address alone.
Legacy sends without a thread mapping and parallel-goal collisions require
manual import. Sync queries only previously contacted sender addresses in bounded
groups. A listing returns up to 20 IDs; each full-message read and its reply are
checkpointed before the next operation, with remaining IDs and pagination saved.
One pass performs at most four provider operations. Sync deduplicates provider
IDs and handles HTML-only replies without rendering their HTML. Conventional
quoted history is removed. Conversation sends wait while an inbox scan has
unprocessed messages, then recheck the latest reply without discarding approval.
Calendar bookings recheck availability and use a deterministic event ID.

## Integrated journey and boundaries

- Objectives in onboarding and Settings seed editable goal suggestions. Review
  the existing strategy and sample before activating. No existing handwritten
  profile or document edits are replaced.
- Delegation approval, channel permissions, working days/hours, timezone,
  duration, notice and buffers are separate from OAuth readiness and the exact
  controlled-first-send approval. Existing accounts must approve these new
  boundaries; legacy queued work cannot silently inherit permission.
- Research candidates are **not verified** because a search returned a URL.
  The owner must open a public HTTPS source and attest to exact identity,
  current role/company, goal fit and exact published channel contact details.
  Verification expires after 30 days and contact edits invalidate it. The app
  does not independently certify an attestation or guess missing addresses.
  Unverified candidates remain visible but cannot enter automatic outreach.
- Auto uses source-verified role/company and user-written goals in grounded
  outreach templates. Routine meeting requests, goal/duration clarification
  and exact acceptance of a real offered slot use deterministic replies.
  Other replies get editable human-review drafts; model confidence cannot
  authorize personal facts, sensitive disclosures or commitments. This
  deliberately conservative English-language policy is not open-ended chat.
- Manual incoming replies stop cold sequences immediately, create persistent
  handoff notifications, and prepare pending editable drafts on the next worker
  pass. Every external message and invitation needs exact user approval.
- Inbox keeps chronological per-person, per-goal, channel-aware history.
  “Propose a time” drafts a pending message only; “Create invitation” drafts a
  distinct pending calendar action. Editing an offer invalidates slot evidence.
- Scheduling still uses **primary calendar only** and the existing narrow
  full-date/time/timezone acceptance grammar. Availability, notice, duration,
  hours, buffers, permission, latest reply and duplicate dispatch are rechecked.
   Unknown booking outcomes stay uncertain until a read-only lookup verifies the
   exact original event; there is never an automatic second invitation.
- Google invitations request actual Google Meet conference data. Confirmed
  provider event IDs, attendee snapshots, event URLs and video URLs are saved.
  Missing video URLs are **conference_pending**, never fabricated. Read-only
  conference polling is limited to two pending calls per pass, once hourly.
  Upcoming calls include an evidence-labeled, sourced briefing built from saved
  facts and conversation history, not invented credentials or relationships.
- Booking, draft-ready, exception and one-hour reminders are persistent,
  deduplicated **in-app** notifications delivered only through the authenticated
  owner's workspace. They do not send email, SMS or push notifications. The
  worker creates reminders while the browser is closed, but the app must be
  opened to read them. Calls without verified join links do not get join-link
  reminders.
- Revocation/sync errors pause Google dispatch and surface recovery instructions.
  Uncertain delivery pauses the affected goal. LinkedIn needs the local
  companion online, with conservative scanning and manual import as fallback.
  Parallel LinkedIn goal identities cannot be auto-associated with a reply.

### Recovering uncertain Google invitations

Before event dispatch, the worker atomically saves the owner, Google account and
authorization fingerprint, concrete primary-calendar address, deterministic event
ID, attendee, interval, title, description and an owner/action-specific private
event marker. A lost response, provider conflict or interruption after this
checkpoint stays uncertain, even if the error would normally defer queued work.
The original approval is retained and the goal stays paused.

The worker checks at most two uncertain invitations per pass, once hourly per
action, for at most six automatic attempts. The checkpoint precedes the GET so
restarts cannot cause rapid polling. In **Approvals → Needs attention**, **Check
original event** requests the same read-only check, subject to the hourly limit;
it can be used again after automatic attempts end. It does not edit an event,
dispatch invitations, request another conference, replay a write, change
availability/acceptance rules or resume outreach. The check uses existing tool
budgets. Quota exhaustion during a check leaves the invitation uncertain.

Only a confirmed event from the exact saved calendar/event URL, with the original
organizer account (`self`), private marker, sole attendee, interval and content,
is adopted. Owner/account/authorization or booking changes before or during the
GET block adoption. Missing, cancelled, mismatched, inaccessible and legacy
events without the saved identity remain unresolved, with an actionable error.
Reconnecting with a different stored authorization deliberately requires manual
inspection rather than trusting the replacement connection. Do not retry the
write or delete an unresolved booking's contact/goal to bypass the duplicate
guard. There is no manual “I see it was sent” override for calendar actions.

Verified action status, actual provider links, call/briefing and deduplicated
booking notification are committed in one workspace transaction. Late or
concurrent checks cannot create another call or notification. Missing conference
links remain pending; subsequent conference polling also verifies the saved
identity. Legacy calls without it require manual inspection. A verified booking
does **not** reactivate its paused goal or clear any other approvals.

Offline fixture regressions cover lost create responses, post-dispatch
conflicts/deferrals, exact/missing/cancelled/mismatched/inaccessible events,
account/owner/attendee/content changes, concurrent checks, interrupted reads,
hourly recovery checkpoints and transactional rollback. They verify saved links,
briefings, notifications and duplicate-invitation guards, not Google's live
behavior. No live provider writes or attendee tests were run. Live OAuth,
deterministic-ID conflict responses and actual Meet generation still require a
separately approved, exact-recipient controlled test; this work grants no such
approval.

## Bounded operation and usage

UTC daily per-owner AI-token reservations and tool-call limits are persisted in
the existing atomic PostgreSQL workspace. Reservations precede work and are not
refunded on failure, interruption or timeout. Input is capped, output remains
8192 tokens, search is capped at three tool calls, SDK and batch automatic
retries are disabled, and no alternate model or expensive fallback is used.
The existing `gpt-5.4-mini` vendor/model is unchanged. Reported token usage is
shown separately from conservative input/output reservations. Tool limits count
Google operations and companion send authorizations; web-search calls reserve
their cap. Research runs at most once per goal per day, drafts at most three per
owner per pass, failed drafts cool down for a day, and provider sync failures
cool down for an hour. Quota exhaustion is a separate temporary suspension:
eligible work stays queued, channel authorization stays intact, and planning,
sync and dispatch resume automatically after the UTC reset. It does not create
a reconnect warning or a new approval requirement. Uncertain provider writes
remain uncertain and are never treated as quota deferrals.

Gmail sync uses at most 40% of the daily tool allowance, preserving at least 60%
for other work. Idle background checks run at most hourly with the default
100-tool allowance, and every six hours with the minimum 10-tool allowance;
an empty workspace without contacted email senders makes no Gmail request.
Pending pages can advance more frequently inside the sync allowance. The user
can request a check in Inbox, still subject to the same allowance. Low limits
can delay reply detection; the UI reports sync usage and the next check.
Once a reply is ingested, cold follow-ups are stopped immediately. A full page
never has to fit in one day's budget: remaining IDs resume after the reset.
Offline regressions cover populated 10-tool mailboxes across resets, interrupted
page reads, a full day of idle polling, and Auto planning quota recovery.
Older imported messages stop cold outreach but do not invalidate responses or
invitations to a newer reply. Historical opt-outs still stop all matching
outreach. System cancellation is recorded separately from an intentional owner
rejection: a canceled draft can be replaced, but the agent does not undo an
owner's rejection. The interleaved Auto/Manual regression imports newest-first
mail across bounded passes and a UTC reset, prepares/approves the newest response
and invitation, imports the older remainder and verifies both survive and can
progress to an entirely stubbed booking without another approval.

These are prototype execution bounds, not finalized paid-plan
allowances or a USD invoice; provider-hosted search input accounting may differ
from local reservations. No billing enforcement or Stripe checkout was added.

## Journey verification

Run `pnpm --filter @workspace/api-server test` for offline Auto/Manual
transitions, calendar acceptance/availability interruption, thread/sender
collisions, HTML parsing, evidence rejection, owner isolation, suppression,
approval/pause, duplicate booking/notifications, reminders and spending limits.
The provider responses in these tests are fixtures: they do not establish live
email, actual Meet generation, LinkedIn sending or recipient agreement.

Google configuration readiness was checked without reading credential values:
`GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` are missing, while secure token
storage is configured. No live outreach, invitation or calendar write is
authorized by this implementation. A separately approved exact recipient and
action is still required for any live verification.

The signed-in browser journey was checked once with an isolated synthetic
Clerk user: onboarding persistence, editable goal prefills, target attestation,
inbound chronology, Manual pending/edit/approval with live off, notification
read persistence, honest connection blockers and the calendar prerequisite.
The disposable workspace was removed afterward. The full call/briefing/link
path was checked with offline provider fixtures, not through a live account or
the rendered confirmed-call UI. Small validation, duration-copy and
disconnected-tool-counting issues from the browser check were corrected and
covered with cheaper static/unit checks; no second browser pass was run.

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
