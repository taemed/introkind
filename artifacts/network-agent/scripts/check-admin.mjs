import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { createServer } from "vite";

// Synthetic report rendering only: no auth bypass, credentials, live accounts or tracking requests.
const require = createRequire(import.meta.url);
const React = require("react");
const { renderToStaticMarkup } = require("react-dom/server");
const vite = await createServer({
  configFile: new URL("../vite.config.ts", import.meta.url).pathname,
  server: { middlewareMode: true }, appType: "custom",
});
try {
  const { ReportContent } = await vite.ssrLoadModule("/src/pages/admin.tsx");
  const user = {
    id: "synthetic-account", name: "Synthetic Founder", email: "synthetic@example.test",
    createdAt: "2026-12-04T12:00:00Z", lastSignInAt: null, lastAppVisitAt: null,
    onboardingComplete: false, companionPaired: false, googleConnected: false,
    goalsCount: 0, confirmedOutreachCount: 0, activeInPeriod: false, returningInPeriod: false,
  };
  const report = {
    generatedAt: "2026-12-05T12:00:00Z", environment: "development",
    periodDays: 7, periodStart: "2026-11-29T00:00:00Z", timezone: "UTC",
    usersTotal: 2, newUsers: 1, onboardedUsers: 1, companionPairedUsers: 1,
    googleConnectedUsers: 1, usersWithGoals: 1, usersWithOutreach: 1,
    activeUsers: 1, returningUsers: 0, trackingStartedAt: "2026-12-05T10:00:00Z",
    days: [{ date: "2026-12-04", signups: 1, activeUsers: 0 }, { date: "2026-12-05", signups: 0, activeUsers: 1 }],
    users: [user, { ...user, id: "synthetic-owner", name: "Synthetic Owner", email: "owner@example.test", onboardingComplete: true, activeInPeriod: true }],
    definitions: ["Synthetic backend metric definition."],
  };
  const render = report => renderToStaticMarkup(React.createElement(ReportContent, {
    report, period: 7, onPeriodChange() {}, onRefresh() {}, refreshing: false,
  }));
  const html = render(report);
  for (const text of ["All accounts", "Synthetic Founder", "synthetic@example.test", "Not recorded",
    "Not tracked", "50% of accounts", "Companion paired", "Confirmed outreach",
    "Connections are optional", "Synthetic backend metric definition."]) assert.ok(html.includes(text), text);
  for (const days of [7, 30, 90]) assert.match(html, new RegExp(`data-testid="button-period-${days}"`));
  assert.match(html, /data-testid="button-admin-next"/);
  assert.doesNotMatch(html, />Never</);
  const empty = render({
    ...report, users: [], usersTotal: 0, newUsers: 0, activeUsers: 0, returningUsers: 0,
    days: report.days.map(day => ({ ...day, signups: 0, activeUsers: 0 })),
    onboardedUsers: 0, companionPairedUsers: 0,
    googleConnectedUsers: 0, usersWithGoals: 0, usersWithOutreach: 0, trackingStartedAt: null,
  });
  assert.match(empty, /No accounts in this environment yet/);
  assert.match(empty, /No accounts yet/);
  assert.doesNotMatch(empty, /NaN|Infinity/);
  const paged = render({ ...report, usersTotal: 12, users: Array.from({ length: 12 }, (_, i) => ({
    ...user, id: `synthetic-${i}`, name: `Synthetic Account ${i}`,
  })) });
  assert.match(paged, /Page 1 of 2/);
  assert.doesNotMatch(paged, /Synthetic Account 11/);
  console.log("Admin UI checks passed: real report fields, rates, unknown historical activity, UTC periods, retained definitions, empty data and account pagination.");
} finally {
  await vite.close();
}
