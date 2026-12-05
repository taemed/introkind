import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { instagramTask } from "./instagram.js";

// Synthetic, deliberately narrow semantic DOM. These tests prove fail-closed
// behavior, not compatibility with today's authenticated Instagram interface.
function page(options = {}) {
  let clicks = 0, inThread = options.stage !== "prepare";
  const messages = options.duplicate ? ["An exact approved message."] : [];
  const node = (text = "") => ({ textContent: text, innerText: text, getClientRects: () => [{}], querySelectorAll: () => [], getAttribute: () => null });
  class Textarea {
    _value = options.body ?? (inThread ? "An exact approved message." : "");
    get value() { return this._value; }
    set value(value) { this._value = value; }
    getClientRects() { return [{}]; }
    focus() {}
    dispatchEvent() {}
    closest() { return root; }
  }
  const editor = new Textarea();
  const location = { hostname: "www.instagram.com", origin: "https://www.instagram.com", pathname: inThread ? "/direct/t/fixture/" : "/synthetic_person/" };
  const profileName = node(options.profileName ?? "Synthetic Person");
  const threadName = node(options.threadName ?? "Synthetic Person");
  const link = { ...node("Synthetic Person"), getAttribute: () => `/${options.handle ?? "synthetic_person"}/` };
  const threadHeader = { ...node(), querySelectorAll: selector => selector === "a[href]" ? [link, ...(options.group ? [{ ...link, getAttribute: () => "/another/" }] : [])] : [threadName] };
  const send = { ...node("Send"), click: () => {
    clicks++;
    if (options.afterClickGate) options.gate = true;
    if (!options.unconfirmed) { editor.value = ""; messages.push("An exact approved message."); }
  } };
  const messageButton = { ...node("Message"), click: () => { inThread = true; location.pathname = "/direct/t/fixture/"; } };
  const profileHeader = { ...node(), querySelectorAll: selector => selector === "h1,h2,span" ? [profileName] : [messageButton] };
  const root = { querySelectorAll: selector => {
    if (selector === "header") return options.unknown ? [] : [threadHeader];
    if (selector === 'button,[role="button"]') return [send];
    if (selector.includes('[role="row"]')) return messages.map(m => node(m));
    return [];
  } };
  const document = { documentElement: { lang: options.lang ?? "en" }, body: { get innerText() { return options.gate ? "Try again later" : ""; } },
    querySelector: () => options.login ? {} : null,
    querySelectorAll: selector => selector === "header" ? [profileHeader] : inThread && !options.noEditor ? [editor] : [] };
  const context = { document, location, URL, Date, HTMLTextAreaElement: Textarea, InputEvent: class {},
    getComputedStyle: () => ({ visibility: "visible" }), setTimeout: fn => fn() };
  const task = { instagramUrl: "https://www.instagram.com/synthetic_person/", instagramHandle: "synthetic_person",
    contactName: "Synthetic Person", kind: "instagram_message", body: "An exact approved message.", authorizedUntil: Date.now() + 5000 };
  return { task, editor, location, clicks: () => clicks, run: (stage = options.stage ?? "send") =>
    runInNewContext(`(${instagramTask.toString()})`, context)(task, stage) };
}
test("Instagram prepares an exact draft without sending and confirms a distinctly outgoing message", async () => {
  const prepare = page({ stage: "prepare" });
  assert.equal((await prepare.run()).status, "prepared");
  assert.equal(prepare.editor.value, prepare.task.body); assert.equal(prepare.clicks(), 0);
  const send = page(); assert.equal((await send.run()).status, "sent"); assert.equal(send.clicks(), 1);
});
test("recipient mismatches, group headers, altered text, old authorization and unknown markup never click Send", async () => {
  for (const options of [{ handle: "another" }, { threadName: "Another Person" }, { group: true }, { unknown: true },
    { noEditor: true }, { body: "Changed draft" }, { duplicate: true }, { login: true }, { gate: true }, { lang: "fr" }]) {
    const p = page(options); assert.equal((await p.run()).status, "failed", JSON.stringify(options)); assert.equal(p.clicks(), 0);
  }
  const p = page(); p.task.authorizedUntil = Date.now() - 100;
  assert.equal((await p.run()).status, "failed"); assert.equal(p.clicks(), 0);
});
test("profile-name mismatch and pre-existing drafts are preserved, not overwritten", async () => {
  for (const options of [{ profileName: "Different Person" }, { body: "My existing personal draft" }]) {
    const p = page({ stage: "prepare", ...options });
    assert.equal((await p.run()).status, "failed"); assert.equal(p.clicks(), 0);
    if (options.body) assert.equal(p.editor.value, options.body);
  }
});
test("post-click interruption, restrictions and missing outgoing confirmation are uncertain, never retried", async () => {
  for (const options of [{ unconfirmed: true }, { afterClickGate: true }]) {
    const p = page(options);
    assert.equal((await p.run()).status, "uncertain"); assert.equal(p.clicks(), 1);
  }
});

