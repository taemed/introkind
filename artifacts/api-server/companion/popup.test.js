import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { runInNewContext } from "node:vm";

const popup = (await readFile(new URL("./popup.js", import.meta.url), "utf8")).replace(/^import .*;$/gm, "");
async function setup(mode = "success") {
  const nodes = {};
  const node = id => nodes[id] ??= { style: {}, value: "", textContent: "", disabled: false, addEventListener(name, handler) { this[name] = handler; } };
  node("origin"); node("code");
  const storage = ["pair-failed", "pair-success", "permission-denied", "missing-token", "pair-non-json"].includes(mode) ? { running: false, status: "Not paired." }
    : { origin: "https://paired.example.test", token: "synthetic-device-token", running: false, status: "Previously paused." };
  const history = [], requests = [], permissionRequests = [];
  let userGesture = true;
  let reads = 0;
  const context = {
    URL, AbortSignal, document: { getElementById: node },
    readOwnLinkedInProfile() {}, readLinkedInNetwork() {},
    chrome: {
      storage: { local: {
        async get() { return { ...storage }; },
        async set(values) { userGesture = false; Object.assign(storage, values); if (values.status) history.push(values.status); },
        async remove(keys) { for (const key of keys) delete storage[key]; },
      }, onChanged: { addListener() {} } },
      permissions: { async contains() { return false; }, async request(details) {
        if(!userGesture)throw new Error("Permission must be requested from a user gesture.");
        permissionRequests.push(details);
        return mode !== "permission-denied";
      } },
      tabs: { async query() { return [{ id: 1, url: mode === "wrong-tab" ? "https://example.test/" : "https://www.linkedin.com/in/synthetic-owner/" }]; } },
      scripting: { async executeScript() {
        reads++;
        if (mode === "reader-error") return [{ result: { error: "Keep your own profile open and open the Me menu so View profile is visible." } }];
        if (mode === "unrecognized") throw new Error("This cannot be verified as your own profile.");
        return [{ result: { sourceUrl: "https://www.linkedin.com/in/synthetic-owner/", suggestion: { name: "Synthetic Owner", headline: "Synthetic headline", bio: "" } } }];
      } },
      runtime: { async sendMessage() {} },
    },
    async fetch(url, options) {
      requests.push({ url, body: JSON.parse(options.body) });
      const failure = mode === "pair-failed" || mode === "no-consent";
      return {
        ok: !failure, status: failure ? 409 : 200,
        async json() {
          if (mode === "non-json" || mode === "pair-non-json") throw new Error("Unexpected HTML");
          if (mode === "pair-failed") return { error: "Pairing code expired." };
          if (url.endsWith("/pair")) return mode === "missing-token" ? {} : { token: "synthetic-paired-device" };
          if (mode === "no-consent") return { error: "Request a LinkedIn profile import from your own Introkind onboarding first." };
          if (mode === "invalid-consent") return {};
          return { requestId: "synthetic-request", status: url.endsWith("/request") ? "pending" : mode === "unconfirmed" ? "expired" : "ready", expiresAt: new Date(Date.now() + 600000).toISOString() };
        },
      };
    },
  };
  runInNewContext(popup, context);
  await context.show();
  return { nodes, storage, history, requests, permissionRequests, reads: () => reads, show: context.show };
}
test("pairing errors persist through popup refresh instead of being silently overwritten", async () => {
  const view = await setup("pair-failed");
  view.nodes.origin.value = "https://paired.example.test";
  view.nodes.code.value = "A1B2C3D4";
  await view.nodes.pair.submit({ preventDefault() {} });
  await view.show();
  assert.match(view.nodes.status.textContent, /Pairing failed: Pairing code expired/);
  assert.equal(view.nodes.pairButton.disabled, false);
  assert.equal(view.storage.token, undefined);
});
test("pairing requests site permission inside the click gesture and accepts a plain domain plus spaced code", async () => {
  const view = await setup("pair-success");
  view.nodes.origin.value = "paired.example.test/onboarding";
  view.nodes.code.value = " a1b2 c3d4 ";
  await view.nodes.pair.submit({ preventDefault() {} });
  assert.equal(view.permissionRequests.length, 1);
  assert.equal(view.permissionRequests[0].origins[0], "https://paired.example.test/*");
  assert.equal(view.requests[0].body.code, "A1B2C3D4");
  assert.equal(view.storage.origin, "https://paired.example.test");
  assert.equal(view.storage.token, "synthetic-paired-device");
  assert.equal(view.storage.running, false);
  assert.match(view.nodes.status.textContent, /Paired/);
  assert.equal(view.nodes.pair.style.display, "none");
  assert.equal(view.nodes.controls.style.display, "block");
});
test("pairing validates missing/invalid fields visibly before requesting site access", async () => {
  for(const [origin,code,expected] of [
    ["", "A1B2C3D4", /Enter the app address/],
    ["https://paired.example.test", "", /eight-character/],
    ["https://paired.example.test", "NOTHEX12", /eight-character/],
    ["http://paired.example.test", "A1B2C3D4", /HTTPS origin/],
    ["https://name:password@paired.example.test", "A1B2C3D4", /no username or password/],
  ]) {
    const view=await setup("pair-success");
    view.nodes.origin.value=origin;view.nodes.code.value=code;
    await view.nodes.pair.submit({preventDefault(){}});
    assert.match(view.nodes.status.textContent,expected);
    assert.equal(view.permissionRequests.length,0);
    assert.equal(view.requests.length,0);
    assert.equal(view.nodes.pairButton.disabled,false);
  }
});
test("a denied permission or malformed pairing response never claims a successful pairing", async () => {
  for(const mode of ["permission-denied","missing-token","pair-non-json"]) {
    const view=await setup(mode);
    view.nodes.origin.value="https://paired.example.test";view.nodes.code.value="A1B2C3D4";
    await view.nodes.pair.submit({preventDefault(){}});
    assert.match(view.nodes.status.textContent,/Pairing failed:/);
    assert.doesNotMatch(view.nodes.status.textContent,/Permission must be requested from a user gesture/);
    assert.equal(view.nodes.pairButton.disabled,false);
    assert.equal(view.storage.token,undefined);
  }
});
test("missing consent shows the exact paired app and next action without reading LinkedIn", async () => {
  const view = await setup("no-consent");
  await view.nodes.importProfile.onclick();
  assert.match(view.nodes.status.textContent, /https:\/\/paired\.example\.test/);
  assert.match(view.nodes.status.textContent, /click Read my LinkedIn profile first/);
  assert.equal(view.reads(), 0);
  assert.equal(view.storage.running, false);
  assert.equal(view.nodes.importProfile.disabled, false);
});
test("wrong responses never grant implicit permission to inspect a profile", async () => {
  for (const mode of ["non-json", "invalid-consent"]) {
    const view = await setup(mode);
    await view.nodes.importProfile.onclick();
    assert.match(view.nodes.status.textContent, /valid API response|active import permission/);
    assert.equal(view.reads(), 0);
  }
});
test("a permitted import reports each stage and only claims success after app confirmation", async () => {
  const view = await setup();
  await view.nodes.importProfile.onclick();
  assert.equal(view.reads(), 1);
  assert.match(view.history[0], /Checking profile-import permission/);
  assert.ok(view.history.some(text => text.includes("Permission received")));
  assert.ok(view.history.some(text => text.includes("Sending your details")));
  assert.match(view.nodes.status.textContent, /Profile imported/);
  assert.equal(view.requests[1].body.requestId, "synthetic-request");
  assert.equal(view.requests[1].body.status, "ready");
  assert.equal(view.storage.running, false, "read-only setup never enables outreach");
  const unconfirmed = await setup("unconfirmed");
  await unconfirmed.nodes.importProfile.onclick();
  assert.match(unconfirmed.nodes.status.textContent, /did not confirm this import/);
  assert.doesNotMatch(unconfirmed.nodes.status.textContent, /Profile imported/);
});
test("wrong tabs and unrecognized profiles keep an actionable failure visible", async () => {
  const wrong = await setup("wrong-tab");
  await wrong.nodes.importProfile.onclick();
  assert.equal(wrong.reads(), 0);
  assert.match(wrong.nodes.status.textContent, /Open your own LinkedIn profile/);
  const unreadable = await setup("unrecognized");
  await unreadable.nodes.importProfile.onclick();
  await unreadable.show();
  assert.match(unreadable.nodes.status.textContent, /cannot be verified as your own profile/);
  assert.equal(unreadable.requests.at(-1).body.status, "failed");
  const structured = await setup("reader-error");
  await structured.nodes.importProfile.onclick();
  assert.match(structured.nodes.status.textContent,/open the Me menu so View profile is visible/);
  assert.equal(structured.requests.at(-1).body.detail,"Keep your own profile open and open the Me menu so View profile is visible.");
  assert.doesNotMatch(structured.nodes.status.textContent,/no readable profile result/);
});
test("the live status region appears before the popup's forms and controls", async () => {
  const html = await readFile(new URL("./popup.html", import.meta.url), "utf8");
  assert.equal((html.match(/id="status"/g) || []).length, 1);
  assert.ok(html.indexOf('id="status"') < html.indexOf('id="pair"'));
  assert.ok(html.indexOf('id="status"') < html.indexOf('id="controls"'));
  assert.match(html, /id="status" role="status" aria-live="polite"/);
  assert.match(html, /id="pair" novalidate/);
});
