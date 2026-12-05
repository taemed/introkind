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
    querySelectorAll: selector => selector === 'a[aria-label="Your profile"][href]' ? [{...node(),getAttribute:()=>`/${options.account || "synthetic_owner"}/`}] : selector === "header" ? [profileHeader] : inThread && !options.noEditor ? [editor] : [] };
  const context = { document, location, URL, Date, HTMLTextAreaElement: Textarea, InputEvent: class {},
    getComputedStyle: () => ({ visibility: "visible" }), setTimeout: fn => fn() };
  const task = { instagramUrl: "https://www.instagram.com/synthetic_person/", instagramHandle: "synthetic_person",
    contactName: "Synthetic Person", senderAccount:"synthetic_owner", kind: "instagram_message", body: "An exact approved message.", authorizedUntil: Date.now() + 5000 };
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
     { noEditor: true }, { account:"another_owner" }, { body: "Changed draft" }, { duplicate: true }, { login: true }, { gate: true }, { lang: "fr" }]) {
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
    scripting: { executeScript: async ({ args }) => {
      stages.push(args[1]);
      if(options.scanPause)state.running=false;
      if(options.scanInterrupt)throw new Error("Interrupted scan fixture");
      return [{ result: args[1]==="scan" ? {status:options.scanFail?"failed":"checked",messages:[],proof:args[0].proof,detail:options.scanFail?"Unknown markup":"Checked offline fixture"} : { status: args[1] === "prepare" ? "prepared" : "sent", senderAccount:"synthetic_owner", detail: "offline" } }];
    } },
    alarms: { create: () => {}, onAlarm: { addListener: () => {} } }, runtime: { onMessage: { addListener: () => {} } },
  };
  const fetch = async (url, init) => {
    const body = JSON.parse(init.body); requests.push({ url, body });
    if (url.endsWith("/poll")) return { ok: true, json: async () => options.noPermission ? { action: null } : options.scan ? {scan:{...action,leaseId:"scan-lease",proof:{thread:"fixture"}}} : { action } };
    if (url.includes("/authorize/") && options.denied) return { ok: false, status: 409, json: async () => ({ error: "Paused or revoked" }) };
    if (url.endsWith("/instagram/authorize-scan") && options.scanDenied) return {ok:false,status:409,json:async()=>({error:"Scanning permission revoked"})};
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
test("Instagram scans use their own ingestion path, pause safely and preserve interrupted scan state", async()=>{
  const checked=await background({scan:true});
  assert.deepEqual(checked.stages,["scan"]);
  assert.equal(checked.tabs[0],"https://www.instagram.com/direct/t/fixture/");
  assert.ok(checked.requests.some(r=>r.url.endsWith("/instagram/replies")));
  assert.ok(!checked.requests.some(r=>r.url.endsWith("/reply")||r.url.includes("/authorize/")));
  assert.equal(checked.state.scanCurrent,undefined);
  assert.ok(checked.requests.some(r=>r.url.endsWith("/instagram/authorize-scan")));
  for(const options of [{scanPause:true},{scanInterrupt:true},{revokePermission:true},{scanDenied:true}]){
    const p=await background({scan:true,...options});
    assert.equal(p.state.running,false);
    assert.ok(!p.requests.some(r=>r.url.endsWith("/instagram/replies")));
  }
  const failed=await background({scan:true,scanFail:true});
  assert.equal(failed.state.running,false);
});

function scanPage(options={}) {
  const node=(body="",attrs={},children={})=>({
    textContent:body,innerText:body,getClientRects:()=>[{}],
    getAttribute:key=>attrs[key]??null,querySelector:()=>options.quoted?{}:null,
    querySelectorAll:selector=>children[selector]||[],
  });
  const proof={account:"synthetic_owner",recipient:"synthetic_person",thread:"fixture",messageId:"anchor",timestamp:"2026-01-01T10:00:00.000Z"};
  const row=(messageId,sender,timestamp,body)=>node(body,{"data-message-id":messageId,"data-sender":sender},{
    "time[datetime]":[node("",{datetime:timestamp})],"[data-message-text]":options.unknown?[]:[node(body)],
  });
  const rows=[
    row("old","synthetic_person","2025-12-31T10:00:00Z","Not a new reply"),
    row("anchor","self",proof.timestamp,"Approved outreach"),
    row("later","synthetic_person","2026-01-01T11:01:00Z","Later reply"),
    row("earlier","synthetic_person","2026-01-01T11:00:00Z","Earlier reply"),
    row("outgoing","self","2026-01-01T11:02:00Z","My own text"),
  ];
  if(options.unknownSender)rows.push(row("unknown","stranger","2026-01-01T11:03:00Z","Group"));
  const log=node("",{"aria-busy":options.loading?"true":"false"},{"[role=\"row\"]":rows,"[data-message-id]":rows});
  const link=node("Synthetic Person",{href:`/${options.recipient||"synthetic_person"}/`});
  const header=node("",{},{"a[href]":[link],"h1,h2,span,a":[link]});
  const root=node("",{},{"header":[header],'[role="log"][aria-label="Messages"]':[log]});
  const editor={...node(),closest:()=>root};
  const own=node("",{href:`/${options.account||"synthetic_owner"}/`});
  const document={documentElement:{lang:"en"},body:{innerText:options.restriction?"Try again later":""},
    querySelector:()=>null,querySelectorAll:selector=>selector==='a[aria-label="Your profile"][href]'?[own]:[editor]};
  const location={hostname:"www.instagram.com",origin:"https://www.instagram.com",pathname:`/direct/t/${options.thread||"fixture"}/`};
  const task={instagramUrl:"https://www.instagram.com/synthetic_person/",instagramHandle:"synthetic_person",contactName:"Synthetic Person",body:"Approved outreach",
    proof:options.shuffled?Object.fromEntries(Object.entries(proof).reverse()):proof};
  return ()=>runInNewContext(`(${instagramTask.toString()})`,{document,location,URL,Date,getComputedStyle:()=>({visibility:"visible"})})(task,"scan");
}
test("offline Instagram transcript separates incoming messages, excludes old/outgoing text and orders replies",async()=>{
  const result=await scanPage()();
  assert.equal(result.status,"checked");
  assert.deepEqual(Array.from(result.messages,m=>m.body),["Earlier reply","Later reply"]);
  assert.ok(result.messages.every(m=>m.direction==="incoming"));
  assert.equal((await scanPage({shuffled:true})()).status,"checked");
});
test("account/thread/recipient switches, quoted history, loading and unknown message markup fail closed",async()=>{
  for(const options of [{account:"different_owner"},{thread:"different"},{recipient:"different"},{unknown:true},{quoted:true},{unknownSender:true},{loading:true},{restriction:true}]){
    const result=await scanPage(options)();
    assert.equal(result.status,"failed",JSON.stringify(options));
    assert.equal(result.messages,undefined);
  }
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
