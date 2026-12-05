import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createServer, type Server } from "node:http";
import express from "express";
import { pool } from "@workspace/db";
import { GetAdminOverviewResponse } from "@workspace/api-zod";
import { createAdminRouter } from "../routes/admin";
import { orbitErrors } from "../routes/orbit";
import { loadAllAccounts, type AccountDirectory } from "./admin-accounts";
import { buildAdminReport, isOwnerAccount, type AccountRecord, type WorkspaceMetrics } from "./admin-report";
import { workspaceMetrics } from "./admin-workspaces";
import { recordForegroundVisit, type ProductActivity } from "./orbit/product-activity";
import { initialState } from "./orbit/store";

const at = new Date("2026-12-05T12:00:00Z");
function account(id: string, email = `${id}@example.test`, date = "2026-12-04T12:00:00Z"): AccountRecord {
  return {
    id, firstName: "Synthetic", lastName: id, primaryEmailAddressId: `${id}-email`,
    emailAddresses: [{ id: `${id}-email`, emailAddress: email, verification: { status: "verified" } }],
    createdAt: Date.parse(date), lastSignInAt: null,
  };
}
const owner = account("owner", "owner@example.test", "2026-11-01T12:00:00Z");
const visitor = account("visitor");
const unopened = account("unopened", "unopened@example.test", "2026-12-05T01:00:00Z");
function row(userId: string): WorkspaceMetrics {
  return { user_id: userId, name: null, onboarding_complete: false, companion_paired: false, google_connected: false, goals_count: 0, confirmed_outreach_count: 0, product_activity: null };
}

test("owner access requires a verified primary email and ignores display names and metadata", () => {
  assert.equal(isOwnerAccount(owner, " OWNER@example.test "), true);
  assert.equal(isOwnerAccount(visitor, "owner@example.test"), false);
  assert.equal(isOwnerAccount({ ...owner, banned: true }, "owner@example.test"), false);
  assert.equal(isOwnerAccount({ ...owner, locked: true }, "owner@example.test"), false);
  assert.equal(isOwnerAccount({ ...owner, primaryEmailAddressId: null }, "owner@example.test"), false);
  assert.equal(isOwnerAccount({ ...owner, emailAddresses: [{ ...owner.emailAddresses[0], verification: { status: "unverified" } }] }, "owner@example.test"), false);
  assert.equal(isOwnerAccount({
    ...visitor, emailAddresses: [...visitor.emailAddresses, owner.emailAddresses[0]],
  }, "owner@example.test"), false, "a verified secondary email cannot elevate an unrelated primary identity");
  assert.equal(isOwnerAccount(Object.assign({}, visitor, { publicMetadata: { role: "admin" }, unsafeMetadata: { role: "admin" } }), ""), false);
});

test("reports include unopened accounts but exclude orphan workspaces and do not invent historical visits", () => {
  const report = buildAdminReport([owner, visitor, unopened], [
    { ...row("owner"), onboarding_complete: true, companion_paired: true, google_connected: true, goals_count: 2, confirmed_outreach_count: "3",
      product_activity: { firstVisitAt: "2026-12-01T00:01:00Z", lastVisitAt: at.toISOString(), days: ["2026-12-01", "2026-12-05", "2026-12-05"] } },
    { ...row("visitor"), product_activity: { firstVisitAt: "2026-12-05T00:01:00Z", lastVisitAt: at.toISOString(), days: ["2026-12-05"] } },
    { ...row("deleted-account"), onboarding_complete: true, goals_count: 100 },
  ], 7, "development", at);
  assert.equal(report.usersTotal, 3);
  assert.equal(report.newUsers, 2);
  assert.equal(report.onboardedUsers, 1);
  assert.equal(report.usersWithGoals, 1);
  assert.equal(report.usersWithOutreach, 1);
  assert.equal(report.activeUsers, 2);
  assert.equal(report.returningUsers, 1);
  assert.equal(report.days.length, 7);
  assert.equal(report.days[0].date, "2026-11-29");
  assert.equal(report.days.at(-1)?.activeUsers, 2, "duplicate daily visits count once");
  assert.equal(report.days.at(-1)?.signups, 1);
  assert.equal(report.trackingStartedAt, "2026-12-01T00:01:00Z");
  assert.equal(report.users.find(user => user.id === "unopened")?.lastAppVisitAt, null);
  const empty = buildAdminReport([], [row("orphan")], 30, "production", at);
  assert.equal(empty.usersTotal, 0);
  assert.equal(empty.trackingStartedAt, null);
  assert.equal(empty.days.length, 30);
});

