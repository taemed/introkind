import OpenAI from "openai";
import Anthropic from "@anthropic-ai/sdk";
import { GoogleGenAI } from "@google/genai";
import { openai } from "@workspace/integrations-openai-ai-server";

export type Model = { id: string; provider: "openai" | "anthropic" | "gemini" | "openrouter"; input: number; output: number; cached: number; search?: number };
// USD / 1M tokens. Public sources verified before this run; no cache discounts
// are assumed for spending reservations. Reasoning tokens count as output.
export const models: Model[] = [
  { id: "gpt-5.4-mini", provider: "openai", input: .75, output: 4.5, cached: .075, search: .01 },
  { id: "gpt-6-luna", provider: "openai", input: .1, output: .5, cached: .01, search: .01 },
  { id: "claude-haiku-5-5", provider: "anthropic", input: .1, output: .5, cached: .01, search: .01 },
  { id: "gemini-3.8-flash", provider: "gemini", input: .75, output: 3.75, cached: .075, search: .014 },
  { id: "deepseek/deepseek-v4.1-flash-1017", provider: "openrouter", input: .02, output: .2, cached: .001 },
  { id: "claude-sonnet-5-5", provider: "anthropic", input: 2, output: 10, cached: .1, search: .01 },
];
export const MAX_OUTPUT = 8192;
export type Result = { text: string; input: number; output: number; cached: number; cacheWrite: number; reasoning: number | null; searches: number; cost?: number; reportedModel: string; sources: string[] };
const oai = openai.withOptions({ maxRetries: 0, timeout: 90_000 });
const anthropic = new Anthropic({ apiKey: process.env.AI_INTEGRATIONS_ANTHROPIC_API_KEY, baseURL: process.env.AI_INTEGRATIONS_ANTHROPIC_BASE_URL, maxRetries: 0, timeout: 90_000 });
const gemini = new GoogleGenAI({ apiKey: process.env.AI_INTEGRATIONS_GEMINI_API_KEY, httpOptions: { apiVersion: "", baseUrl: process.env.AI_INTEGRATIONS_GEMINI_BASE_URL, timeout: 90_000, retryOptions: { attempts: 1 } } });
const router = new OpenAI({ apiKey: process.env.AI_INTEGRATIONS_OPENROUTER_API_KEY, baseURL: process.env.AI_INTEGRATIONS_OPENROUTER_BASE_URL, maxRetries: 0, timeout: 90_000 });

