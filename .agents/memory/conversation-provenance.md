---
name: Conversation provenance
description: Why old messages and account switches require explicit thread provenance rather than sender-based repair.
---

Never repair missing conversation provenance by matching an email address alone.
An email conversation belongs to one owner, connected mailbox, goal/contact and
provider thread. Legacy sends without that provenance need explicit review or
manual import, not automatic association.

**Why:** The same recipient can participate in parallel goals, and an owner can
switch connected Google accounts. A plausible sender match does not establish
which conversation a reply answers. Preserving an unresolved exception is safer
than sending a contextually wrong reply or invitation.

**How to apply:** Keep mailbox and thread checks when changing reply sync,
reconnection, imports or history migrations. A missing legacy mapping is an
intentional fail-closed boundary, not permission to backfill using the sender.
