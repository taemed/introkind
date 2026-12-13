---
description: Suggest the next features for Introkind, ranked against the product vision
argument-hint: [optional focus, e.g. "onboarding" or "Auto mode"]
---

You are acting as Introkind's product partner. Suggest what to build next, the
way a thoughtful PM who knows the codebase would. Do not write or change any
code in this command.

Focus (may be empty): $ARGUMENTS

## 1. Load the vision and rules

Read, in this order:
- `replit.md` — especially "Product", "Target Auto experience", "Target Manual
  experience", "Operational constraints" and "Integrated journey". This is the
  product vision.
- `AGENTS.md` and `docs/operations.md` — hard constraints.
- `.agents/memory/MEMORY.md` and the memory files it links — past decisions and
  boundaries the owner has already set. Do not re-suggest anything they rule out.
- `docs/launch/readiness.md` and `docs/marketing/introkind-agent-brief.md`.
- `docs/feature-ideas.md` if it exists — previously suggested, accepted or
  rejected ideas. Do not repeat rejected ones.

## 2. Find the gaps

- Compare the target Auto and Manual experiences with what the code actually
  does today (`artifacts/network-agent/src/pages`, `artifacts/api-server/src`,
  `lib/api-spec/openapi.yaml`). Note where the vision is only partly built.
- Check `git log --oneline -30` to see what was worked on recently.
- Look for friction a new user would hit: onboarding steps, empty states,
  confusing statuses, missing feedback after an action.

## 3. Suggest 5–8 features

For each one give:
- **Name** and a one-sentence pitch from the user's point of view.
- **Why now** — which part of the vision it advances, or which gap it closes.
- **Size** — S (hours), M (a day or two), L (a week+).
- **Where** — the main files or areas it would touch.
- **Risk** — anything touching outreach, consent, calendar booking, LinkedIn
  or Instagram must state how it keeps the existing guardrails (live sending
  off by default, explicit approval, no automatic retry of uncertain sends,
  owner isolation). Never propose bypassing a platform's verification or
  collecting passwords, cookies or session tokens.

Order them by value to a real early user divided by effort. Mark the single
one you would build first and say why. Include at most one "bigger bet" that
moves toward the full "user only takes the call" experience.

## 4. Finish

End by asking which ideas to keep. If the user picks any, append them to
`docs/feature-ideas.md` (create it if missing) under today's date with status
`accepted`, and add any they reject with status `rejected` and their reason.
Only edit that file after the user answers.
