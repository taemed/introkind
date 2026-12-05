import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { createServer } from "vite";

// No auth bypass, real provider request, browser account or saved user data.
const require = createRequire(import.meta.url);
const React = require("react");
const { renderToStaticMarkup } = require("react-dom/server");
const { QueryClient, QueryClientProvider } = await import("@tanstack/react-query");
const { Router } = await import(require.resolve("wouter"));
const vite = await createServer({ configFile: new URL("../vite.config.ts", import.meta.url).pathname, server: { middlewareMode: true }, appType: "custom" });
const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
const render = element => renderToStaticMarkup(React.createElement(Router, { ssrPath: "/approvals" },
  React.createElement(QueryClientProvider, { client }, element)));
try {
  const { CampaignForm } = await vite.ssrLoadModule("/src/components/campaign-form.tsx");
  const { DelegationSettings } = await vite.ssrLoadModule("/src/components/delegation-settings.tsx");
  const { ActionCard } = await vite.ssrLoadModule("/src/pages/approvals.tsx");
  const { DEFAULT_DELEGATION } = await vite.ssrLoadModule("/src/lib/orbit.ts");
  const form = render(React.createElement(CampaignForm, { initial: { title: "Offline goal", goal: "Meet thoughtful creators",
    audience: "Design founders", outcome: "A conversation", channel: "instagram", mode: "manual", targetCount: 1 }, onSubmit() {} }));
  for (const expected of ["Instagram", "LinkedIn", "Email", "not a Meta-approved API", "Replies must be recorded manually"]) assert.ok(form.includes(expected), expected);
  const settings = render(React.createElement(DelegationSettings, { value: DEFAULT_DELEGATION, onChange() {}, timezone: "UTC" }));
  assert.match(settings, /switch-delegation-instagram/);
  assert.match(settings, /separate exact first-send approval/);
  assert.ok(settings.includes('aria-checked="false"'), "Instagram permission starts off");
  const action = { id: "offline-ig-action", campaignId: "g", contactId: "p", campaignTitle: "Offline goal", contactName: "Synthetic Person",
    kind: "instagram_message", channel: "instagram", subject: "", body: "An approved example only.", status: "pending",
    error: "", createdAt: "2099-01-01T00:00:00Z", scheduledAt: "2099-01-01T00:00:00Z", metadata: "{}",
    recipientUrl: "https://www.instagram.com/synthetic_person/" };
  const approval = render(React.createElement(ActionCard, { a: action, instagramConfirmed: false }));
  for (const expected of [action.recipientUrl, action.body, "checkbox-instagram-first-", "controlled first send", 'maxLength="1000"']) assert.ok(approval.includes(expected), expected);
  assert.match(approval, /<button[^>]*disabled=""[^>]*data-testid="button-approve-offline-ig-action"/);
  const confirmed = render(React.createElement(ActionCard, { a: action, instagramConfirmed: true }));
  assert.ok(!confirmed.includes("checkbox-instagram-first-"), "Confirmed first send does not masquerade as unapproved");
  const uncertain = render(React.createElement(ActionCard, { a: { ...action, status: "uncertain" }, instagramConfirmed: false }));
  assert.match(uncertain, /never automatically retried/);
  console.log("Instagram UI checks passed: channel forms, disabled-by-default permission, exact recipient, separate first-send checkbox, disabled approval and uncertain-send warning.");
} finally { client.clear(); await vite.close(); }