test("foreground visits use server UTC dates, deduplicate and retain only 90 days", () => {
  const state: { productActivity?: ProductActivity } = {};
  recordForegroundVisit(state, new Date("2026-08-01T00:00:00Z"));
  recordForegroundVisit(state, new Date("2026-12-04T23:59:59Z"));
  recordForegroundVisit(state, new Date("2026-12-05T00:00:00Z"));
  recordForegroundVisit(state, at);
  assert.deepEqual(state.productActivity?.days, ["2026-12-04", "2026-12-05"]);
  assert.equal(state.productActivity?.firstVisitAt, "2026-08-01T00:00:00.000Z");
  assert.equal(state.productActivity?.lastVisitAt, at.toISOString());
  recordForegroundVisit(state, new Date("2026-12-04T23:59:59Z"));
  assert.equal(state.productActivity?.lastVisitAt, at.toISOString(), "out-of-order requests cannot move last visit backwards");
  assert.deepEqual(state.productActivity?.days, ["2026-12-04", "2026-12-05"]);
});

test("account pagination loads every page and rejects partial, duplicate or changing populations", async () => {
  const accounts = Array.from({ length: 205 }, (_, i) => account(`user-${i}`));
  const offsets: number[] = [];
  const directory: AccountDirectory = {
    getUser: async () => owner,
    getUserList: async params => { offsets.push(params.offset); return { data: accounts.slice(params.offset, params.offset + params.limit), totalCount: accounts.length }; },
  };
  assert.equal((await loadAllAccounts(directory, at.getTime())).length, 205);
  assert.deepEqual(offsets, [0, 100, 200]);
  await assert.rejects(() => loadAllAccounts(directory, at.getTime(), 200), /size limit/);
  await assert.rejects(() => loadAllAccounts({ ...directory, getUserList: async () => ({ data: [], totalCount: 1 }) }, at.getTime()), /incomplete/);
  await assert.rejects(() => loadAllAccounts({ ...directory, getUserList: async () => ({ data: [owner, owner], totalCount: 2 }) }, at.getTime()), /changed/);
  await assert.rejects(() => loadAllAccounts({ ...directory, getUserList: async params => ({ data: [owner], totalCount: params.offset ? 3 : 2 }) }, at.getTime()), /changed/);
});