async function background(options = {}) {
  const state = { token: "offline-fixture-capability", origin: "https://app.example", running: true,
    ...(options.interrupted ? { current: { id: "a", leaseId: "lease" } } : {}) };
  const requests = [], stages = [], tabs = [];
  const action = { id: "a", leaseId: "lease", channel: "instagram", kind: "instagram_message",
    instagramUrl: "https://www.instagram.com/synthetic_person/", instagramHandle: "synthetic_person",
    contactName: "Synthetic Person", body: "An exact approved message." };
  let permissionChecks = 0;
  const chrome = {
    storage: { local: { get: async () => ({ ...state }), set: async values => Object.assign(state, values),
      remove: async keys => { for (const key of typeof keys === "string" ? [keys] : keys) delete state[key]; } } },
    permissions: { contains: async () => options.noPermission ? false : options.revokePermission ? ++permissionChecks === 1 : true },
    tabs: { create: async ({ url }) => { tabs.push(url); return { id: 1 }; }, get: async () => ({ status: "complete" }), remove: async () => {} },
    scripting: { executeScript: async ({ args }) => { stages.push(args[1]); return [{ result: { status: args[1] === "prepare" ? "prepared" : "sent", detail: "offline" } }]; } },
    alarms: { create: () => {}, onAlarm: { addListener: () => {} } }, runtime: { onMessage: { addListener: () => {} } },
  };
  const fetch = async (url, init) => {
    const body = JSON.parse(init.body); requests.push({ url, body });
    if (url.endsWith("/poll")) return { ok: true, json: async () => options.noPermission ? { action: null } : { action } };
    if (url.includes("/authorize/") && options.denied) return { ok: false, status: 409, json: async () => ({ error: "Paused or revoked" }) };
    if (url.includes("/authorize/") && options.localPause) state.running = false;
    return { ok: true, json: async () => ({ authorized: true }) };
  };
  const source = readFileSync(new URL("./background.js", import.meta.url), "utf8").replace(/^import .*;\n/gm, "");
  const tick = runInNewContext(`${source}\n;tick;`, { chrome, fetch, AbortSignal, Date, setTimeout, linkedinTask() {}, instagramTask() {} });
  await tick(); return { state, requests, stages, tabs };
}
test("background routes Instagram only after optional permission and single-action authorization", async () => {
  const p = await background();
  assert.deepEqual(p.stages, ["prepare", "send"]);
  assert.ok(p.tabs[0].startsWith("https://www.instagram.com/"));
  assert.ok(p.requests.some(r => r.url.includes("/authorize/")));
  const blocked = await background({ noPermission: true });
  assert.deepEqual(blocked.requests[0].body.channels, ["linkedin"]); assert.equal(blocked.tabs.length, 0);
});
test("interrupted work is reported uncertain before polling; pause and revoked site access block dispatch", async () => {
  const interrupted = await background({ interrupted: true });
  assert.equal(interrupted.requests[0].body.status, "uncertain");
  assert.ok(!interrupted.requests.some(r => r.url.endsWith("/poll"))); assert.equal(interrupted.stages.length, 0);
  for (const options of [{ denied: true }, { revokePermission: true }, { localPause: true }]) {
    const p = await background(options); assert.deepEqual(p.stages, ["prepare"]); assert.equal(p.state.running, false);
    assert.ok(!p.stages.includes("send"));
  }
});
