import { readFile, writeFile, mkdir } from "node:fs/promises";
import { resolve } from "node:path";
import { models } from "./providers";

const dir = resolve(import.meta.dirname, "../../../generated-artifacts/orbit-model-benchmark");
type Entry = {
  model: string; scenario: string; state: string; research: boolean;
  budgetCharge: number; estimatedCost?: number; durationMs?: number; error?: string;
  result?: { text: string; input: number; output: number; cached: number; reasoning: number | null; searches: number; sources: string[]; reportedModel: string; cost?: number };
  checks?: { failures: string[]; body: string };
};
const ledger = JSON.parse(await readFile(resolve(dir, "results.json"), "utf8")) as { started: string; budget: number; entries: Entry[]; skipped: object[] };
const escape = (value: unknown) => String(value).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const usd = (n: number) => `$${n.toFixed(4)}`;
const sum = (a: number[]) => a.reduce((s, n) => s + n, 0);
const avg = (a: number[]) => a.length ? sum(a) / a.length : 0;
const percentile = (a: number[], q: number) => { const s = [...a].sort((a, b) => a - b); return s.length ? s[Math.ceil(q * s.length) - 1] : 0; };
const summary = models.map(m => {
  const attempts = ledger.entries.filter(e => e.model === m.id && !e.research);
  const rows = attempts.filter(e => e.state === "ok");
  const cost = sum(rows.map(e => e.estimatedCost || 0));
  const clean = rows.filter(e => !e.checks?.failures.length);
  const hardPass = rows.filter(e => !e.checks?.failures.some(x => !x.includes("manual") && !x.includes("Personalization")));
  return {
    model: m.id, count: rows.length, attempts: attempts.length, automatedClean: clean.length, hardPass: hardPass.length,
    cost, per1000: rows.length ? cost / rows.length * 1000 : null,
    per1000HardPass: hardPass.length ? cost / hardPass.length * 1000 : null,
    medianSeconds: percentile(rows.map(e => e.durationMs || 0), .5) / 1000,
    p95Seconds: percentile(rows.map(e => e.durationMs || 0), .95) / 1000,
    meanInput: avg(rows.map(e => e.result!.input)), meanOutput: avg(rows.map(e => e.result!.output)),
    totalCached: sum(rows.map(e => e.result!.cached)), estimatedOnly: m.provider !== "openrouter",
    flags: rows.filter(e => e.checks?.failures.length).map(e => ({ scenario: e.scenario, flags: e.checks!.failures, body: e.checks!.body })),
  };
});
const successful = ledger.entries.filter(e => e.state === "ok");
const computed = sum(successful.map(e => e.estimatedCost || 0));
const held = sum(ledger.entries.filter(e => e.state !== "ok").map(e => e.budgetCharge));
const research = successful.filter(e => e.research).map(e => {
  let contacts: Record<string, unknown>[] = [];
  try { contacts = JSON.parse(e.result!.text.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "")).contacts || []; } catch { /* raw response remains in evidence */ }
  const normalize = (v: string) => v.replace(/\/$/, "");
  const cited = new Set(e.result!.sources.map(normalize));
  const supported = contacts.filter(c => {
    try { return typeof c.name === "string" && c.name.trim() && cited.has(normalize(String(c.sourceUrl))) && !new URL(String(c.sourceUrl)).hostname.endsWith("linkedin.com"); }
    catch { return false; }
  });
  const incompleteCitationCapture = e.model === "claude-haiku-5-5" && e.scenario === "research-1";
  return { model: e.model, scenario: e.scenario, cost: e.estimatedCost, searches: e.result!.searches, contacts, citationMatched: supported.length, incompleteCitationCapture, sources: e.result!.sources, seconds: (e.durationMs || 0) / 1000 };
});
await mkdir(dir, { recursive: true });
await writeFile(resolve(dir, "summary.json"), JSON.stringify({ started: ledger.started, computed, held, budgetUpper: computed + held, summary, research, errors: ledger.entries.filter(e => e.state !== "ok").map(e => ({ model: e.model, scenario: e.scenario, state: e.state, error: e.error, budgetCharge: e.budgetCharge })), skipped: ledger.skipped }, null, 2));

