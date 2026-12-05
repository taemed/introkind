---
name: Calendar recovery boundaries
description: Conservative recovery policy for uncertain Google invitations and durable JSON identity comparisons.
---

An uncertain invitation can be resolved only by reading and verifying its original
provider event, never by replaying creation or treating a human delivery attestation
as provider confirmation. Successful verification must not resume a paused goal or
discard approvals. Legacy requests without retained identity require manual review.

**Why:** Google can create an event before the caller loses the response. Retrying
can send duplicate invitations; a deterministic ID alone does not prove that an
existing event belongs to this owner and intended request.

**How to apply:** Preserve dispatch identity before external writes; recheck it
after external reads and commit booking state and derived records atomically.
Keep availability selection and the narrow scheduling acceptance grammar separate.

Persisted JSON identities must be compared by fields, not raw `JSON.stringify`
text whose property order is incidental.

**Why:** PostgreSQL JSONB reorders keys during persistence, so text equality can
incorrectly reject identical saved request/checkpoint objects.

**How to apply:** Use explicit field comparisons or a canonical serialization
when identity checks span a workspace persistence boundary.
