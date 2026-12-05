# Introkind private companion

## Read-only onboarding profile import (0.5.3)

The extension status appears above the controls and reports permission checks,
profile inspection, upload and any error. A successful pairing is not an import
request. In the **same app origin shown in the popup**, go to onboarding's
**Background** step and click **Read my LinkedIn profile**, then open your own
LinkedIn profile and click **Import my LinkedIn profile** in the extension.
Consent created in a different preview or published app does not authorize
the paired destination. Update by replacing the unpacked extension files with
the latest download, then clicking Reload in Chrome's extensions page.

Pairing asks Chrome for access directly from the submit gesture, before any
asynchronous storage or network operation. Do not move an `await` before that
permission request. Missing/invalid inputs, denied access, failed requests and
missing token confirmations remain visible at the top of the popup. App
addresses without `https://` are normalized to HTTPS; insecure URLs and embedded
credentials are rejected.

If the profile's self-edit controls are not recognized, open LinkedIn's **Me**
menu again while staying on your profile, so its **View profile** link remains
visible when you open the extension. The reader can then match that signed-in
account link to the exact profile URL. A conflicting or ambiguous account
identity stops the read. Page inspection failures are returned as structured
errors so Chrome cannot replace their useful explanation with an empty result.

1. In onboarding's Background step, download and unzip this companion, then load
   it in desktop Chrome. Reload it if you had an older version.
2. Generate a pairing code in onboarding and enter the app HTTPS origin and code
   in the extension popup. Pairing alone does not verify a LinkedIn account.
3. In Introkind, choose **Read my LinkedIn profile**. This authorizes one read
   for ten minutes, only by the currently paired browser.
4. Sign into LinkedIn directly and open **Me → View profile**. In the extension
   popup choose **Import my LinkedIn profile**, then return to Introkind.
5. Review the editable name, headline and biography. Visible About, experience
   and education are included where readable. Missing details stay blank;
   handwritten fields are not replaced.

This does not require Start, enable live sending or change any outreach
permission. It reads visible DOM only after verifying own-profile edit controls.
Another person's profile, ambiguous markup, verification or restriction stops
the read. Cancel, expiry, revocation or changing the paired device invalidates
the request. Mobile users can skip this and use a document or manual entry.
Only synthetic offline fixtures have been verified; live LinkedIn markup is
not yet verified. Do not claim an approved LinkedIn OAuth integration.

## Read-only network and prospect relationships

First import your own profile to verify the observing account. In **My Network**
request a connections read, or in **People** request a specific person's
relationship check. This is separate ten-minute consent and does not start or
authorize outreach. Pause the companion's outreach worker and wait for active
work to finish before reading.

Open the exact approved LinkedIn page, and open its **Me** menu so **View
profile** is visible. Choose **Read approved network page** in the extension.
The visible account link must match the verified account. A recognized account
switch stops the read and requires re-verifying your own profile. No passwords,
cookies or hidden provider APIs are accessed.

Connections reads include at most 100 loaded, recognized cards; load/scroll
more yourself and request another read to expand the partial directory. Newly
loaded profiles are prioritized over known rows. At most 500 records across
accounts and 20 requests per UTC day are allowed. An incomplete or empty page
never removes earlier connections or implies they disconnected.

Prospect checks use explicit degree badges and individual named mutual profile
links, not counts, shared employers or guessed paths. Missing/ambiguous degrees
stay Unknown. Account-scoped source/time is recorded; evidence becomes stale
after 30 days. Known first-degree contacts are blocked from repeat connection
requests, including queued work. Auto may instead draft a LinkedIn message
inside the existing approval boundaries. An Unknown refresh cannot erase a
prior first-degree warning.

Cancel, expiry, device replacement, account change and deleting imported data
invalidate pending reads. Deleting directory records does not remove people
from goals, disconnect anyone on LinkedIn, or reset read allowances. Live
LinkedIn compatibility remains unverified; only offline synthetic fixtures
have been exercised.

## Outreach setup

1. Visit `chrome://extensions`, enable Developer mode and choose **Load unpacked**.
2. Select this extracted directory.
3. Open Introkind → Connections → create a one-use pairing code.
4. Open the extension popup. Enter your Introkind HTTPS origin and pairing code.
5. Sign into LinkedIn directly in Chrome, with its interface language set to English.
6. Review a goal's strategy and sample people, activate it, and approve your first test recipient and exact message.
7. Only then explicitly enable live sending in Introkind Settings and Start the companion.

