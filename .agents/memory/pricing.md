---
name: Cost-based pricing
description: User's commercial pricing direction and requirement for an inference-cost basis.
---

## Launch scope

Launch with a free account with limited use and paid plans coming soon. Defer Stripe and paid subscriptions.

**Why:** The user said “i cant do stripe, let's just have a free account with limited use with paid plans coming soon and then publish”.

**How to apply:** Do not re-enable checkout or merge paid-plan activation into the launch without a new explicit request. Keep future pricing work separate from the free launch.

## Publishing without Stripe

Free-only application code does not remove the project-level Stripe connector or its publishing requirements.

**Why:** Publishing was still blocked by Stripe setup after the free plan shipped; the connector remained attached even though the app had no Stripe SDK, startup initialization or checkout routes.

**How to apply:** Check connector registration as well as code. For a free-only launch, have the user disconnect Stripe through Integrations → Connectors → Stripe → Manage → Edit under API keys, following current Replit documentation. Do not request live payment keys or suggest payment activation to solve a free-launch blocker.

## Future paid pricing

Introkind subscription pricing should be based on inference costs per message,
not arbitrary launch-price guesses. The user selected US dollars and wants
cheaper Starter and Pro tiers, with an Ultra tier close to $60.

**Why:** The user challenged the initial unmeasured $29/$79 proposal:
“on what basis have you decided those prices, it should be based on inference
costs per message.”

The user also wants to evaluate whether Introkind should use a single provider or
a combination, selecting any combination on price and performance rather
than assuming the current provider is the best choice.

**How to apply:** Distinguish provider token rates and illustrative calculations
from measured application costs. Include contact research and tool calls,
regenerations, follow-ups, and reply drafting when evaluating allowances.
Confirm actual plan prices and limits before creating Stripe products.
