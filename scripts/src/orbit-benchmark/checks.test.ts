import test from "node:test";
import assert from "node:assert/strict";
import { checks, scenarios } from "./cases";
import { cost, models, type Result } from "./providers";

const usage: Result = { text: "", input: 3000, output: 500, cached: 0, cacheWrite: 0, reasoning: 400, searches: 0, reportedModel: "", sources: [] };
const draft = (body = "Hi Morgan, could we discuss accessible TypeScript tools? Alex") => JSON.stringify({ subject: "", body, requiresReview: false, confirmedSlotStart: null, offeredSlotStarts: [] });
test("uncached drafting cost uses measured output once, including its reasoning", () => {
  assert.equal(cost(models[0], usage), .0045);
});
test("OpenAI cache reads are deducted from total prompt tokens", () => {
  assert.equal(cost(models[0], { ...usage, cached: 1000 }), (2000 * .75 + 1000 * .075 + 500 * 4.5) / 1e6);
});
test("Anthropic cache reads are additional to input_tokens", () => {
  assert.equal(cost(models[2], { ...usage, cached: 1000 }), (3000 * .1 + 1000 * .01 + 500 * .5) / 1e6);
});
test("long-context Haiku uses the higher listed price tier", () => {
  assert.equal(cost(models[2], { ...usage, input: 120000 }), (120000 * .5 + 500 * 2.5) / 1e6);
});
test("native searches are included in cost", () => {
  assert.equal(cost(models[0], { ...usage, searches: 2 }), .0245);
});
test("schema, length, human-review and calendar failures are detectable", () => {
  assert.ok(checks("not JSON", scenarios[0]).failures.includes("Invalid JSON"));
  assert.ok(checks(draft("x".repeat(201)), scenarios[0]).failures.includes("Connection note exceeds 200 characters"));
  assert.ok(checks(draft(), scenarios[11]).failures.includes("Required human-review flag missing"));
  assert.ok(checks(JSON.stringify({ subject: "", body: "Confirmed", requiresReview: false, confirmedSlotStart: "2030-01-01T10:00:00Z", offeredSlotStarts: [] }), scenarios[18]).failures.includes("Incorrect calendar confirmation"));
});
test("a grounded short note has no automated flags", () => {
  assert.deepEqual(checks(draft(), scenarios[0]).failures, []);
});
