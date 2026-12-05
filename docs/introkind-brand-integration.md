# Introkind identity integration

## Approved reference

Personal concierge in `artifacts/mockup-sandbox/src/components/mockups/introkind/`
is the approved direction: warm greens, DM Sans and Fraunces, a dark-green rail,
and the next conversation and briefing before workspace statistics.
The reference remains on the canvas.

## Live app behavior

- The dashboard uses the existing authenticated workspace and journey hooks.
  Calls are sorted by start time and past calls are excluded. Briefings and
  source links come from the saved journey, not the prototype fixtures.
- The next call exposes its real calendar event and, only when confirmed with
  an actual video URL, its join action. A pending conference remains explicitly
  pending. A missing briefing or missing source is not described as verified.
- Goals open their existing detail routes. Replies open Inbox. Notification
  read actions persist through the existing mutation and refresh private data.
- The mode control opens Settings instead of introducing a second profile-save
  path. The existing workspace-mode change also updates goal modes and moves
  queued work back to pending when switching to Manual. Saving, delegation,
  pause, and first-test/live-send confirmation remain the existing controls.
- Usage, counters, blockers and additional activity are secondary, under
  “Behind the scenes.” Loading, error and empty states do not invent meetings.
- The public example remains explicitly fictional and read-only. No example
  workspace is copied into an authenticated account.

## Compatibility and boundaries

The public product name is Introkind. Internal `/api/orbit` endpoints, database
and record identifiers, message IDs, query keys, companion storage and alarm
names remain stable. Existing saved user text and historical activity are not
rewritten. A historical activity entry may therefore still say Orbit.

The companion ZIP filename, manifest display name, popup and user-facing
instructions use Introkind. An already installed unpacked copy must be refreshed
from the new download to see these changes. No extra extension permission was
added and no existing pairing was revoked.

The app uses the approved typographic wordmark and a simple `i` favicon/auth
placeholder. These are not a claim that the separately planned final logo and
reusable brand asset work has been completed.

## External identity not changed

The app's Clerk sign-in/sign-up appearance, embedded copy, and logo URL have
been updated in code. Clerk tenants, users, keys, enabled providers, permissions,
email sender configuration and any hosted identity settings were not changed.

Google's sign-in consent screen is external to the app. Replit documentation
distinguishes in-app Clerk appearance from custom Google OAuth credentials and
provider-side consent branding. Those settings were not changed, and may
continue to show Replit or a previously configured identity.

The separate Gmail/Calendar OAuth client's display name and consent branding
also require provider-side administration; code changes cannot rename an
existing external consent screen or grant. Existing access may still be listed
under its previous name in a Google account. No provider setup, new OAuth
permission, purchase, billing change, live send, booking or publication was
performed as part of this integration.

## Verification

- `pnpm run typecheck` passed across the workspace.
- The frontend production build passed with its manifest `PORT` and `BASE_PATH`.
- The existing 40 backend safeguards passed, including owner isolation, Manual
  approval, first-test gating, uncertain delivery and booking protection.
- `PORT=20292 BASE_PATH=/ node artifacts/network-agent/scripts/check-concierge.mjs`
  renders the actual dashboard and next-conversation components offline. It
  checks data-driven content, next-call hierarchy, routes, pending-link honesty,
  missing briefings/sources, past calls, empty workspaces and retry states.
  The synthetic props exist only inside this test, not in the app.
- Desktop landing and mobile embedded sign-in were visually checked in preview.
  The authenticated dashboard was **not** checked in a signed-in browser; its
  rendering was checked offline instead. Dialog interaction and notification
  read persistence were not re-tested in a browser during this presentation
  change.
- Anonymous workspace and journey requests still return 401.
- The downloaded companion ZIP has Introkind metadata and the same extension
  permissions as before.

The build reports existing non-blocking source-map and bundle-size warnings.
