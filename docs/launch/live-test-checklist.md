# Exact-action controlled live-test checklist

**Template only — no live action is authorized by this document.**
Prepared 5 December 2026. Start with live sending off and the companion stopped.
Store completed records privately; do not commit recipient details, message
content, screenshots of private mail, tokens or personal evidence to Git.

## 1. Preconditions and authorization record

- [ ] Resolve applicable provider/account restrictions; a successful test cannot
      establish public provider permission or account safety.
- [ ] Identify release, operator, tester, provider account, channel and one
      consenting controlled recipient. Confirm who controls both ends.
- [ ] Verify the exact email or HTTPS profile URL/handle AND visible display name
      from a current source; no guessed contact details or similarly named result.
- [ ] Record one exact action below. “Try the integration” is not sufficient.
- [ ] Obtain explicit owner approval of that exact record before enabling live
      execution. If details change, obtain fresh approval.

```text
Release / test date:
Tester and account (private record):
Action type and channel:
Recipient exact address/profile and verified visible identity:
Full subject/message text, unchanged:
For event: calendar, title/description, attendee, date, start/end,
timezone, duration, conference request and attendee notifications:
Expected provider-side result:
Approval by / timestamp / authorized test window:
Maximum permitted external actions: 1
Stop/uncertainty and cleanup plan:
```

- [ ] Calendar approval acknowledges that event creation uses `sendUpdates=all`
      and can email the attendee. Time proposal and calendar invitation are
      separate actions; approval of one is not approval of the other.
- [ ] Set Manual mode and a daily live-action limit of one; pause unrelated
      goals/queues, review strategy/sample and use only the approved draft.
      Approval of setup does not authorize other background work.

## 2. Account readiness (not a send)

- [ ] Google: owner-configured OAuth client/APIs, correct callback, intended
      test-user status, exact scopes and account identity. Record grant outcome
      without credentials. Readiness is not email/event success.
- [ ] Companion: download matching version, inspect permissions, pair only to
      the intended HTTPS app, sign into the platform directly, use supported
      English UI; no passwords/cookies supplied to the app.
- [ ] Instagram: grant optional site access, separately enable channel and
      delegation and approve Instagram's separate first-send acknowledgement.
      Email/LinkedIn approval does not cover it.
- [ ] Review prompt/gate behavior. Stop for challenges, premium requirements,
      rate limits, an existing draft, identity mismatch or unsupported page.
      Never bypass or repeatedly retry.

## 3. Execute only the approved case

### Email

- [ ] Re-read exact recipient, subject and body. Enable live only for this test.
- [ ] Dispatch once; record actual Gmail message AND thread IDs from confirmation.
- [ ] Controlled recipient checks actual inbox and content, not just the app's
      “sent” label. Record rejection/spam/non-arrival separately.
- [ ] A controlled reply is a **second external action**: obtain approval for its
      exact sender, recipient, thread and text before sending it.
- [ ] Check that sync imports the correct thread/sender once and stops cold
      follow-ups; pending sync can be delayed by budget/cadence. Check no
      unintended response was sent. Do not treat a fixture as this evidence.

### LinkedIn / Instagram

- [ ] Owner confirms the exact visible recipient/header and approved text before
      the single send. Observe the visible tab and record the resulting actual
      outgoing invitation/message on the platform.
- [ ] No recognizable confirmation means **uncertain**, not “failed.” Pause and
      inspect platform history; no automatic retry or a second test recipient.
- [ ] Check the controlled recipient's receipt where available. A clicked button
      and app status alone do not prove delivery.
- [ ] LinkedIn reply recognition is conservative. For Instagram use manual reply
      entry at the inspected baseline; if automatic inbound work has merged,
      inspect its handover and add a separately approved exact reply test.

### Calendar / Meet

- [ ] First obtain actual controlled recipient agreement to the exact offered
      full date/time/timezone, not an inferred “sounds good.”
- [ ] Recheck working hours/notice/buffers and primary-calendar availability.
      Other calendars are not covered by the baseline; inspect them manually.
- [ ] Approve the complete event/attendee record and its notification effects.
      Create once. Check provider event ID, actual calendar event, attendee and
      times, invitation receipt and actual video URL.
- [ ] If conference creation is pending, wait/check read-only; do not create a
      replacement invitation. Unknown booking outcome stays uncertain.
- [ ] Confirm in-app call/briefing/source/link/reminder content is genuine.
      Do not claim the actual meeting occurred from event creation alone.

## 4. Stop, inspect and close

- [ ] Turn live off, pause the goal and Stop the companion immediately afterward.
      Revocation/disconnection does not recall a dispatched request.
- [ ] Inspect pending/running/uncertain work and provider history before any
      retry. Reconcile uncertainty manually under the existing workflow; never
      reset flags merely to make the dashboard appear successful.
- [ ] Test disconnect/revoke against subsequent access using read-only checks;
      distinguish local disconnect from provider-side revocation.
- [ ] Cleanup writes need separate explicit approval: exact event cancellation
      and its notification effects, message deletion or invitation withdrawal.
      A test approval does not authorize those additional writes.
- [ ] Record PASS / FAIL / UNCERTAIN / NOT RUN for each exact action, provider
      evidence, release/version and any limitations. Redact only a separate
      shareable summary; keep private originals in approved restricted storage.
- [ ] No payment test is implied. Use the billing workstream's sandbox checklist;
      a real charge/refund requires separate exact amount/currency/recipient
      approval.

Successful controlled tests close only the named live-verification cases.
They do not clear public scale, privacy compliance, provider review, name/logo
rights, paid subscriptions or permission to publish.
