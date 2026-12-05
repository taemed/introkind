import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { pool } from "@workspace/db";
import { initialState, canSend, now, type State, type Action, workspace, mutate, readState } from "./store";
import { ingestReply } from "./worker";
import { defaults, fingerprint } from "./journey";

function fixture():{s:State;a:Action} {
  const s=initialState("test");
  s.profile.liveEnabled=true;s.profile.onboardingComplete=true;
  s.profile.delegation={...defaults,approved:true,linkedin:true,scheduling:true};
  s.campaigns.push({id:"goal",title:"Meet peers",goal:"Meet fellow founders",audience:"Founders",outcome:"Coffee chat",channel:"linkedin",mode:"manual",targetCount:5,status:"active",strategy:"Specific, honest introductions",strategyApproved:true,createdAt:now()});
  s.contacts.push({id:"person",campaignId:"goal",name:"Example Person",role:"Founder",company:"Example Co",email:"example@example.com",linkedinUrl:"https://www.linkedin.com/in/example-test/",rationale:"Test fixture",sourceUrl:"",score:0,status:"new",excluded:false,createdAt:now()});
  s.evidence={person:{identityQuote:"",roleQuote:"",fitReason:"",contactQuote:"",attested:true,fingerprint:fingerprint(s.contacts[0]),verifiedAt:now()}};
  const a:Action={id:"first",campaignId:"goal",campaignTitle:"Meet peers",contactId:"person",contactName:"Example Person",kind:"connection_request",channel:"linkedin",subject:"",body:"Hello, open to a coffee chat?",status:"queued",error:"",createdAt:now(),scheduledAt:now(),metadata:"{}"};
  a.approvedByOwner=true;s.actions.push(a);s.firstTestActionId=a.id;
  return {s,a};
}
test("only the exact approved first test can dispatch",()=>{
  const {s,a}=fixture();
  assert.doesNotThrow(()=>canSend(s,a));
  assert.throws(()=>canSend(s,{...a,id:"unapproved"}),/first test/);
  a.status="sent";
  assert.doesNotThrow(()=>canSend(s,{...a,id:"next"}));
});
test("live toggle, pause, strategy approval, exclusions and daily limits block dispatch",()=>{
  for(const change of [
    (s:State)=>{s.profile.liveEnabled=false;},
    (s:State)=>{s.campaigns[0].status="paused";},
    (s:State)=>{s.campaigns[0].strategyApproved=false;},
    (s:State)=>{s.contacts[0].excluded=true;},
    (s:State)=>{s.profile.exclusions="Example Co";},
    (s:State)=>{s.profile.dailyLimit=1;s.actions.push({...s.actions[0],id:"earlier",status:"sent"});},
  ]){const {s,a}=fixture();change(s);assert.throws(()=>canSend(s,a));}
});
test("rechecking the claimed action does not count it twice against the daily limit",()=>{
  const {s,a}=fixture();s.profile.dailyLimit=1;
  a.status="running";a.completedAt=now();
  assert.doesNotThrow(()=>canSend(s,a));
  s.actions.push({...a,id:"another",status:"sent"});
  assert.throws(()=>canSend(s,a),/daily/);
});
test("replies cancel pending outreach and opt-outs apply across campaigns",()=>{
  const {s,a}=fixture();
  s.contacts.push({...s.contacts[0],id:"same-person-other-goal",campaignId:"other"});
  s.actions.push({...a,id:"other-action",contactId:"same-person-other-goal",campaignId:"other"});
  ingestReply(s,{id:"reply",contactId:"person",contactName:"Example Person",body:"Please remove me and do not contact me again.",channel:"linkedin",createdAt:now(),providerId:"unique"});
  assert.ok(s.contacts.every(c=>c.excluded));
  assert.ok(s.actions.every(a=>a.status==="rejected"));
  assert.equal(ingestReply(s,{id:"duplicate",contactId:"person",contactName:"Example Person",body:"same",channel:"linkedin",createdAt:now(),providerId:"unique"}),false);
  s.contacts[0].excluded=false;
  assert.throws(()=>canSend(s,{...a,kind:"reply"}),/opted out/);
});
test("API workspace strips storage paths, provider tokens and action leases",()=>{
  const {s,a}=fixture();
  s.google={encrypted:"not-a-real-secret",email:"example@example.com",connectedAt:now()};
  s.device={hash:"device-capability-hash",lastSeen:now(),pairedAt:now()};
  s.pairing={hash:"one-time-code-hash",expiresAt:now(),attempts:0};
  a.leaseId="private-lease";a.providerId="private-message-id";
  s.documents.push({id:"doc",name:"bio.txt",contentType:"text/plain",size:10,status:"ready",extractedText:"hello",createdAt:now(),objectPath:"/objects/private/test"});
  const publicJson=JSON.stringify(workspace(s));
  for(const value of ["not-a-real-secret","device-capability-hash","one-time-code-hash","private-lease","private-message-id","/objects/private/test"])assert.ok(!publicJson.includes(value));
});
test("workspace updates are atomic and isolated between owners",async()=>{
  const uid=`orbit-test-${randomUUID()}`,other=`orbit-test-${randomUUID()}`;
  try{
    await Promise.all(Array.from({length:8},()=>mutate(uid,s=>{s.profile.bio=String(Number(s.profile.bio||"0")+1);})));
    assert.equal((await readState(uid)).profile.bio,"8");
    assert.equal((await readState(other)).profile.bio,"");
  }finally{await pool.query("DELETE FROM orbit_workspaces WHERE user_id=ANY($1::text[])",[[uid,other]]);}
});
test.after(async()=>{await pool.end();});