No LinkedIn credentials, cookies, session tokens, hidden APIs, verification
bypasses or third-party browser services are used. The extension stores only
its revocable Introkind device capability locally. It opens visible profile tabs,
verifies the exact approved URL/name, prepares the exact message, rechecks the
server authorization and submits the visible form. Chrome must remain open.

This is an experimental private prototype, not LinkedIn-approved. Its DOM
selectors may stop working if LinkedIn changes the interface. Unknown UI,
existing drafts, verification prompts, limits, unsupported language, premium
gates or unconfirmed delivery stop the action. It never retries uncertain
sends automatically. Check LinkedIn before explicitly retrying. Stop the
companion and use Introkind's Pause all if you want to halt work; an already
clicked send cannot be recalled.

Replies are checked on contacted profiles approximately every three minutes
when no outgoing job is ready. Only messages with an exact matching sender
are imported. Unsupported conversations must be recorded manually in Inbox.
This is not a guarantee of real-time inbox coverage; inspect LinkedIn during
the initial controlled tests.

## Optional Instagram outbound DMs

Version 0.3.0 includes an experimental, English-language Instagram browser adapter.
This is **not a Meta-approved API integration** and has **not been verified
against a live Instagram account**. Offline semantic-DOM fixtures are not
evidence of live compatibility, delivery or account safety.

1. Download the new ZIP from Connections and reload the unpacked extension.
   Existing pairing and LinkedIn support remain; older companions never receive
   Instagram jobs.
2. In the popup, explicitly choose **Allow Instagram site access**. This requests
   `https://www.instagram.com/*` only when clicked. Sign in directly on Instagram.
   No Instagram password, cookie or session token is requested or exported.
3. In Introkind Settings, enable the separate Instagram channel and approve the
   delegation boundaries. Site permission, channel consent and live sending
   are three separate controls.
4. Create an Instagram goal, review its strategy and people, add each person's
   exact public profile URL or handle and verify current identity, role and fit.
   Do not guess handles. The saved display name must match the visible recipient.
5. Draft an Instagram DM, inspect its full recipient URL and exact text, and
   check the **separate Instagram controlled first-send** acknowledgement in
   Approvals. A prior email/LinkedIn test does not grant this permission.
6. Only after a separately approved exact-recipient/message live test, enable
   sending and Start. Until the first Instagram action is platform-confirmed
   or explicitly owner-confirmed, other Instagram work is blocked.

The adapter opens the exact profile, checks the displayed name, opens its
direct Message control and requires a matching profile link and name in the
active conversation header. It will not use a search result or a sidebar match
as the recipient check, overwrite a draft, send to a group, solve a challenge,
bypass an account restriction, or use a hidden/private API. Messages are
limited to 1,000 characters by this prototype.

The server rechecks ownership, the device, action lease, snapshot, goal,
recipient, delegation, suppression and shared limits just before issuing a
single send authorization. The browser rechecks local pause/site permission,
then recipient and exact draft immediately before clicking. Pause/revocation
cannot recall an already authorized/dispatched send.

Only an explicitly recognized outgoing copy of the exact message together with
a cleared composer counts as platform confirmation. Missing confirmation or an
interruption is uncertain, pauses work, and is never automatically retried.
Check Instagram yourself before confirming or explicitly retrying. Revoking a
permission cannot erase an unresolved first send.

**Experimental Instagram reply checks:** only uniquely owner-verified contacted
handles with original platform-confirmed account/thread/message provenance are
eligible. Pairing, an owner-confirmed send, or an old sent record alone does not
establish this proof. Never resend to obtain it; explicitly record those replies
in Inbox instead.

When idle, version 0.3.0 can inspect one eligible thread every three minutes
within the shared sync tool allowance. It checks the visible sender account,
recipient header, exact thread and original outgoing anchor. It requires a
recognized loaded message list, IDs, absolute timestamps, explicit direction
and unquoted message bodies. It reads at most 200 visible rows/50 incoming
messages; no sidebar collection, scrolling or private API access. Unknown
markup, account switches, duplicate handles across goals, restrictions or
interruption stop scanning. Review the platform yourself, then revoke/re-pair
the companion before resuming after an error. Pause/site/device/channel
revocation prevents importing an in-flight scan.

Verified incoming messages after outreach are ordered and deduplicated in Inbox.
They stop cold follow-ups, propagate opt-outs, and use the existing Manual
handoff or narrow Auto reply flow. Calendar invitations still require a
verified email, Google connection and existing scheduling consent. Last checks
and errors are shown in Inbox/Connections. These are offline-fixture verified,
not live-verified; no private inbox or real DM test was used in development.

Offline checks: `pnpm --filter @workspace/api-server test`. The test file in
this directory is a development fixture, not browser automation or a live test.
