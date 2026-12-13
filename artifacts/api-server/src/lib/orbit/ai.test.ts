import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test, { type TestContext } from "node:test";
import { pool } from "@workspace/db";
import type { Campaign } from "./store";

const model = "azure-test-deployment";
process.env.OPENAI_MODEL = model;
const { initialState, now, readState } = await import("./store");
const { openai } = await import("@workspace/integrations-openai-ai-server");
const { MODEL, usage } = await import("./journey");
const { draft, plan, research } = await import("./ai");
const { profileFromDocument } = await import("./document-profile");

const person = {
  name: "Synthetic Person", role: "Director", company: "Synthetic Company",
  email: "person@example.invalid", linkedinUrl: "", rationale: "Relevant background",
  sourceUrl: "https://company.example/team",
};

function fixture(t: TestContext) {
  const owner = randomUUID();
  t.after(() => pool.query("DELETE FROM orbit_workspaces WHERE user_id=$1", [owner]).then(() => {}));
  const campaign = {
    id: "goal", title: "Meet peers", goal: "Learn about engineering", audience: "Engineers",
    outcome: "A call", channel: "email", mode: "manual", targetCount: 1, status: "active",
    strategy: "", strategyApproved: false, createdAt: now(),
  } satisfies Campaign;
  const state = initialState(owner);
  state.campaigns.push(campaign);
  return { owner, campaign, state };
}

test("chat requests use the configured model for plans, drafts, and document profiles", async t => {
  const { state, campaign } = fixture(t);
  assert.equal(MODEL, model);
  const completions = [
    "Networking plan",
    JSON.stringify({ subject: "Hello", body: "Could we talk?" }),
    JSON.stringify({ name: person.name, headline: "Director", bio: "" }),
  ];
  const calls = t.mock.method(openai.chat.completions, "create", async (params: { model: string }) => {
    assert.equal(params.model, model);
    return { choices: [{ message: { content: completions.shift() } }] };
  });
  assert.equal(await plan(state, campaign), "Networking plan");
  const action = await draft(state, campaign, {
    ...person, id: "contact", campaignId: campaign.id, score: 0, status: "new", excluded: false, createdAt: now(),
  }, "email");
  assert.equal(action.status, "pending");
  assert.equal((await profileFromDocument("Synthetic Person is a director.")).name, person.name);
  assert.equal(calls.mock.callCount(), 3);
});

test("research uses returned sources or retries once without include and accepts annotations", async t => {
  for (const fallback of [false, true]) {
    await t.test(fallback ? "annotation fallback" : "included sources", async t => {
      const { owner, state, campaign } = fixture(t);
      const missingCitation = { ...person, name: "Uncited Person", sourceUrl: "https://company.example/uncited" };
      let attempts = 0;
      t.mock.method(openai.responses, "create", async (params: {
        model: string; include?: string[]; tools: unknown[]; max_tool_calls: number;
      }) => {
        attempts++;
        assert.equal(params.model, model);
        assert.equal(params.max_tool_calls, 3);
        assert.deepEqual(params.tools, [{ type: "web_search" }]);
        if (attempts === 1) {
          assert.deepEqual(params.include, ["web_search_call.action.sources"]);
          if (fallback) throw Object.assign(new Error("Unsupported parameter: include"), { status: 400 });
        } else assert.equal("include" in params, false);
        return {
          output_text: JSON.stringify({ contacts: [person, missingCitation] }),
          usage: { total_tokens: 42 },
          output: fallback
            ? [{ type: "message", content: [{ type: "output_text", annotations: [{ type: "url_citation", url: person.sourceUrl }] }] }]
            : [{ type: "web_search_call", action: { type: "search", sources: [{ url: person.sourceUrl }] } }],
        };
      });
      assert.deepEqual((await research(state, campaign)).map(p => p.name), [person.name]);
      assert.equal(attempts, fallback ? 2 : 1);
      const charged = usage(await readState(owner));
      assert.equal(charged.toolCalls, 3);
      assert.equal(charged.failedOperations, 0);
      assert.equal(charged.actualTokens, 42);
    });
  }
});

test("research does not retry unrelated errors or retry more than once", async t => {
  for (const [message, attempts] of [["Unsupported parameter: input", 1], ["Unsupported parameter: web_search_call.action.sources", 2]] as const) {
    await t.test(message, async t => {
      const { owner, state, campaign } = fixture(t);
      const error = Object.assign(new Error(message), { status: 400 });
      const calls = t.mock.method(openai.responses, "create", async () => { throw error; });
      await assert.rejects(research(state, campaign), error);
      assert.equal(calls.mock.callCount(), attempts);
      assert.equal(usage(await readState(owner)).failedOperations, 1);
    });
  }
});

test("Azure v1 requests send api-key and Replit credentials take precedence", async t => {
  const keys = ["OPENAI_API_KEY", "OPENAI_BASE_URL", "AI_INTEGRATIONS_OPENAI_API_KEY", "AI_INTEGRATIONS_OPENAI_BASE_URL"] as const;
  for (const key of keys) {
    const previous = process.env[key];
    t.after(() => {
      if (previous === undefined) delete process.env[key];
      else process.env[key] = previous;
    });
    delete process.env[key];
  }
  process.env.OPENAI_API_KEY = "standard-fixture-key";
  for (const [name, baseURL, apiKey] of [
    ["azure", "https://resource.openai.azure.com/openai/v1/", "standard-fixture-key"],
    ["cognitive", "https://resource.cognitiveservices.azure.com/openai/v1/", "standard-fixture-key"],
    ["replit", "https://provider.example/v1/", "replit-fixture-key"],
  ] as const) {
    const azure = name !== "replit";
    if (azure) process.env.OPENAI_BASE_URL = baseURL;
    else {
      process.env.AI_INTEGRATIONS_OPENAI_BASE_URL = baseURL;
      process.env.AI_INTEGRATIONS_OPENAI_API_KEY = apiKey;
    }
    const modulePath = `../../../../../lib/integrations-openai-ai-server/src/client.ts?provider=${name}`;
    const imported = await import(modulePath) as { openai: typeof openai };
    await imported.openai.withOptions({
      fetch: async (input, init) => {
        assert.equal(String(input), `${baseURL}responses`);
        const headers = new Headers(init?.headers);
        assert.equal(headers.get("api-key"), azure ? apiKey : null);
        assert.equal(headers.get("authorization"), `Bearer ${apiKey}`);
        return Response.json({});
      },
    }).responses.create({ model, input: "Offline fixture" });
  }
});

test.after(() => pool.end());
