import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { createServer } from "vite";

// Deterministic render/merge checks only: no authentication bypass or provider requests.
const require = createRequire(import.meta.url);
const React = require("react");
const { renderToStaticMarkup } = require("react-dom/server");
const { QueryClient, QueryClientProvider } = await import("@tanstack/react-query");
const vite = await createServer({ configFile: new URL("../vite.config.ts", import.meta.url).pathname, server: { middlewareMode: true }, appType: "custom" });
const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
try {
  const { LinkedInProfileImport } = await vite.ssrLoadModule("/src/components/linkedin-profile-import.tsx");
  const { mergeDocumentProfile } = await vite.ssrLoadModule("/src/lib/document-profile.ts");
  const ownerId = "synthetic-owner";
  const render = view => {
    client.setQueryData(["/api/orbit/linkedin/profile-import", ownerId], view);
    return renderToStaticMarkup(React.createElement(QueryClientProvider, { client },
      React.createElement(LinkedInProfileImport, { ownerId, appliedRequestId: "", onPrefill: async () => {} })));
  };
  const empty = { paired: false, requestId: "", status: "none", expiresAt: "", detail: "", sourceUrl: "" };
  const unpaired = render(empty);
  assert.match(unpaired, /Connect LinkedIn companion/);
  assert.match(unpaired, /Download companion 0\.5\.3/);
  assert.match(unpaired, /paired app address must match this page/);
  assert.match(unpaired, /without the companion/);
  assert.match(unpaired, /password and cookies stay in your browser/);
  const paired = render({ ...empty, paired: true });
  assert.match(paired, /Read my LinkedIn profile/);
  assert.match(paired, /link stays visible for account verification/);
  assert.match(paired, /LinkedIn profile not verified until imported/);
  const pending = render({ ...empty, paired: true, requestId: "synthetic-request", status: "pending", detail: "Waiting for your own profile." });
  assert.match(pending, /Cancel import/);
  assert.match(pending, /Waiting for your own profile/);
  assert.match(pending, /Waiting for the Chrome extension/);
  assert.match(pending, /It will not read LinkedIn until you do that/);
  assert.match(pending, /disabled=""[^>]*data-testid="button-request-linkedin-import"/);
  const failure = render({ ...empty, paired: true, status: "failed", detail: "Own profile could not be verified." });
  assert.match(failure, /Own profile could not be verified/);
  assert.match(failure, /enter your details manually/);

  const suggestion = { name: "Imported Name", headline: "Imported headline", bio: "Imported biography" };
  const first = mergeDocumentProfile({ name: "Handwritten Name", headline: "", bio: "Handwritten biography" }, suggestion);
  assert.equal(first.profile.name, "Handwritten Name");
  assert.equal(first.profile.headline, "Imported headline");
  assert.equal(first.profile.bio, "Handwritten biography");
  const manual = { ...first.profile, headline: "A new handwritten headline" };
  const next = mergeDocumentProfile(manual, { name: "", headline: "Different import", bio: "" }, first.autofilled);
  assert.equal(next.profile.headline, manual.headline, "a later import preserves edits made to imported fields");
  const untouched = mergeDocumentProfile({ name: "", headline: "", bio: "" }, suggestion);
  const refreshed = mergeDocumentProfile(untouched.profile, { ...suggestion, headline: "Updated headline" }, untouched.autofilled);
  assert.equal(refreshed.profile.headline, "Updated headline", "untouched autofill may be refreshed");
  console.log("LinkedIn onboarding checks passed: pairing, read consent, pending/cancel, failure fallback and preservation of handwritten edits.");
} finally { client.clear(); await vite.close(); }