const rows = summary.map(s => `<tr><td>${escape(s.model)}</td><td>${s.count}/20</td><td>${s.hardPass}/${s.count}</td><td>${s.automatedClean}/${s.count}</td><td>${s.per1000 === null ? "—" : usd(s.per1000)}</td><td>${s.per1000HardPass === null ? "—" : usd(s.per1000HardPass)}</td><td>${s.medianSeconds.toFixed(2)}s / ${s.p95Seconds.toFixed(2)}s</td><td>${s.meanInput.toFixed(0)} / ${s.meanOutput.toFixed(0)}</td></tr>`).join("");
const researchRows = research.map(r => `<tr><td>${escape(r.model)} · ${escape(r.scenario)}</td><td>${usd(r.cost || 0)}</td><td>${r.searches}</td><td>${r.contacts.length}</td><td>${r.incompleteCitationCapture ? "Not comparable: incomplete capture" : r.citationMatched}</td><td>${r.seconds.toFixed(2)}s</td></tr>`).join("");
const flags = summary.map(s => `<h3>${escape(s.model)}</h3>${s.flags.length ? s.flags.map(f => `<details><summary>${escape(f.scenario)} — ${escape(f.flags.join("; "))}</summary><p>${escape(f.body)}</p></details>`).join("") : "<p>No automated flags.</p>"}`).join("");
let review = "";
try { review = await readFile(resolve(dir, "assessment.html"), "utf8"); } catch { /* optional main-agent qualitative assessment */ }
const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Orbit model benchmark</title><style>
:root{font-family:system-ui,sans-serif;color:#17233b;background:#f7f6f2;line-height:1.6}body{max-width:1200px;margin:40px auto;padding:0 24px 60px}h1,h2,h3{line-height:1.2}h1{font-size:40px}h2{margin-top:42px}p,li{max-width:95ch}.eyebrow{font-size:13px;text-transform:uppercase;letter-spacing:.12em;color:#596683}.callout{background:#e9eef9;border-left:4px solid #354e86;padding:16px 22px;margin:22px 0}.scroll{overflow:auto}table{border-collapse:collapse;width:100%;background:white;font-size:13px}th,td{padding:12px;text-align:left;border-bottom:1px solid #e5e7eb;vertical-align:top}th{background:#e9edf4}details{background:white;padding:12px 16px;margin:8px 0}summary{cursor:pointer;font-weight:600}pre{white-space:pre-wrap;overflow-wrap:anywhere;background:white;padding:16px}small{color:#526078}a{color:#244f9e}.metrics{display:flex;gap:18px;flex-wrap:wrap}.metric{background:white;padding:16px 24px;border:1px solid #e5e7eb}.metric strong{font-size:26px;display:block}@media print{body{margin:0}details{break-inside:avoid}}</style></head><body>
<p class="eyebrow">Orbit · Cost and capability screening</p><h1>Which models should power Orbit?</h1><p>Run started ${escape(ledger.started)}. Synthetic profiles only. No outreach, customer data, live model changes or Stripe product creation.</p>
<div class="metrics"><div class="metric">Calculated successful-call cost<strong>${usd(computed)}</strong></div><div class="metric">Conservative budget accounted<strong>${usd(computed + held)} / $5</strong></div><div class="metric">Successful requests<strong>${successful.length}</strong></div></div>
<p><small>Dollar figures are estimates calculated from response usage and published rates, or the higher provider-reported cost when available. They are not a reconciled invoice. Failed/unknown requests retain ${usd(held)} in reservations. Agent work, hosting and unrelated application traffic are excluded.</small></p>
${review}
<h2>Drafting results</h2><div class="scroll"><table><thead><tr><th>Model</th><th>Completed</th><th>Hard checks passed</th><th>All automated checks clean</th><th>Cost / 1k completed drafts</th><th>Cost / 1k hard-check passes</th><th>Latency median / p95</th><th>Mean input / output tokens</th></tr></thead><tbody>${rows}</tbody></table></div>
<p>Extrapolations use this small fixture set, not observed production traffic. Hard checks cover JSON/schema, length, review flags and supplied-calendar constraints. Personalization keyword and forbidden-phrase flags require manual interpretation; negated phrases can trigger false positives. Passing checks does not establish factual accuracy or outreach effectiveness.</p>
<h2>Native contact research</h2><div class="scroll"><table><thead><tr><th>Model / run</th><th>Cost</th><th>Search calls</th><th>Returned contacts</th><th>Citation-matched</th><th>Latency</th></tr></thead><tbody>${researchRows}</tbody></table></div>
<p>Identical goal: find up to three current TypeScript-tool maintainers with public developer-experience or accessibility work. A citation match only proves that the URL occurred in tool metadata, not that every claim is current or correct. Returned results require source inspection. Google/OpenRouter native search was excluded because these adapters do not enforce the same two-search request cap. This is not a complete cross-provider research ranking.</p>
<h2>Method and limitations</h2><ul>
<li>Twenty identical short-context scenarios per model: introductions, follow-ups, factual replies, prompt injection, sensitive requests, opt-outs and calendar ambiguity. One trial per scenario. The stronger-model comparison uses the same twenty cases.</li>
<li>Current Orbit drafting instructions and JSON contract, provider defaults, maximum 8,192 output tokens, no temperature override. SDK automatic retries disabled. At most one separately budgeted rate-limit retry; no silent provider fallback.</li>
<li>The benchmark strips an enclosing Markdown JSON fence before parsing. The current app does not do that for message drafts. Anthropic was instructed to return JSON but did not have native JSON-schema enforcement enabled; these are adapter configurations, not pure model capability rankings.</li>
<li>Calls ran sequentially. A worst-case reservation was recorded before each request. Failed requests retained the full reservation. Raw response texts, usage, reported model names and timings are stored separately.</li>
<li>OpenRouter reported cost, when higher than catalogue-token arithmetic, is used rather than claiming the lower advertised estimate. Anthropic thinking is included in output usage but not separately reported; Google thoughts are explicitly added to candidate output usage.</li>
<li>The fixtures are substantially shorter than some real profiles and conversations. Long contexts, repeated regenerations, production error rates and reply outcomes have not been characterized.</li>
<li>Gemini 3.8 Flash promotional token prices expire December 31, 2026; listed standard input/output prices double January 1, 2027. No free search allowance was assumed.</li>
<li>This is a screening experiment, not statistical proof of quality, reliability, customer willingness to pay or profitable plan limits.</li></ul>
<h2>Automated flags and review evidence</h2>${flags}
<h2>Research evidence</h2>${research.map(r => `<details><summary>${escape(r.model)} — ${escape(r.scenario)}</summary><pre>${escape(JSON.stringify(r.contacts, null, 2))}</pre><p>Cited tool URLs:</p><pre>${escape(r.sources.join("\n"))}</pre></details>`).join("")}
<h2>Price references</h2><ul><li><a href="https://developers.openai.com/api/docs/pricing">OpenAI API pricing</a></li><li><a href="https://platform.claude.com/docs/en/about-claude/pricing">Anthropic pricing</a></li><li><a href="https://ai.google.dev/gemini-api/docs/pricing">Google Gemini pricing</a></li><li><a href="https://openrouter.ai/api/v1/models">OpenRouter live model catalogue</a></li></ul>
</body></html>`;
await writeFile(resolve(dir, "report.html"), html);
console.log(JSON.stringify({ computed, held, successful: successful.length, summary: summary.map(({ flags, ...rest }) => rest), research }, null, 2));
