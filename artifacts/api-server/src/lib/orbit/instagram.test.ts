import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { randomUUID } from "node:crypto";
import { pool } from "@workspace/db";
import { SaveProfileBody, CreateContactBody, CreateCampaignBody, DecideActionBody } from "@workspace/api-zod";
import { initialState, type Action, type State, now, canSend, approveInstagramFirstSend, confirmInstagramFirstSend, revokeInstagramConsent, suppressionKeys, workspace, mutate, readState } from "./store";
import { defaults, fingerprint, verifyEvidence, groundedOutreach, routineReply, journey } from "./journey";
import { instagramIdentity } from "./instagram";
import { claimBrowserAction, authorizeBrowserAction } from "./browser-work";
import { ingestReply } from "./worker";
import { claimInstagramScan, ingestInstagramScan, saveInstagramProof, instagramScanResult } from "./instagram-sync";

function fixture() {
  const s = initialState("offline-instagram");
  s.profile = { ...s.profile, name: "Synthetic Owner", onboardingComplete: true, liveEnabled: true,
    delegation: { ...defaults, approved: true, instagram: true } };
  s.device = { hash: "offline-device", lastSeen: now(), pairedAt: now() };
  s.campaigns = [{ id: "goal", title: "Meet creators", goal: "Learn about accessible design", audience: "Design founders",
    outcome: "A conversation", channel: "instagram", mode: "manual", targetCount: 2, status: "active",
    strategy: "Contact owner-verified people with an honest introduction.", strategyApproved: true, createdAt: now() }];
  s.contacts = [{ id: "person", campaignId: "goal", name: "Synthetic Person", company: "Synthetic Studio", role: "Founder",
    email: "", linkedinUrl: "", ...instagramIdentity("", "@synthetic_person"), rationale: "Relevant design experience",
    sourceUrl: "https://studio.example/team", score: 0, status: "new", excluded: false, createdAt: now() }];
  s.evidence = { person: { attested: true, identityQuote: "", roleQuote: "", fitReason: "", contactQuote: "", fingerprint: fingerprint(s.contacts[0]), verifiedAt: now() } };
  const a: Action = { id: "first-instagram", campaignId: "goal", campaignTitle: "Meet creators", contactId: "person",
    contactName: "Synthetic Person", kind: "instagram_message", channel: "instagram", recipientUrl: s.contacts[0].instagramUrl,
    subject: "", body: "Hello, could we talk about accessible design?", status: "queued", approvedByOwner: true,
    error: "", createdAt: now(), scheduledAt: now(), metadata: "{}" };
  s.actions = [a]; s.firstTestActionId = a.id;
  return { s, a };
}
test("Instagram identities require exact public profile URLs and matching handles", () => {
  assert.deepEqual(instagramIdentity("", "@Some_One"), { instagramUrl: "https://www.instagram.com/some_one/", instagramHandle: "some_one" });
  for (const value of ["http://www.instagram.com/person/", "https://instagram.com/person/", "https://www.instagram.com/direct/", "https://www.instagram.com/p/x", "https://www.instagram.com/person/?x=1", "https://www.instagram.com/person/#x", "https://www.instagram.com/a..b/"]) {
    assert.throws(() => instagramIdentity(value), value);
  }
  assert.throws(() => instagramIdentity("https://www.instagram.com/person/", "another"), /different/);
});
test("contracts add Instagram without requiring new fields on legacy contacts or profiles", () => {
  const { s } = fixture(), old = { ...s.contacts[0] }; delete old.instagramUrl; delete old.instagramHandle;
  assert.ok(CreateContactBody.safeParse(old).success);
  const delegation = { ...defaults, approved: true }; delete (delegation as { instagram?: boolean }).instagram;
  const parsed = SaveProfileBody.parse({ ...s.profile, delegation });
  assert.equal(parsed.delegation?.instagram, false);
  for (const channel of ["email", "linkedin", "instagram"]) assert.ok(CreateCampaignBody.safeParse({ ...s.campaigns[0], channel }).success);
  assert.ok(DecideActionBody.parse({ decision: "approve", approveInstagramFirstSend: true }).approveInstagramFirstSend);
  assert.equal(workspace(s).instagramFirstSendConfirmed, false);
});
test("existing email/LinkedIn evidence fingerprints are stable", () => {
  const c = fixture().s.contacts[0]; delete c.instagramUrl; delete c.instagramHandle;
  assert.equal(fingerprint(c), JSON.stringify([c.name, c.role, c.company, c.email, c.linkedinUrl, c.sourceUrl, c.rationale]));
});
test("owner evidence must quote the exact Instagram profile, not another channel", () => {
  const { s } = fixture(), c = s.contacts[0];
  const evidence = { attested: true, identityQuote: "Synthetic Person is our founder", roleQuote: "Founder at Synthetic Studio",
    fitReason: "Experience in accessible design relevant to the goal", contactQuote: "https://www.instagram.com/another/" };
  assert.throws(() => verifyEvidence(s, c, evidence), /exact published/);
  verifyEvidence(s, c, { ...evidence, contactQuote: `Published contact: ${c.instagramUrl}` });
});
test("LinkedIn/global first-send approval never enables Instagram implicitly", () => {
  const { s, a } = fixture();
  assert.throws(() => canSend(s, a), /Instagram's separate/);
  approveInstagramFirstSend(s, a); assert.doesNotThrow(() => canSend(s, a));
  a.body += " Changed.";
  assert.throws(() => canSend(s, a), /separate exact-recipient/);
  approveInstagramFirstSend(s, a); assert.doesNotThrow(() => canSend(s, a));
});
test("only the selected exact first Instagram action may run before confirmation", () => {
  const { s, a } = fixture(); approveInstagramFirstSend(s, a);
  const b = { ...a, id: "second" }; s.actions.push(b);
  a.status = "sent";
  // Completing the older global gate alone is insufficient for another Instagram send.
  assert.throws(() => canSend(s, b), /Instagram's separate/);
  confirmInstagramFirstSend(s, a);
  assert.equal(s.instagramFirstSendSnapshot, undefined);
  assert.doesNotThrow(() => canSend(s, b));
  a.status = "uncertain"; s.instagramFirstSendConfirmed = false;
  assert.throws(() => approveInstagramFirstSend(s, b), /previous Instagram/);
});
test("changing an unsent Instagram test keeps the global and channel test gates consistent", () => {
  const { s, a } = fixture(); approveInstagramFirstSend(s, a);
  const b = { ...a, id: "replacement-first" }; s.actions.push(b);
  approveInstagramFirstSend(s, b);
  assert.equal(s.firstTestActionId, b.id);
  assert.doesNotThrow(() => canSend(s, b));
  assert.throws(() => canSend(s, a), /first test/);
});
test("Manual requires exact approval; Auto requires channel permission and recipient evidence", () => {
  for (const mode of ["manual", "auto"] as const) {
    const { s, a } = fixture(); s.campaigns[0].mode = mode; approveInstagramFirstSend(s, a);
    a.approvedByOwner = false;
    if (mode === "manual") assert.throws(() => canSend(s, a), /Manual mode/);
    else assert.doesNotThrow(() => canSend(s, a));
    a.approvedByOwner = true;
    s.profile.delegation!.instagram = false;
    assert.throws(() => canSend(s, a), /boundaries/);
    s.profile.delegation!.instagram = true; delete s.evidence;
    assert.throws(() => canSend(s, a), /verification/);
  }
});
test("revoking permissions cannot discard an unresolved Instagram first send", () => {
  const { s, a } = fixture(); approveInstagramFirstSend(s, a);
  a.status = "uncertain"; revokeInstagramConsent(s);
  assert.equal(s.instagramFirstSendActionId, a.id);
  const another = { ...a, id: "another", status: "queued" as const };
  assert.throws(() => approveInstagramFirstSend(s, another), /previous Instagram/);
  a.status = "failed"; revokeInstagramConsent(s);
  assert.equal(s.instagramFirstSendActionId, undefined);
});
test("pause, exclusions, replies, limits, invalid kinds and changed recipients block Instagram", () => {
  const changes: ((s: State, a: Action) => void)[] = [
    s => { s.profile.liveEnabled = false; }, s => { s.campaigns[0].status = "paused"; },
    s => { s.campaigns[0].strategyApproved = false; }, s => { s.contacts[0].excluded = true; },
    s => { s.profile.exclusions = "synthetic_person"; },
    s => { s.contacts[0].instagramUrl = "https://www.instagram.com/someone_else/"; },
    (_s, a) => { a.contactName = "Wrong Person"; }, (_s, a) => { a.kind = "connection_request"; },
    (_s, a) => { a.body = "x".repeat(1001); },
    s => { s.profile.dailyLimit = 1; s.actions.push({ ...s.actions[0], id: "earlier", status: "sent" }); },
    s => { s.replies.push({ id: "r", contactId: "person", contactName: "Synthetic Person", body: "Hello", channel: "instagram", createdAt: now() }); },
  ];
  for (const change of changes) { const { s, a } = fixture(); approveInstagramFirstSend(s, a); change(s, a); assert.throws(() => canSend(s, a)); }
});
test("Instagram opt-outs suppress an identical profile across goals and after deletion", () => {
  const { s, a } = fixture(); approveInstagramFirstSend(s, a);
  s.contacts.push({ ...s.contacts[0], id: "other", campaignId: "other" });
  s.actions.push({ ...a, id: "other-action", contactId: "other" });
  ingestReply(s, { id: "r", contactId: "person", contactName: "Synthetic Person", body: "Stop messaging me", channel: "instagram", createdAt: now() });
  assert.ok(s.contacts.every(c => c.excluded)); assert.ok(s.actions.every(x => x.status === "rejected"));
  const keys = suppressionKeys(s.contacts[0]); s.contacts.splice(0, 1);
  assert.ok(keys.some(k => s.suppressed?.includes(k)));
});
test("browser authorization rechecks the full lease snapshot and revoked/pause state", () => {
  const changes: ((s: State, a: Action) => void)[] = [
    s => { delete s.device; }, s => { s.device!.hash = "replacement-device"; },
    s => { s.profile.liveEnabled = false; }, s => { s.profile.delegation!.instagram = false; },
    s => { s.campaigns[0].status = "paused"; }, (_s, a) => { a.body += " changed"; },
    s => { s.contacts[0].instagramHandle = "another"; }, (_s, a) => { a.leaseUntil = "2000-01-01T00:00:00Z"; },
  ];
  for (const change of changes) {
    const { s, a } = fixture(); approveInstagramFirstSend(s, a);
    const job = claimBrowserAction(s, a, "offline-device"); change(s, a);
    assert.throws(() => authorizeBrowserAction(s, a.id, job.leaseId, "offline-device"));
  }
  const { s, a } = fixture(); approveInstagramFirstSend(s, a);
  const job = claimBrowserAction(s, a, "offline-device");
  authorizeBrowserAction(s, a.id, job.leaseId, "offline-device");
  assert.ok(a.dispatchAuthorizedAt);
  assert.throws(() => authorizeBrowserAction(s, a.id, job.leaseId, "offline-device"), /already authorized/);
});
test("uncertain Instagram actions cannot be claimed or replayed automatically", () => {
  const { s, a } = fixture(); approveInstagramFirstSend(s, a); a.status = "uncertain";
  assert.throws(() => claimBrowserAction(s, a, "offline-device"), /not queued/);
});
test("Auto templates are Instagram DMs with an explicit recipient, never LinkedIn connection requests", () => {
  const { s } = fixture(); s.campaigns[0].mode = "auto";
  const a = groundedOutreach(s, s.contacts[0], "instagram_message")!;
  assert.equal(a.channel, "instagram"); assert.equal(a.recipientUrl, s.contacts[0].instagramUrl);
});
test("companion capabilities and interruption recovery never silently replay Instagram work", () => {
  const root = process.cwd().endsWith("api-server") ? process.cwd() : resolve("artifacts/api-server");
  const bg = readFileSync(resolve(root, "companion/background.js"), "utf8");
  assert.ok(bg.indexOf('if(s.current)') < bg.indexOf('api("/poll"'));
  assert.match(bg, /status:"uncertain"/);
  assert.match(bg, /channels:\["linkedin",\.\.\.\(instagramAllowed/);
  assert.match(bg, /permissions\.contains/);
  const manifest = JSON.parse(readFileSync(resolve(root, "companion/manifest.json"), "utf8"));
  assert.ok(!manifest.permissions.includes("cookies"));
  assert.ok(!manifest.host_permissions.some((s: string) => s.includes("instagram")));
  assert.ok(manifest.optional_host_permissions.includes("https://www.instagram.com/*"));
});

function scanFixture() {
  const {s,a}=fixture();
  s.instagramFirstSendConfirmed=true;a.status="sent";a.dispatchAuthorizedAt=new Date(Date.now()-120000).toISOString();
  a.completedAt=a.dispatchAuthorizedAt;
  saveInstagramProof(s,a,{account:"synthetic_owner",recipient:"synthetic_person",thread:"thread",
    messageId:"anchor",timestamp:a.dispatchAuthorizedAt});
  const claim=()=>claimInstagramScan(s,"offline-device")!;
  const input=(leaseId:string,messages=[{messageId:"new",timestamp:new Date(Date.now()-60000).toISOString(),
    sender:"synthetic_person",direction:"incoming" as const,body:"Thanks, tell me more"}])=>
    instagramScanResult.parse({leaseId,status:"checked",detail:"offline fixture",proof:a.instagramProof,messages});
  return {s,a,claim,input};
}
test("Instagram scan ingestion is chronological, idempotent and stops cold follow-ups immediately",()=>{
  const {s,a,claim,input}=scanFixture();
  s.actions.push({...a,id:"followup",kind:"followup",status:"queued"});
  const scan=claim(),data=input(scan.leaseId);
  data.messages.unshift({...data.messages[0],messageId:"second",timestamp:new Date(Date.now()-30000).toISOString(),body:"Another message"});
  assert.equal(ingestInstagramScan(s,"offline-device",data),2);
  assert.equal(s.replies[0].body,"Another message");
  assert.equal(s.contacts[0].status,"replied");assert.equal(s.actions[1].status,"rejected");
  assert.ok(s.notifications?.some(n=>n.title==="Your turn: a reply arrived"));
  assert.equal(claimInstagramScan(s,"offline-device"),undefined);
  delete s.instagramSync!.nextCheck;
  const again=claim();data.leaseId=again.leaseId;
  assert.equal(ingestInstagramScan(s,"offline-device",data),0);
  assert.equal(s.replies.length,2);
});
test("Instagram scanning requires owner evidence, unique handles, confirmed outreach, first test and consent",()=>{
  const changes:((s:State,a:Action)=>void)[]=[
    s=>{delete s.evidence;},s=>{s.contacts.push({...s.contacts[0],id:"duplicate",campaignId:"other"});},
    (_s,a)=>{delete a.instagramProof;},(_s,a)=>{a.status="uncertain";},
    s=>{s.instagramFirstSendConfirmed=false;},s=>{s.profile.delegation!.instagram=false;},
    s=>{s.profile.liveEnabled=false;},s=>{s.campaigns[0].status="paused";},
    s=>{s.contacts[0].instagramHandle="someone_else";},
  ];
  for(const change of changes){const {s,a}=scanFixture();change(s,a);let scan;try{scan=claimInstagramScan(s,"offline-device");}catch{}assert.equal(scan,undefined);}
});
test("scan leases reject revocation, mutation, sender/account/thread mismatch and pre-outreach messages",()=>{
  const changes:((s:State,data:ReturnType<ReturnType<typeof scanFixture>["input"]>)=>void)[]=[
    s=>{s.device!.hash="another";},s=>{s.profile.liveEnabled=false;},
    s=>{s.profile.delegation!.instagram=false;},s=>{s.contacts[0].name="Changed";},
    s=>{s.instagramSync!.lease!.expires=0;},
    (_s,d)=>{d.proof={...d.proof!,account:"different"};},
    (_s,d)=>{d.proof={...d.proof!,thread:"different"};},
    (_s,d)=>{d.messages[0].sender="self";},
    (_s,d)=>{d.messages[0].timestamp="2000-01-01T00:00:00.000Z";},
    (_s,d)=>{d.messages.push({...d.messages[0]});},
  ];
  for(const change of changes){const {s,claim,input}=scanFixture();const data=input(claim().leaseId);change(s,data);
    assert.throws(()=>ingestInstagramScan(s,"offline-device",data));assert.equal(s.replies.length,0);}
});
test("bounded scanning charges sync lane, pauses on errors/interruption and propagates opt-outs",()=>{
  const {s,claim,input}=scanFixture();const scan=claim();
  assert.equal(s.usage?.syncToolCalls,1);
  const data=input(scan.leaseId);data.messages[0].body="Stop messaging me";
  ingestInstagramScan(s,"offline-device",data);
  assert.equal(s.contacts[0].excluded,true);assert.ok(s.suppressed?.length);
  const f=scanFixture();const failed=f.input(f.claim().leaseId);failed.status="failed";failed.messages=[];failed.detail="Unknown selector";
  ingestInstagramScan(f.s,"offline-device",failed);
  delete f.s.instagramSync!.nextCheck;assert.equal(f.claim(),undefined);assert.equal(f.s.instagramSync!.error,"Unknown selector");
  const interrupted=scanFixture();interrupted.claim();interrupted.s.instagramSync!.lease!.expires=0;delete interrupted.s.instagramSync!.nextCheck;
  assert.equal(interrupted.claim(),undefined);assert.match(interrupted.s.instagramSync!.error!,/interrupted/);
  const quota=scanFixture();quota.s.profile.delegation!.dailyToolCalls=1;quota.claim();
  delete quota.s.instagramSync!.lease;delete quota.s.instagramSync!.nextCheck;
  assert.throws(()=>quota.claim(),/allowance|budget/);
});
test("verified Instagram replies use existing Manual handoff and narrow Auto handling, not new autonomy",()=>{
  for(const mode of ["manual","auto"] as const){
    const {s,claim,input}=scanFixture();s.campaigns[0].mode=mode;
    const data=input(claim().leaseId);data.messages[0].body="How long is the call?";
    ingestInstagramScan(s,"offline-device",data);
    const response=routineReply(s,s.contacts[0],[]);
    assert.ok(response);assert.equal(response.channel,"instagram");assert.equal(response.kind,"reply");
    assert.equal(response.status,mode==="manual"?"pending":"queued");
    // The existing exact-recipient and approval guards remain in force.
    response.recipientUrl=s.contacts[0].instagramUrl;response.approvedByOwner=mode==="manual";
    assert.doesNotThrow(()=>canSend(s,response));
    assert.equal(journey(s).conversations[0].messages.some(m=>m.direction==="inbound"),true);
    s.replies[0].body="Please negotiate a confidential contract for me";
    assert.equal(routineReply(s,s.contacts[0],[]),undefined);
  }
});
test("saved Instagram provenance survives JSONB round trips and shuffled proof keys",async()=>{
  const uid=`instagram-roundtrip-${randomUUID()}`,f=scanFixture();
  f.s.profile.id=uid;
  try{
    // Persist confirmed outgoing provenance exactly as delivery does.
    await mutate(uid,s=>Object.assign(s,f.s));
    const loaded=await readState(uid);
    assert.deepEqual(loaded.actions[0].instagramProof,f.a.instagramProof);
    const scan=await mutate(uid,s=>claimInstagramScan(s,"offline-device"));
    assert.ok(scan);
    // Issue the JSONB-loaded proof to the browser; it constructs a fresh object.
    const browserProof={account:scan.proof.account,recipient:scan.proof.recipient,thread:scan.proof.thread,
      messageId:scan.proof.messageId,timestamp:scan.proof.timestamp};
    const data=f.input(scan.leaseId);
    data.proof=Object.fromEntries(Object.entries(browserProof).reverse()) as typeof browserProof;
    assert.equal(await mutate(uid,s=>ingestInstagramScan(s,"offline-device",data)),1);
    assert.equal((await readState(uid)).replies.length,1);
    // A repeated scan after persistence is idempotent; changed values still fail.
    const next=await mutate(uid,s=>{delete s.instagramSync!.nextCheck;return claimInstagramScan(s,"offline-device");});
    assert.ok(next);data.leaseId=next.leaseId;
    assert.equal(await mutate(uid,s=>ingestInstagramScan(s,"offline-device",data)),0);
    const changed=await mutate(uid,s=>{delete s.instagramSync!.nextCheck;return claimInstagramScan(s,"offline-device");});
    assert.ok(changed);data.leaseId=changed.leaseId;data.proof.thread="another-thread";
    await assert.rejects(mutate(uid,s=>ingestInstagramScan(s,"offline-device",data)),/account, recipient or thread changed/);
    assert.equal((await readState(uid)).replies.length,1);
  }finally{await pool.query("DELETE FROM orbit_workspaces WHERE user_id=$1",[uid]);}
});
