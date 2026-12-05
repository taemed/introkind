import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { createServer } from "vite";

// Render the actual private presentation offline; never bypass auth or seed a user.
const require = createRequire(import.meta.url);
const React = require("react");
const { renderToStaticMarkup } = require("react-dom/server");
const { QueryClient, QueryClientProvider } = await import("@tanstack/react-query");
const { Router } = await import(require.resolve("wouter"));
const server = await createServer({
  configFile: new URL("../vite.config.ts", import.meta.url).pathname,
  server: { middlewareMode: true },
  appType: "custom",
});
try {
  const { DashboardContent } = await server.ssrLoadModule("/src/pages/dashboard.tsx");
  const { NextConversation } = await server.ssrLoadModule("/src/components/next-conversation.tsx");
  const call = {
    id: "offline-call", contactId: "offline-contact", contactName: "Test conversation",
    attendee: "test@example.invalid", start: "2099-12-05T10:00:00Z", end: "2099-12-05T10:30:00Z",
    timezone: "UTC", providerId: "offline-event", eventUrl: "https://example.invalid/event",
    joinUrl: "https://example.invalid/meeting", status: "confirmed",
    briefing: "Saved briefing from this workspace only.", sources: ["https://example.invalid/source"],
  };
  const workspace = {
    profile: { name: "Test owner", headline: "An owner-scoped headline", mode: "manual", timezone: "UTC", liveEnabled: false },
    stats: { campaigns: 1, contacts: 1, pending: 1, sent: 0, replies: 1, meetings: 1 },
    campaigns: [{ id: "offline-goal", title: "A real goal title", goal: "Build a thoughtful relationship", strategyApproved: false, targetCount: 5, status: "draft" }],
    contacts: [{ id: "offline-contact", campaignId: "offline-goal", name: "Test conversation", role: "Saved role", company: "Saved company", rationale: "A saved reason for meeting", excluded: false }],
    activity: [], actions: [{ status: "pending" }], replies: [{ id: "offline-reply" }],
  };
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const render = element => renderToStaticMarkup(React.createElement(Router, { ssrPath: "/dashboard" }, React.createElement(QueryClientProvider, { client: queryClient }, element)));
  const journey = {
    enabled: true, isLoading: false, error: null, refetch: () => {},
    data: { calls: [call], notifications: [], blockers: ["Approval required"], usage: { actualTokens: 0, reservedTokens: 0, tokenLimit: 80000, toolCalls: 0, toolLimit: 100, failedOperations: 0, day: "2099-12-05", note: "Offline test" } },
  };
  const view = render(React.createElement(DashboardContent, { data: workspace, journey }));
  assert.ok(view.indexOf("Next meaningful conversation") < view.indexOf("People and possibilities"), "The next call must precede goals and counters");
  for (const text of ["Test conversation", "Saved role", "Saved company", "A saved reason for meeting", "Saved briefing from this workspace only.", "A real goal title", "Live sending off", "Manual", 'href="/settings"', 'href="/inbox"', 'href="/campaigns/offline-goal"', "Behind the scenes"]) assert.ok(view.includes(text), text);
  assert.ok(view.includes("https://example.invalid/meeting"), "Use the provider join URL");
  assert.ok(!view.includes("Maya") && !view.includes("Nia") && !view.includes("Northline"), "No prototype people");
  const pending = render(React.createElement(NextConversation, { call: { ...call, status: "conference_pending" } }));
  assert.ok(!pending.includes('data-testid="link-join-'), "Pending conferences must not expose a join action");
  assert.ok(pending.includes("not yet a callable confirmation"), "Pending status stays explicit");
  const noBriefing = render(React.createElement(NextConversation, { call: { ...call, briefing: "", sources: [], joinUrl: "" } }));
  assert.ok(noBriefing.includes("No source links available") && noBriefing.includes("There isn&#x27;t a briefing yet"), "Missing preparation stays honest");
  assert.ok(!noBriefing.includes("Join conversation"), "Never invent a call link");
  const empty = render(React.createElement(DashboardContent, { data: { ...workspace, campaigns: [], contacts: [], actions: [], replies: [] }, journey: { ...journey, data: { ...journey.data, calls: [] } } }));
  assert.ok(empty.includes("No upcoming calls yet") && empty.includes("Set your first goal") && empty.includes("Start with one intention"), "Empty workspace has usable next steps");
  const failed = render(React.createElement(DashboardContent, { data: workspace, journey: { ...journey, data: undefined, error: new Error("Offline test failure") } }));
  assert.ok(failed.includes("Your conversations didn&#x27;t load") && failed.includes("Try again"), "Journey error has a retry");
  const expired = render(React.createElement(DashboardContent, { data: workspace, journey: { ...journey, data: { ...journey.data, calls: [{ ...call, start: "2000-01-01T10:00:00Z", end: "2000-01-01T10:30:00Z" }] } } }));
  assert.ok(expired.includes("No upcoming calls yet"), "Past calls are not featured");
  queryClient.clear();
  console.log("Concierge rendering checks passed: real props, hierarchy, private navigation, missing data, pending links, past calls, empty and error states.");
} finally {
  await server.close();
}
