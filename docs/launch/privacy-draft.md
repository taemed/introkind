# Introkind privacy notice — DRAFT FOR OWNER AND LEGAL REVIEW

**Prepared 5 December 2026. Not effective, approved or published.**

> Publication blocker: resolve every bracketed input and editorial note below.
> Verify this notice against the merged release and actual service contracts.
> This is a proposed explanation of observed processing, not a declaration that
> unverified compliance measures already exist.

## 1. Who is responsible

Introkind is operated by **[OWNER INPUT: full legal operator name, business
address and country]**. Contact **[OWNER INPUT: monitored privacy/support
contact and rights-request route]** about personal information, including if
someone used Introkind to contact you.

**[LEGAL REVIEW: controller/processor roles for account information and users'
contact/message data, target countries, representatives/DPO if applicable,
legal bases and relevant regulator/complaint details.]**

## 2. Information used to provide the service

Introkind helps users plan networking, research people, prepare and send
messages and arrange conversations, subject to the features and authorizations
available to their account. Information can come from you, your connected
services, public web sources and people who reply to you.

- **Account and profile:** sign-in identity, name, professional background,
  objectives, targeting preferences, timezone and outreach/scheduling settings.
- **Optional documents:** uploaded PDFs, Word documents or text files, their
  metadata, extracted text and suggested profile fields. Documents use private
  object storage; extracted text and suggestions are also stored in the workspace.
  Do not upload confidential or sensitive information you are not entitled to share.
- **Contacts and evidence:** names, roles, employers, public-source links,
  published contact details, social-profile URLs and your verification notes.
- **Communications:** drafts, approvals, sent message bodies, incoming replies,
  message/thread identifiers, delivery states and activity records.
- **Scheduling:** busy periods, proposed times, attendee details, invitations,
  event/meeting links, conversation briefings and in-app reminders.
- **Connections and technical information:** connected-account email, encrypted
  Google authorization tokens, companion pairing/device records, usage limits,
  sync state, request/error logs and authentication/session information.

These are used for the requested networking features, background synchronization,
action authorization, usage limits, suppression of unwanted outreach and service
operation. Public-source information is not guaranteed accurate. You should
check identities, sources, drafts and meeting details.

## 3. Connected Google account

Connecting Gmail and Calendar is separate from signing into Introkind. The
requested grant permits email sending, read-only mailbox access, calendar event
access, calendar availability access and connected email identification.

The current implementation queries Gmail for previously contacted senders and
uses sender and thread information to match replies. The OAuth read permission
is broader than those queries: it permits mailbox-wide reading. Full message
data may be retrieved before matching; matched reply text and identifiers are
saved. Calendar availability checks currently query only the primary calendar,
although the requested event grant permits broader calendar-event access.
Invitations share event details with Google and the selected attendee, and can
generate Google's attendee notifications.

Disconnecting Google removes the stored local grant, not previously imported
data or events/messages already created. You may also revoke access through
your Google account; the grant may use an earlier app name, Orbit.

**[PUBLICATION BLOCKER: prominent in-product pre-consent disclosure must explain
AI transfers and broad scope capability, not merely link to this notice.
After verifying actual compliance, include: “Introkind's use and transfer of
information received from Google APIs will adhere to the Google API Services
User Data Policy, including the Limited Use requirements.” Do not present this
proposed statement as a completed compliance finding.]**

## 4. AI processing and web research

Observed AI features use an OpenAI-compatible model through Replit's AI
integration. Depending on the feature, the request can include extracted
document text, your profile and goal, a contact's details, previous messages
and replies, scheduling availability and your draft instructions. Research
uses AI web search, so searches derived from this context can reach upstream
search services. Briefings also use saved conversation information.

**[OWNER/VENDOR REVIEW: identify the actual AI/search subprocessors, contract
terms, processing locations, access, retention and training settings. Do not
promise zero retention, regional processing or “never trains on your data”
without evidence covering every intermediary.]**

No general-model training workflow was found in the application. That does not
prove how providers retain or use requests. Google-derived data and its
derivatives require Google's Limited Use safeguards, including restrictions on
general-model training, advertising use, onward transfers and human reading.

