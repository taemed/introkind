# Public-launch readiness matrix

**5 December 2026 — overall status: NOT CLEARED FOR PUBLIC LAUNCH.**
This is a preparation deliverable, not a launch authorization.

Legend: **Observed** = code inspected; **Historical** = earlier handover;
**Unverified** = no current operational evidence; **Decision** = owner/provider/legal
resolution required. “Implemented” never means “live-tested” or “approved.”

| Gate | Evidence/status | Who must close it / release evidence |
| --- | --- | --- |
| Core implementation | Observed owner-scoped workspaces, approval/delegation controls, bounded dispatch, messages, documents and primary-calendar scheduling. | Engineering: reconcile merged release and known limits in [inventory](data-inventory.md). |
| Fixture/static verification | Historical handovers report backend safeguards, type/build checks, stubbed provider flows and some signed-in UI checks. Not rerun here. | Engineering: attach current release-specific results; fixtures do not prove Gmail delivery, Meet creation or social UI compatibility. |
| Account authorization | Historical Google setup missing client credentials; not freshly inspected. Clerk app sign-in is not Gmail/Calendar consent. | Owner: provider configuration, test-account grants, exact scopes/brand and revocation evidence. No secret values in records. |
| Exact-action live verification | No live sends/bookings performed here. Prior handover explicitly leaves provider actions unverified. | Owner + engineering: separately approve and execute [test checklist](live-test-checklist.md), retain restricted evidence. Account connection alone cannot close this gate. |
| Social provider permission | Private LinkedIn/Instagram browser experiments, not approved public integrations; LinkedIn current official text retrieval blocked. | Owner/provider/legal: verify current official terms and permissible public scope/permission. Automatic Instagram inbound work cannot resolve outbound authorization. |
| Google public-app approval | Restricted `gmail.readonly`, server/AI data path, sensitive scopes; no approval/assessment evidence. | Owner + Google + qualified assessor as applicable: scopes/use-case verification, domain/brand/demo, Limited Use practices, assessment and renewal plan. |
| Brand installation | Approved assets exist; separate installation work was reported implemented during preparation. Not revalidated here. | Engineering/owner: attach installation acceptance. Visual acceptance is not clearance. |
| Name/logo rights | Preliminary indexed searches and one visual comparison only; no registry clearance, domain/handle finding or purchase. | Owner + qualified legal reviewer: territory/goods selection, word/figurative/common-law review and rights decision. |
| Privacy/terms | Internal [privacy](privacy-draft.md) and [terms](terms-draft.md) drafts prepared from observed flows. Not public or legally approved. | Owner/legal: fill operator, territories, contacts, legal bases/rights, retention, consumer terms and acceptance/update process. |
| Data rights and retention | Partial record deletion/disconnect observed; complete account erasure/export, cascade, expiry and backup/vendor purge not established. | Owner + engineering: operational request channel, tested procedure and honest policy commitments. |
| AI/vendor handling | Model path observed; provider/intermediary retention, training settings, regions and contracts unverified. | Owner/vendor/legal: confirm subprocessors, transfers, consent, access restrictions and Google-derived-data obligations. |
| Operational safety | Guardrails in code are not a security certification. No incident process, recovery drill, log/access audit or abuse response evidence established. | Owner/engineering: assign incident/support/abuse contacts, review access and restoration/deletion procedures. No security/performance scan requested or run. |
| Payment readiness | Separate subscription task currently awaiting owner input; installation and token counters are not verified billing. | Owner + billing workstream: approve costs/prices/merchant terms; validate checkout/webhooks/entitlements/refunds/cancellation and separately authorize any real charge. |
| Public deployment/policy links | Not part of this task; no publication or live-page change. | Owner: only after above gates, authorize publication separately; verify approved notices, consent links, URLs and feature claims in the actual release. |

## Concrete owner decision register

1. **Operator and audience:** legal operator/address, countries and business vs
   consumer use, intended age, privacy/support/abuse contacts, and responsible
   staff. These are unknown, not implied by a test timezone.
2. **Public product scope:** provider-approved features versus private experiments;
   cold Instagram DM initiation remains required by the user, not solved by
   official inbound messaging. No silent scope change.
3. **Google and AI obligations:** establish permitted use, grant scope, review/
   assessment route, budget/ownership and vendor processing assurances. No money
   or provider-account change is authorized by this packet.
4. **Data lifecycle:** lawful reasons/periods for each category; account deletion,
   export and recipient requests; suppression exceptions; backup, orphan-upload
   and vendor handling. Current controls do not support universal erasure claims.
5. **Legal/commercial sign-off:** name/logo clearance territories, contracts,
   privacy/marketing obligations for contacted non-users, consumer and billing
   rights and policy acceptance/change handling.

## Release sign-off record (blank by design)

| Required field | Entry |
| --- | --- |
| Exact release and public feature scope | NOT PROVIDED |
| Engineering implementation + current test evidence | NOT PROVIDED |
| Account authorization + exact-action live results | NOT PROVIDED |
| Provider approval/assessment evidence and expiry | NOT PROVIDED |
| Payment readiness evidence | NOT PROVIDED |
| Operator/legal decisions and reviewed policy versions | NOT PROVIDED |
| Operational owner and incident/data-rights process | NOT PROVIDED |
| Owner's separate publication decision/date | NOT AUTHORIZED |

Do not close a gate from a neighbouring gate's evidence. A successful personal
test is not public authorization; legal review is not a passing payment test;
published terms are not proof the described deletion process works.
