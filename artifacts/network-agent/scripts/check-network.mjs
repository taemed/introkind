import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { createServer } from "vite";

// Render synthetic data offline. No saved user, auth bypass route or LinkedIn call.
const require = createRequire(import.meta.url);
const React = require("react");
const { renderToStaticMarkup } = require("react-dom/server");
const { QueryClient, QueryClientProvider } = await import("@tanstack/react-query");
const { ClerkProvider } = await import("@clerk/react");
const { Router } = await import(require.resolve("wouter"));
const vite = await createServer({ configFile: new URL("../vite.config.ts", import.meta.url).pathname, server: { middlewareMode: true }, appType: "custom" });
const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
// Public-format synthetic key for an offline provider context, not a real credential.
const offlineKey = `pk_test_${Buffer.from("offline.clerk.accounts.dev$").toString("base64")}`;
try {
  const { default: NetworkPage } = await vite.ssrLoadModule("/src/pages/network.tsx");
  const { RelationshipSummary, NetworkRelationship } = await vite.ssrLoadModule("/src/components/network-relationship.tsx");
  const render = element => renderToStaticMarkup(React.createElement(ClerkProvider, { publishableKey: offlineKey },
    React.createElement(QueryClientProvider, { client }, React.createElement(Router, { ssrPath: "/network" }, element))));
  client.setQueryData(["/api/orbit/workspace"], { profile: { id: "synthetic-owner" }, isDemo: false });
  const empty = { paired: false, accountVerified: false, accountUrl: "", people: [], storedCount: 0, maxRecords: 500, notice: "Partial observations, not a complete graph." };
  client.setQueryData(["/api/orbit/network"], empty);
  const initial = render(React.createElement(NetworkPage));
  assert.match(initial, /Pair the companion first/);
  assert.match(initial, /A network built from what you can see/);
  assert.match(initial, /0\.5\.3/);
  assert.match(initial, /never need Start/);
  assert.match(initial, /500 records across accounts/);
  const person = {
    id: "synthetic-person", name: "Synthetic Person", headline: "Climate engineer",
    linkedinUrl: "https://www.linkedin.com/in/synthetic-person/", accountUrl: "https://www.linkedin.com/in/synthetic-owner/",
    degree: "second", sourceUrl: "https://www.linkedin.com/in/synthetic-person/", observedAt: "2026-12-05T10:00:00Z",
    stale: false, sourceType: "profile", mutuals: [{ name: "Synthetic Mutual", linkedinUrl: "https://www.linkedin.com/in/synthetic-mutual/" }],
  };
  client.setQueryData(["/api/orbit/network"], { ...empty, paired: true, accountVerified: true, accountUrl: person.accountUrl, people: [person], storedCount: 1 });
  const loaded = render(React.createElement(NetworkPage));
  assert.match(loaded, /Synthetic Person/);
  assert.match(loaded, /2nd-degree connection/);
  assert.match(loaded, /Synthetic Mutual/);
  assert.match(loaded, /LinkedIn reported/);
  assert.match(loaded, /button-delete-network-person-synthetic-person/);
  const stale = render(React.createElement(RelationshipSummary, { relationship: { ...person, stale: true } }));
  assert.match(stale, /May be out of date/);
  const never = render(React.createElement(RelationshipSummary, { relationship: { degree: "unknown", observedAt: "", sourceUrl: "", stale: false, mutuals: [] } }));
  assert.match(never, /Not checked against your network/);
  assert.doesNotMatch(never, /Checked date unavailable/);
  const unknown = render(React.createElement(RelationshipSummary, { relationship: { ...person, degree: "unknown", mutuals: [] } }));
  assert.match(unknown, /Degree unknown/);
  const demo = render(React.createElement(NetworkRelationship, { relationship: person, contactId: "person", name: person.name, linkedinUrl: person.linkedinUrl, demo: true }));
  assert.doesNotMatch(demo, /Synthetic Mutual/);
  assert.match(demo, /not shown in demo data/);
  const wrongUrl = render(React.createElement(NetworkRelationship, { contactId: "person", name: person.name, linkedinUrl: "https://www.linkedin.com/company/example/", paired: true, accountVerified: true }));
  assert.match(wrongUrl, /Add this person/);
  assert.match(wrongUrl, /disabled=""[^>]*data-testid="button-check-relationship-person"/);
  console.log("Network UI checks passed: empty/setup, observed degrees and named mutuals, stale vs unchecked vs unknown, no demo disclosure and invalid-target safeguards.");
} finally { client.clear(); await vite.close(); }