test("real admin routes reject unauthorized callers before any cross-user account or workspace reads", async t => {
  let listCalls = 0, metricCalls = 0;
  let configuredEmails = "owner@example.test";
  const app = express();
  const directory: AccountDirectory = {
    getUser: async id => id === "owner" ? owner : visitor,
    getUserList: async () => { listCalls++; return { data: [owner, visitor, unopened], totalCount: 3 }; },
  };
  app.use("/admin", createAdminRouter({
    userId: req => String(req.headers["x-fixture-user"] || "") || null,
    directory, emails: () => configuredEmails,
    metrics: async ids => { metricCalls++; assert.deepEqual(ids, ["owner", "visitor", "unopened"]); return [row("owner")]; },
    environment: () => "development",
  }));
  app.use(orbitErrors);
  const server: Server = createServer(app);
  await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  assert.ok(address && typeof address !== "string");
  const url = `http://127.0.0.1:${address.port}/admin`;
  try {
    await t.test("signed-out requests return 401 and are not cacheable", async () => {
      const response = await fetch(`${url}/overview`);
      assert.equal(response.status, 401);
      assert.match(response.headers.get("cache-control") || "", /no-store/);
      assert.match(response.headers.get("vary") || "", /Cookie/);
    });
    await t.test("ordinary users cannot self-elevate with request parameters", async () => {
      const headers = { "x-fixture-user": "visitor", "x-admin": "true" };
      const access = await fetch(`${url}/access`, { headers });
      assert.deepEqual(await access.json(), { isAdmin: false });
      const report = await fetch(`${url}/overview?userId=owner&isAdmin=true&email=owner@example.test`, { headers });
      assert.equal(report.status, 403);
      assert.equal(listCalls, 0);
      assert.equal(metricCalls, 0);
    });
    await t.test("an authenticated ID must match the looked-up account", async () => {
      const response = await fetch(`${url}/overview`, { headers: { "x-fixture-user": "different" } });
      assert.equal(response.status, 403);
      assert.equal(listCalls, 0);
    });
    await t.test("the verified owner gets the complete sanitized report", async () => {
      const headers = { "x-fixture-user": "owner" };
      const response = await fetch(`${url}/overview?days=7`, { headers });
      assert.equal(response.status, 200);
      const report = GetAdminOverviewResponse.parse(await response.json());
      assert.equal(report.periodDays, 7);
      assert.equal(report.usersTotal, 3);
      assert.equal(report.environment, "development");
      assert.equal(report.users.find(user => user.id === "unopened")?.goalsCount, 0);
      assert.equal(listCalls, 1);
      assert.equal(metricCalls, 1);
      assert.match(response.headers.get("x-robots-tag") || "", /noindex/);
    });
    await t.test("unsupported periods return 400, not a misleading report", async () => {
      const response = await fetch(`${url}/overview?days=500`, { headers: { "x-fixture-user": "owner" } });
      assert.equal(response.status, 400);
      assert.equal(listCalls, 1);
    });
    await t.test("missing owner configuration denies even a previously authorized account", async () => {
      configuredEmails = "";
      const headers = { "x-fixture-user": "owner" };
      const access = await fetch(`${url}/access`, { headers });
      assert.deepEqual(await access.json(), { isAdmin: false });
      const response = await fetch(`${url}/overview`, { headers });
      assert.equal(response.status, 403);
      assert.equal(listCalls, 1);
      configuredEmails = "owner@example.test";
    });
    await t.test("directory failures fail closed instead of returning zero users", async () => {
      directory.getUserList = async () => { throw new Error("SYNTHETIC_PRIVATE_PROVIDER_ERROR"); };
      const response = await fetch(`${url}/overview`, { headers: { "x-fixture-user": "owner" } });
      assert.equal(response.status, 503);
      assert.doesNotMatch(await response.text(), /SYNTHETIC_PRIVATE_PROVIDER_ERROR/);
    });
    await t.test("verification failures do not grant access", async () => {
      directory.getUser = async () => { throw new Error("provider unavailable"); };
      const response = await fetch(`${url}/access`, { headers: { "x-fixture-user": "owner" } });
      assert.equal(response.status, 503);
    });
  } finally {
    server.closeAllConnections();
    await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  }
});

test("database projection counts only confirmed outreach, never loads credential or message fields", async () => {
  const id = `admin-test-${randomUUID()}`, other = `admin-test-${randomUUID()}`;
  const state = initialState(id);
  const privateMarker = "SYNTHETIC_PRIVATE_MESSAGE_CONTENT";
  const base = { channel: "email", kind: "cold_email", body: privateMarker };
  const payload = {
    ...state, profile: { ...state.profile, onboardingComplete: true },
    device: { hash: "SYNTHETIC_PRIVATE_CAPABILITY" },
    google: { encrypted: "SYNTHETIC_PRIVATE_OAUTH_VALUE" },
    actions: ["sent", "queued", "uncertain", "failed", "pending"].map(status => ({ ...base, status }))
      .concat([{ ...base, status: "sent", channel: "calendar", kind: "calendar_event" }]),
  };
  try {
    await pool.query("INSERT INTO orbit_workspaces(user_id,payload) VALUES($1,$2),($3,$4)", [id, JSON.stringify(payload), other, JSON.stringify(initialState(other))]);
    const rows = await workspaceMetrics([id]);
    assert.equal(rows.length, 1);
    assert.equal(rows[0].user_id, id);
    assert.equal(Number(rows[0].confirmed_outreach_count), 1);
    assert.equal(rows[0].onboarding_complete, true);
    assert.equal(rows[0].companion_paired, true);
    assert.equal(rows[0].google_connected, true);
    assert.doesNotMatch(JSON.stringify(rows), /SYNTHETIC_PRIVATE/);
  } finally {
    await pool.query("DELETE FROM orbit_workspaces WHERE user_id=ANY($1::text[])", [[id, other]]);
  }
});

test.after(async () => { await pool.end(); });