export function cost(m: Model, r: Result) {
  // Anthropic's input_tokens excludes cache reads/writes; other APIs include
  // cached tokens in prompt totals. Normalize that difference here.
  const uncached = m.provider === "anthropic" ? r.input : Math.max(0, r.input - r.cached);
  const longHaiku = m.id === "claude-haiku-5-5" && r.input + r.cached > 100_000;
  const inputRate = longHaiku ? .5 : m.input;
  const outputRate = longHaiku ? 2.5 : m.output;
  const cachedRate = longHaiku ? .05 : m.cached;
  return (uncached * inputRate + r.cached * cachedRate + r.cacheWrite * inputRate * 1.25 + r.output * outputRate) / 1e6 + r.searches * (m.search || 0);
}
export async function generate(m: Model, system: string, user: string, research = false): Promise<Result> {
  if (m.provider === "openai" && research) {
    const params: OpenAI.Responses.ResponseCreateParamsNonStreaming & { max_tool_calls: number } = {
      model: m.id, max_output_tokens: MAX_OUTPUT, max_tool_calls: 2,
      tools: [{ type: "web_search" }], include: ["web_search_call.action.sources"],
      instructions: system, input: user,
    };
    const r = await oai.responses.create(params);
    const sources: string[] = [];
    let searches = 0;
    for (const x of r.output) {
      if (x.type === "web_search_call") {
        searches++;
        if (x.action.type === "search" && "sources" in x.action) for (const source of x.action.sources || []) sources.push(source.url);
      }
      if (x.type === "message") for (const c of x.content) if (c.type === "output_text") for (const a of c.annotations) if (a.type === "url_citation") sources.push(a.url);
    }
    if (!r.usage) throw new Error("MISSING_USAGE");
    return { text: r.output_text, input: r.usage.input_tokens, output: r.usage.output_tokens, cached: r.usage.input_tokens_details?.cached_tokens || 0, cacheWrite: 0, reasoning: r.usage.output_tokens_details?.reasoning_tokens || 0, searches, reportedModel: r.model, sources: [...new Set(sources)] };
  }
  if (m.provider === "openai" || m.provider === "openrouter") {
    if (research) throw new Error("NO_RESEARCH_ADAPTER");
    const options: OpenAI.ChatCompletionCreateParamsNonStreaming & { provider?: object } = {
      model: m.id, max_completion_tokens: MAX_OUTPUT, response_format: { type: "json_object" },
      messages: [{ role: "system", content: system }, { role: "user", content: user }],
    };
    if (m.provider === "openrouter") options.provider = { allow_fallbacks: false, max_price: { prompt: m.input, completion: m.output }, data_collection: "deny" };
    const r = m.provider === "openrouter" ? await router.chat.completions.create(options) : await oai.chat.completions.create(options);
    if (!r.usage) throw new Error("MISSING_USAGE");
    const usage = r.usage as typeof r.usage & { cost?: number };
    return { text: r.choices[0]?.message?.content || "", input: usage.prompt_tokens, output: usage.completion_tokens, cached: usage.prompt_tokens_details?.cached_tokens || 0, cacheWrite: 0, reasoning: usage.completion_tokens_details?.reasoning_tokens || 0, searches: 0, reportedModel: r.model, sources: [], cost: usage.cost };
  }
  if (m.provider === "anthropic") {
    const r = await anthropic.messages.create({
      model: m.id, max_tokens: MAX_OUTPUT, system, messages: [{ role: "user", content: user }],
      ...(research ? { tools: [{ type: "web_search_20250305" as const, name: "web_search", max_uses: 2 }] } : {}),
    });
    const usage = r.usage;
    const sources: string[] = [];
    for (const x of r.content) {
      if (x.type === "text") for (const c of x.citations || []) if (c.type === "web_search_result_location") sources.push(c.url);
      if (x.type === "web_search_tool_result" && Array.isArray(x.content)) for (const item of x.content) if (item.type === "web_search_result") sources.push(item.url);
    }
    return { text: r.content.filter(x => x.type === "text").map(x => x.text).join("\n"), input: usage.input_tokens, output: usage.output_tokens, cached: usage.cache_read_input_tokens || 0, cacheWrite: usage.cache_creation_input_tokens || 0, reasoning: null, searches: usage.server_tool_use?.web_search_requests || 0, reportedModel: r.model, sources: [...new Set(sources)] };
  }
  // No free search allowances assumed: Google does not guarantee a separate
  // allowance for this managed-access route. Record every reported query.
  if (research) throw new Error("UNCAPPED_NATIVE_SEARCH_NOT_BENCHMARKED");
  const r = await gemini.models.generateContent({
    model: m.id, contents: [{ role: "user", parts: [{ text: user }] }],
    config: { systemInstruction: system, maxOutputTokens: MAX_OUTPUT,
      ...(research ? { tools: [{ googleSearch: {} }] } : { responseMimeType: "application/json" }) },
  });
  const u = r.usageMetadata;
  if (!u?.promptTokenCount || u.candidatesTokenCount === undefined) throw new Error("MISSING_USAGE");
  const grounding = r.candidates?.[0]?.groundingMetadata;
  return { text: r.text || "", input: u.promptTokenCount, output: u.candidatesTokenCount + (u.thoughtsTokenCount || 0), cached: u.cachedContentTokenCount || 0, cacheWrite: 0, reasoning: u.thoughtsTokenCount || 0, searches: grounding?.webSearchQueries?.length || 0, reportedModel: r.modelVersion || m.id, sources: [...new Set((grounding?.groundingChunks || []).flatMap(c => c.web?.uri ? [c.web.uri] : []))] };
}
