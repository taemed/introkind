---
name: Background budget fairness
description: Shared spending limits must preserve forward progress and approval independently of provider authorization.
---

Background polling must leave useful work a bounded share of the shared budget.
Persist progress at a unit that fits the smallest supported allowance, not only
after a full provider page or research batch.

**Why:** An affordable daily limit is unusable if every day repeats an
unfinished batch, or idle checks consume the allowance before outreach can run.
Exhausting a spending limit does not revoke a provider authorization or change
the user's approval of an unsent action.

**How to apply:** Treat quota suspension as a resumable scheduling condition
when extending workers or providers. Keep queued approvals, resume after the
relevant reset, and reserve permission-repair prompts for actual connection
failures. Unknown outcomes after an external write must still fail closed;
never recategorize them as safe quota retries.
