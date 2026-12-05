# Orbit model screening

This is an isolated, synthetic-data experiment. It is not imported by the app,
does not read a workspace or database, and cannot send outreach.

## Safety and execution

- The approved budget for this run was **$5 in API usage**, not Agent or hosting
  charges. Do not start another paid run without approval.
- A normal invocation performs a dry run. Explicit paid execution:
  `pnpm --filter @workspace/scripts exec tsx src/orbit-benchmark/run.ts --execute`
- SDK retries are disabled; at most one rate-limit retry is separately reserved.
  Calls are sequential. Unknown or failed calls retain their full reservation.
- A saved pending request blocks resumption rather than risking a duplicate.
  A lock prevents two local processes from spending against the same ledger.
- Results are retained under `generated-artifacts/orbit-model-benchmark/`,
  excluded from Git and deployment. Do not delete or reset the ledger to bypass
  the approved budget.
- Model rates and context bounds must be checked before any new experiment.
  These rates are a snapshot, not a permanent pricing configuration.
- Native research is capped at two tool calls per request. Gemini/OpenRouter
  native research is excluded because the adapters do not enforce that cap.
  This does not mean those providers cannot perform research.

## Review

1. Read `blind-review.md` before `blind-labels.json` to assess writing without
   provider labels. Automated checks are a screening aid, not a factuality judge.
2. Inspect source pages before describing researched people as verified.
3. Generate the report without new model calls:
   `pnpm --filter @workspace/scripts exec tsx src/orbit-benchmark/report.ts`
4. `results.json` retains per-request usage, response text, model identifier,
   elapsed time, tool counts, calculated cost and reserved amounts.
5. `checks.test.ts` tests cost accounting and the deterministic checks without
   making model calls.

The experiment uses short synthetic profiles and one trial per case. It does
not establish production error rates, long-context costs or customer outcomes.
No subscription prices, plan quotas or live model routes are changed.