## 5. Browser companion

The optional private companion operates inside your own signed-in Chrome
browser. It has LinkedIn site access and can request Instagram site access and
access to the app origin you select. Its manifest includes storage, alarms,
tabs and scripting capabilities; optional HTTPS host access is requested for
the selected app origin, not a claim that all HTTPS sites are being read.

It opens visible pages, checks recipient identity, prepares and may submit
authorized messages, and can import recognizable LinkedIn replies to the
server. At the inspected baseline, Instagram replies require manual entry;
automatic Instagram reply import is separate unfinished work and must be
rechecked before publication. Introkind does not ask you to provide platform
passwords or export platform cookies. Your platform session stays in the browser.
Message content and recognized replies do not stay exclusively on your device.

The companion saves its app origin, device capability and operational state
locally. You can Stop or Forget it, remove site permission, revoke the paired
device in Connections or uninstall it. Revocation does not recall an already
authorized or dispatched send. This private prototype is not approved by
LinkedIn or Meta; provider restrictions remain a public-launch dependency.

## 6. Service providers and other recipients

Observed service boundaries include Replit hosting/AI integration, PostgreSQL
workspace storage, private object storage, Clerk authentication, the selected
AI/search services, Google, and platforms/people you authorize communications
with. Recipients can retain messages and event details under their own policies.

**[OWNER INPUT: confirmed legal vendor names/subprocessors, actual hosting
and storage regions, international-transfer mechanisms and contracts, staff
access conditions, legal-disclosure practices and sale/sharing assessment.
No advertising or data-broker transfer feature was observed; that alone does
not establish the operator's full business practices.]**

**[BILLING REVIEW: reconcile separate Stripe work. If enabled, add the verified
customer/contact/subscription/transaction data flow and Stripe's role. Do not
claim that billing is active or that card data never reaches the application
without checking the completed flow.]**

## 7. Storage, retention and your controls

Workspace information is stored in PostgreSQL and document files in private
object storage. Google tokens are encrypted by the application. This is not a
claim of end-to-end encryption or an independent security certification.

You can edit your profile, delete individual documents, remove contacts/goals,
pause outreach, disconnect Google and revoke the companion. Important limits:

- Deleting a document removes its active document record/text/suggestions and
  attempts file deletion, but not profile text you previously copied or saved.
- Contact/goal deletion removes linked active contact/action/reply records;
  stored evidence, call/briefing snapshots, notifications and activity may remain.
- Hashed suppression identifiers remain to avoid contacting opted-out people.
  These are pseudonymous, not guaranteed anonymous.
- Disconnecting or pausing is not deletion. Removing Introkind data does not
  erase recipients' messages, Google events or independent provider records.

**[PUBLICATION BLOCKER: select and implement retention periods or defensible
criteria per category, including suppression, inactive accounts, orphan uploads,
logs, vendor copies and backups. No general automatic expiry or complete
account-deletion/export flow was established. Do not insert a deletion deadline
or promise a working request channel until operations can deliver it.]**

To request access, correction, export, deletion or to raise an objection,
**[OWNER INPUT: verified request process/contact, identity checks and applicable
response commitments]**. Rights and lawful exceptions depend on applicable law.
**[LEGAL REVIEW: add jurisdiction-specific rights, legal bases, retention
exceptions and complaint authority, and recipient notices for public-source
contacts who are not users.]**

## 8. Cookies, age and updates

Authentication/session technology is used for sign-in. A sidebar-preference
cookie is implemented in shared UI code; confirm whether the released layout
actually sets it. **[OWNER REVIEW: inventory actual browser storage and hosted
service cookies/analytics before deciding whether consent controls or an
additional cookie notice are required. No cookie audit was performed.]**

**[OWNER/LEGAL INPUT: minimum age, intended audience and safeguards. No age gate
or verified minors-handling process was established.]**

**[OWNER INPUT: effective date, policy-change notice process and version
history; no notification practice is promised by this draft.]**
