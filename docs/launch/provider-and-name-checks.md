# Provider dependencies and preliminary brand screening

**Research date: 5 December 2026. No legal clearance or provider approval.**
Dates below are access dates unless explicitly described as a source's own date.
Search results are leads, not proof of rights, authorization or live compatibility.

## LinkedIn: private experiment is not an approved public feature

The implementation uses a local unpacked Chrome extension to inspect visible
profiles/conversations and submit invitations/messages in the user's signed-in
browser. It does not use an approved LinkedIn messaging integration. Owner
consent, exact-action guards, low volume and visible browser operation do not
constitute LinkedIn permission.

Official references:

- [LinkedIn User Agreement, especially section 8.2](https://www.linkedin.com/legal/user-agreement)
- [Prohibited software and extensions](https://www.linkedin.com/help/linkedin/answer/a1341387/prohibited-software-and-extensions?lang=en)

**Access limitation:** both official pages failed automated retrieval, including
alternate official URL forms. An official-domain search returned no usable
text. A general search surfaced an unofficial mirror of the agreement and
third-party summaries describing prohibitions on bots/browser plugins and
automated messaging. Those are not a substitute for verifying the current
official wording; no current effective date or fresh official-text confirmation
is asserted here. Earlier project research also recorded these restrictions
and found no established public partnership route for this exact autonomous
outreach use case.

Treat browser outreach as a provider-policy blocker for a provider-approved
public offering. Owner/provider counsel must retrieve and archive the current
official terms and obtain applicable permission or decide a compliant public
scope. Do not market it as approved, safe from account restrictions, or permitted
because competitors use similar automation. Private testing is not exempt from
terms and can expose the test account to restrictions.

## Instagram: official messaging does not replace cold outbound

- [Instagram Terms of Use](https://help.instagram.com/581066165581870) — full
  official text retrieved. Section 4.2 prohibits automated access/collection
  without express permission, including while logged in, and bypassing
  technological restrictions.
- [Meta Send Messages guide](https://developers.facebook.com/docs/instagram-platform/instagram-api-with-instagram-login/messaging-api)
  — official text retrieved; source says updated **28 September 2026**.

The current private adapter is DOM-based, not a Meta API grant. The official
guide says an Instagram user must first message the app user's professional
account before the app can message that user. Most actions open a 24-hour
standard messaging window; the retrieved guide describes an up-to-seven-day
window for a first message following a Click-to-Direct ad. These limited cases
do **not** permit arbitrary new networking DMs.

For this Instagram Login route the guide lists `instagram_business_basic` and
`instagram_business_manage_messages`, access tokens and webhook subscriptions.
Serving accounts the developer does not own/manage requires Advanced Access;
Standard Access is for owned/managed or app-added accounts. Provider App Review
and any applicable business/account verification must be confirmed for the
chosen product and permissions; none was inspected or obtained here.

The user requires initiating new DMs, so switching to official inbound messaging
would change the product, not finish the same feature. Resolve public feature
scope/permission separately. Automatic reply import, if added by concurrent
work, would not authorize cold outbound or remove this dependency.

## Google: public Gmail/Calendar access is a separate approval project

Official sources retrieved:

| ID | Source | What it establishes |
| --- | --- | --- |
| G1 | [Gmail scopes](https://developers.google.com/workspace/gmail/api/auth/scopes) | `gmail.send` is sensitive; `gmail.readonly` is restricted; server storage/transmission of restricted data requires security assessment. |
| G2 | [Restricted-scope verification](https://developers.google.com/identity/protocols/oauth2/production-readiness/restricted-scope-verification) | Public verification, allowed-use review, server-access assessment and annual reassessment; limited exceptions are not public-launch approval. |
| G3 | [Verification requirements](https://support.google.com/cloud/answer/13464321?hl=en) | Verified-domain descriptive homepage, linked matching privacy notice/consent branding, scope justification, contact details and end-to-end demonstration. |
| G4 | [Workspace user data/developer policy](https://developers.google.com/workspace/workspace-api-user-data-developer-policy) | Minimum permissions; prominent pre-consent disclosure; Limited Use, restricted human access, security and deletion documentation; AI-use restrictions. Source says last updated **3 September 2026**. |
| G5 | [Calendar scopes](https://developers.google.com/workspace/calendar/api/auth) | Actual capabilities of event and free/busy grants, including narrower alternatives to assess. |

Observed requested scopes (not merely proposed permissions):

| Scope suffix under `https://www.googleapis.com/auth/` | Actual use and review issue |
| --- | --- |
| `gmail.send` | Send the user's outreach and threaded replies. Sensitive-scope review. |
| `gmail.readonly` | Query contacted senders and retrieve full messages for matching threads. Restricted, mailbox-wide capability despite narrower application queries. |
| `calendar.events` | Create primary-calendar invitations, request Meet conference data and read event links. Grant can view/edit events on all calendars; assess narrower scopes. |
| `calendar.freebusy` | Read busy intervals; current code queries primary calendar only. Grant capability is broader than this query. |
| `userinfo.email` | Identify the connected account; separate from app sign-in. |

Public-release dependencies:

1. Owner configures an OAuth web client, enables APIs and verifies the real
   redirect URI/domain. Historical handover reported missing Google client
   credentials; configuration was **not rechecked** here.
2. Owner/provider reviewer establishes allowed use for this networking/AI use
   case, justifies each least-privilege scope, supplies the demonstration and
   obtains sensitive/restricted verification as applicable.
3. Because Gmail bodies traverse/store on the server and may enter AI reply
   context, plan for the restricted-data security assessment and annual renewal,
   unless Google explicitly confirms an applicable exception. No assessment,
   assessor purchase, cost or completion date is asserted.
4. Resolve and disclose the AI transfer through Replit to the selected provider:
   consent, subprocessors, access, retention, contracts, security and derived-data
   handling. G4 prohibits general-model training/improvement beyond its narrow
   permitted personalized-user exception; merely calling an API is not compliance
   evidence. This code implements inference, not a training pipeline.
5. Publish accurate, reviewed policies and prominent in-product pre-consent
   disclosures through separately approved implementation; a repository draft
   does not satisfy G3/G4.
6. Confirm restricted human-access procedures and data deletion across active
   records, copies, backups and vendors. Add a Limited Use compliance statement
   only after its underlying practices can be substantiated.

Testing-mode authorization is limited to configured test users and is not a
workaround for a public service. App sign-in via Clerk/Google and the separate
Gmail/Calendar OAuth grant have different clients/branding/permissions. Neither
proves the other is ready. No provider account was changed.

## Introkind name: preliminary indexed-web check only

Queries run: `"Introkind"`, `"IntroKind" company`, `"Introkind" software`,
`"Intro Kind" networking`, `"Introkind" trademark`, and
`"Introkind" logo networking software`.

| Finding | Evidence and limits |
| --- | --- |
| Exact word has pre-existing non-product usage | [Vox, “Hoe overleef je de intro?”](https://www.voxweb.nl/nieuws/hoe-overleef-je-de-intro), published 20 August 2019, fetched successfully: uses “introkind” in Dutch student-introduction context. Not evidence of a software trademark. |
| Exact hashtag is indexed | [StartUp Nijmegen video](https://www.facebook.com/StartUpNijmegen/videos/van-een-hekel-aan-bed-opmaken-naar-een-businessideezou-jij-dit-kopen-introkind-i/1777473753613132) surfaced `#introkind`. Search snippet only; not an ownership or handle-availability finding. |
| Related “Intro” networking brands surfaced | [The Intro App](https://the-intro-app.com/) indexed AI-powered introduction orchestration; fresh retrieval failed DNS resolution. [introNetworks software](https://intronetworks.com/software) indexed networking software, but fresh retrieval returned “Page not found.” Leads for counsel, not confirmed current competitors or conflicts. |
| No substantiated exact-name commercial software match established in this search | This is **not** “no conflict,” “available” or “unregistered.” Results included unrelated/noisy pages; unindexed, pending, local, phonetic and common-law rights remain unchecked. |

No registry results are claimed. [USPTO's comprehensive-clearance guidance](https://www.uspto.gov/trademarks/search/comprehensive-clearance-search-similar-trademarks)
was fetched and explains confusing similarity for related goods/services,
registered/pending marks and common-law use. After the owner selects territories,
qualified review should cover variants, sound/meaning and relevant software,
SaaS and networking services, not just exact spelling.

Registry starting points, **not completed searches**:
[USPTO](https://tmsearch.uspto.gov/),
[UK IPO word/image search](https://trademarks.ipo.gov.uk/ipo-tmtext),
[EUIPO/TMview](https://www.tmdn.org/tmview/), and
[WIPO Global Brand Database](https://www.wipo.int/en/web/global-brand-database).
WIPO's official database overview was fetched; its coverage is not every right
in every territory. No domain registration, registrar availability, social
handle claim, corporate-name approval, purchase or filing was attempted.

## Common ground symbol: limited preliminary similarity check

Reviewed the actual approved icon export and SVG: two inward curved forms around
a slanted central form, a three-part mark, with an outlined Fraunces wordmark.
Provenance and font licences are in `../brand/introkind/`; generation and owner
approval do not establish exclusivity, copyright protection or non-infringement.

Queries included `"Introkind" logo`, `"common ground" logo symbol`,
`"interlocking" "three" logo networking`, and `"three petals" networking logo`.
Results include generic networking-logo catalogues and unrelated identities.
One concrete comparison was [Corus International, designer's project page](https://cghnyc.com/work/project/corus/),
visually inspected on the research date: three coloured open loops around a
centre. Introkind is not an identical rendering: its silhouette, central solid
form and arrangement differ. The shared three-part connection motif is a reason
for broader figurative review, **not** a finding of legal conflict or clearance.

No uploaded-image reverse search, official image-similarity registry search,
design-code search or comprehensive comparison was completed. A text search
cannot exclude visually similar marks. Owner/legal next step: search the
actual monochrome symbol, lockup and wordmark using image/design searches in
target territories and evaluate related goods/services, provenance and rights.
No logo change or rights guarantee follows from this preliminary check.
