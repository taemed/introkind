---
name: Instagram reply provenance
description: Conservative eligibility and evidence limits for experimental companion reply checks.
---

Instagram reply scanning must not infer an account/thread binding from an old
sent status, a handle, a sender display name, or owner-confirmed delivery alone.
Missing original outgoing provenance stays an explicit manual-import case;
never resend outreach merely to enable scanning.

**Why:** This is a browser-companion prototype, not a Meta API integration.
The approved scope forbids reading a real private inbox or sending a real DM
without separately approved controlled-test consent. Synthetic semantic DOM
fixtures establish fail-closed behavior, not current Instagram compatibility.

**How to apply:** Keep live compatibility labeled unverified until an approved
exact-account/recipient test supplies evidence. Account switches, duplicate
handles across goals and unknown message markup require manual review rather
than heuristic matching or inbox-wide collection.

Provenance tests must include the real JSONB persistence boundary, not only
in-memory JavaScript fixtures. Compare structured identity values semantically,
not by object insertion order.

**Why:** PostgreSQL JSONB can reorder object keys. In-memory comparisons can
pass while a saved-and-reloaded proof falsely rejects the same conversation.

**How to apply:** Exercise save, reload, scan issuance and ingestion together
when changing identity proofs or state snapshots.
