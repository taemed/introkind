---
name: Calendar consent boundaries
description: Why scheduling intentionally prefers human review over interpreting flexible acceptance language.
---

Calendar consent must not depend on an AI model's confidence or review flag.
Prefer false negatives that require human review to interpreting vague acceptance.
The narrow English full-date, local-time and explicit-timezone acceptance grammar
is intentional; do not broaden it using another model as the final authority.

**Why:** The controlled model benchmark selected one of two offered times from
“Yes, that works” despite a prompt explicitly forbidding ambiguous confirmation.
Prompt compliance alone is not adequate authorization for an external booking.

**How to apply:** Keep deterministic evidence checks at both planning and
execution. Broader language or relative references need a separately validated
deterministic parser or an explicit human proposal and approval, not a relaxed
prompt. Legacy scheduling metadata without provenance must require a new proposal.
