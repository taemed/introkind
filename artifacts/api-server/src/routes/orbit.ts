import { Router, type Request, type ErrorRequestHandler } from "express";
import { getAuth } from "@clerk/express";
import { randomBytes } from "node:crypto";
import { z } from "zod/v4";
import * as schemas from "@workspace/api-zod";
import { pool } from "@workspace/db";
import { ObjectStorageService } from "../lib/objectStorage";
import { PDFParse } from "pdf-parse";
import mammoth from "mammoth";
import { logger } from "../lib/logger";
import { initialState, readState, mutate, workspace, activity, id, now, findCampaign, findContact, findAction, cancelContactQueue, HttpError, publicAction, approveInstagramFirstSend, confirmInstagramFirstSend, revokeInstagramConsent } from "../lib/orbit/store";
import { instagramIdentity } from "../lib/orbit/instagram";
import { profileImportView, requestProfileImport } from "../lib/orbit/linkedin-profile";
import { networkDirectory, requestNetworkRead, cancelNetworkRead, clearNetworkData, deleteNetworkRecord } from "../lib/orbit/network";
import { applyFreeLimits, hasFreeGoalCapacity } from "../lib/orbit/free-plan";
import { instagramSyncDetail } from "../lib/orbit/instagram-sync";
import { plan, research, draft } from "../lib/orbit/ai";
import { googleConfigured, googleUrl, oauth, encrypt, hash, freeSlots } from "../lib/orbit/google";
import { ingestReply, syncMail, reconcileBooking } from "../lib/orbit/worker";
import { profileFromDocument } from "../lib/orbit/document-profile";
import { interval, metadata, timezone, validateBooking, latestReply } from "../lib/orbit/calendar-safety";
import { journey, verifyEvidence, notify, metered, rules, schedulingAllowed, reminders } from "../lib/orbit/journey";
import { recordForegroundVisit } from "../lib/orbit/product-activity";

export const orbitRouter = Router();
const owner = (req: Request) => {
  const userId = getAuth(req).userId;
  if (!userId) throw new HttpError(401,"Please sign in to access your private workspace.");
  return userId;
};
const param = (req:Request) => String(req.params.id);
const storage = new ObjectStorageService();
const limits = new Map<string,number>();
async function bounded<T>(key:string,fn:()=>Promise<T>):Promise<T> {
  const until=limits.get(key)||0;
  if(until>Date.now())throw new HttpError(429,"This agent operation is already running. Please wait.");
  limits.set(key,Date.now()+120000);
  try{return await fn();}finally{limits.delete(key);}
}
function validateContact(email:string,linkedinUrl:string) {
  if(email&&!/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(email))throw new HttpError(400,"Use a valid email address, or leave it empty.");
  if(linkedinUrl&&!/^https:\/\/www\.linkedin\.com\/in\/[^/?#]+\/?$/.test(linkedinUrl))throw new HttpError(400,"Use a person's exact https://www.linkedin.com/in/ profile URL without query parameters.");
}

orbitRouter.get("/preview",(_req,res)=>{
  const s=initialState("example");
  s.profile={...s.profile,name:"Alex",headline:"Building something worth talking about",purpose:"funding",onboardingComplete:true,liveEnabled:false};
  s.campaigns=[
    {id:"example-funding",title:"Find the right early-stage investors",goal:"Connect with investors who understand climate technology.",audience:"Early-stage climate investors",outcome:"Investor conversations",channel:"linkedin",mode:"auto",targetCount:12,status:"active",strategy:"Prioritize investors with a published climate thesis and relevant portfolio. Lead with the problem, not a pitch. Ask for a short conversation. Review the first five people before enabling outreach.",strategyApproved:true,createdAt:now()},
    {id:"example-peers",title:"Meet people building in climate",goal:"Learn from fellow founders building climate technology.",audience:"Climate founders and operators",outcome:"Coffee chats",channel:"email",mode:"manual",targetCount:8,status:"draft",strategy:"",strategyApproved:false,createdAt:now()},
  ];
  const examples=[["Sam Rivera","Partner","Northstar Ventures"],["Jamie Chen","Founder","Fieldwork"],["Taylor Morgan","Principal","Good Future Capital"]];
  s.contacts=examples.map(([name,role,company],i)=>({id:`example-person-${i}`,campaignId:"example-funding",name,role,company,email:"",linkedinUrl:"",rationale:"Illustrative contact. This is not a real person or research result.",sourceUrl:"",status:i===2?"replied":"new",score:92-i*4,excluded:false,createdAt:now()}));
  s.actions=[{id:"example-action",campaignId:"example-funding",contactId:"example-person-0",campaignTitle:s.campaigns[0].title,contactName:"Sam Rivera",kind:"connection_request",channel:"linkedin",subject:"",body:"Hi Sam — I’m working on a climate project and would value your perspective on how early-stage founders approach the space. Open to connecting?",status:"pending",error:"",createdAt:now(),scheduledAt:now(),metadata:"{}"}];
  activity(s,"Your next conversation starts here","Describe a goal. Introkind helps you find the right people.","info");
  activity(s,"A strategy, shaped around you","Review a sample before your agent starts.","research");
  res.json(workspace(s,true));
});
orbitRouter.get("/connections/google/callback",async(req,res)=>{
  const code=z.string().parse(req.query.code), state=z.string().parse(req.query.state);
  const r=await pool.query("SELECT user_id FROM orbit_workspaces WHERE payload->'oauth'->>'hash'=$1 LIMIT 1",[hash(state)]);
  const userId=r.rows[0]?.user_id as string|undefined;
  if(!userId)throw new HttpError(400,"Google connection expired. Start again in Connections.");
  const pending=await mutate(userId,s=>{
    if(!s.oauth||Date.parse(s.oauth.expiresAt)<Date.now()||s.oauth.hash!==hash(state))throw new HttpError(400,"Google connection expired.");
    const pending=s.oauth;delete s.oauth;return pending;
  });
  const client=oauth(pending.redirectUri);
  const {tokens}=await client.getToken(code);
  if(!tokens.refresh_token)throw new HttpError(400,"Google did not grant background access. Reconnect and approve offline access.");
  const granted=new Set((tokens.scope||"").split(" "));
  if(!granted.has("https://www.googleapis.com/auth/gmail.send")||!granted.has("https://www.googleapis.com/auth/calendar.events")||!granted.has("https://www.googleapis.com/auth/gmail.readonly")||!granted.has("https://www.googleapis.com/auth/calendar.freebusy"))throw new HttpError(400,"Please grant all requested Gmail and Calendar permissions.");
  client.setCredentials(tokens);
  const info=await client.request<{email:string}>({url:"https://www.googleapis.com/oauth2/v2/userinfo"});
  await mutate(userId,s=>{delete s.syncCursor;delete s.syncRetryAfter;s.google={encrypted:encrypt(JSON.stringify(tokens)),email:info.data.email,connectedAt:now()};activity(s,"Google account connected","Authorization granted. Live delivery still requires a controlled test.","connection");});
  res.redirect("/connections?connected=google");
});
orbitRouter.use((req,_res,next)=>{owner(req);next();});
orbitRouter.post("/activity/visit", async (req, res): Promise<void> => {
  schemas.RecordAppVisitBody.parse(req.body);
  const uid = owner(req), at = new Date(), previous = (await readState(uid)).productActivity?.lastVisitAt;
  if (!previous || previous.slice(0, 10) !== at.toISOString().slice(0, 10) || at.getTime() - Date.parse(previous) >= 60000) {
    await mutate(uid, state => recordForegroundVisit(state, at));
  }
  res.sendStatus(204);
});
orbitRouter.get("/linkedin/profile-import",async(req,res):Promise<void>=>{
  res.json(profileImportView(await readState(owner(req))));
});
orbitRouter.get("/network",async(req,res):Promise<void>=>{
  res.json(networkDirectory(await readState(owner(req))));
});
orbitRouter.post("/network/reads",async(req,res):Promise<void>=>{
  const input=schemas.RequestNetworkReadBody.parse(req.body);
  res.status(201).json(await mutate(owner(req),s=>requestNetworkRead(s,input)));
});
orbitRouter.delete("/network/reads",async(req,res):Promise<void>=>{
  await mutate(owner(req),cancelNetworkRead);
  res.sendStatus(204);
});
orbitRouter.delete("/network/people/:id",async(req,res):Promise<void>=>{
  await mutate(owner(req),s=>deleteNetworkRecord(s,param(req)));res.sendStatus(204);
});
orbitRouter.delete("/network",async(req,res):Promise<void>=>{
  await mutate(owner(req),clearNetworkData);
  res.sendStatus(204);
});
orbitRouter.post("/linkedin/profile-import",async(req,res):Promise<void>=>{
  schemas.RequestLinkedInProfileImportBody.parse(req.body);
  res.status(201).json(await mutate(owner(req),s=>requestProfileImport(s)));
});
orbitRouter.delete("/linkedin/profile-import",async(req,res):Promise<void>=>{
  await mutate(owner(req),s=>{delete s.linkedinImport;});
  res.sendStatus(204);
});
orbitRouter.get("/journey",async(req,res)=>{
  const result=await mutate(owner(req),s=>{reminders(s);return journey(s);});
  res.json(result);
});
orbitRouter.post("/notifications/:id/read",async(req,res)=>{
  await mutate(owner(req),s=>{const n=s.notifications?.find(n=>n.id===param(req));if(!n)throw new HttpError(404,"Notification not found.");n.read=true;});
  res.json({message:"Notification marked read."});
});
orbitRouter.post("/contacts/:id/verify",async(req,res)=>{
  const input=schemas.VerifyTargetBody.parse(req.body);
  await mutate(owner(req),s=>verifyEvidence(s,findContact(s,param(req)),input));
  res.json({message:"Owner-verified evidence recorded for 30 days. Changes to this person invalidate it."});
});
orbitRouter.get("/workspace",async(req,res)=>res.json(workspace(await readState(owner(req)))));
orbitRouter.put("/profile",async(req,res)=>{
  const input=schemas.SaveProfileBody.parse(req.body),userId=owner(req);
  if(input.delegation&&input.delegation.endHour<=input.delegation.startHour)throw new HttpError(400,"Working hours must end after they start.");
  try{new Intl.DateTimeFormat("en",{timeZone:input.timezone}).format();}catch{throw new HttpError(400,"Choose a valid IANA timezone, e.g. Europe/London.");}
  const profile=await mutate(userId,s=>{
    const wasLive=s.profile.liveEnabled,oldMode=s.profile.mode;
    if (rules(s).instagram && (!input.delegation?.instagram || !input.delegation.approved)) {
      revokeInstagramConsent(s);
    }
    if(input.liveEnabled&&!wasLive&&!s.actions.some(a=>a.id===s.firstTestActionId&&["queued","sent"].includes(a.status)))throw new HttpError(409,"Approve the exact recipient and message for your first test in Approvals before enabling live sending. Only that first test will run until confirmed.");
    s.profile={...input,id:userId};
    applyFreeLimits(s);
    if(oldMode!==input.mode)for(const c of s.campaigns)c.mode=input.mode;
    if(input.mode==="manual"&&oldMode!==input.mode)for(const a of s.actions)if(a.status==="queued"){a.status="pending";a.error="Switched to manual mode; approval required.";}
    if(!input.liveEnabled&&wasLive)activity(s,"Live sending switched off","Queued actions will not run.","pause");
    if(input.liveEnabled&&!wasLive)activity(s,"Live sending explicitly enabled","Per-campaign activation and daily limits still apply.","settings");
    activity(s,"Your profile was saved","","profile");return s.profile;
  });res.json(profile);
});
orbitRouter.post("/campaigns",async(req,res)=>{
  const input=schemas.CreateCampaignBody.parse(req.body);
  const c=await mutate(owner(req),s=>{
    if(!s.profile.onboardingComplete)throw new HttpError(409,"Complete your profile first.");
    if(!hasFreeGoalCapacity(s))throw new HttpError(409,"Your free account includes 3 saved goals. Delete a goal to make room. Paid plans are coming soon.");
    const c={...input,id:id(),status:"draft",strategy:"",strategyApproved:false,createdAt:now()};
    s.campaigns.unshift(c);activity(s,"A new goal was created",c.title,"campaign");return c;
  });res.status(201).json(c);
});
orbitRouter.patch("/campaigns/:id",async(req,res)=>{
  const input=schemas.UpdateCampaignBody.parse(req.body);
  const c=await mutate(owner(req),s=>{
    const c=findCampaign(s,param(req));
    const changed=(input.goal!==undefined&&input.goal!==c.goal)||(input.audience!==undefined&&input.audience!==c.audience)||(input.strategy!==undefined&&input.strategy!==c.strategy);
    Object.assign(c,input);
    if(changed){c.strategyApproved=Boolean(input.strategyApproved);c.status="paused";}
    if(input.strategyApproved&&(!c.strategy.trim()||!s.contacts.some(p=>p.campaignId===c.id&&!p.excluded)))throw new HttpError(409,"Generate a strategy and review at least one sample contact before approving targeting.");
    if(c.status==="active"&&!c.strategyApproved)throw new HttpError(409,"Approve the strategy and review sample contacts before activating.");
    if(changed||input.mode==="manual")for(const a of s.actions)if(a.campaignId===c.id&&a.status==="queued"){a.status="pending";a.error="Campaign changed. Review and approve again.";}
    activity(s,c.status==="paused"?"Goal paused":"Goal updated",c.title,"campaign");return c;
  });res.json(c);
});
orbitRouter.delete("/campaigns/:id",async(req,res)=>{
  await mutate(owner(req),s=>{
    const c=findCampaign(s,param(req));
    if(s.actions.some(a=>a.campaignId===c.id&&a.status==="running"))throw new HttpError(409,"An action is in flight. Pause and wait for its result before deleting.");
    if(s.actions.some(a=>a.campaignId===c.id&&a.kind==="calendar_event"&&a.status==="uncertain"))throw new HttpError(409,"An invitation is unresolved. Keep its original booking record to prevent duplicates.");
    if(s.actions.some(a=>a.campaignId===c.id&&a.id===s.instagramFirstSendActionId&&a.status==="uncertain"))throw new HttpError(409,"Verify the uncertain first Instagram send before deleting this goal.");
    if(s.actions.some(a=>a.campaignId===c.id&&a.id===s.instagramFirstSendActionId)){delete s.instagramFirstSendActionId;delete s.instagramFirstSendSnapshot;}
    const contactIds=new Set(s.contacts.filter(x=>x.campaignId===c.id).map(x=>x.id));
    s.campaigns=s.campaigns.filter(x=>x.id!==c.id);s.contacts=s.contacts.filter(x=>!contactIds.has(x.id));
    s.actions=s.actions.filter(x=>x.campaignId!==c.id);s.replies=s.replies.filter(x=>!contactIds.has(x.contactId));
    activity(s,"Goal and its saved records deleted",c.title,"campaign");
  });res.sendStatus(204);
});
orbitRouter.post("/campaigns/:id/plan",async(req,res)=>{
  const userId=owner(req),cid=param(req);
  const result=await bounded(`plan:${userId}`,async()=>{
    const s=await readState(userId),c=findCampaign(s,cid);
    const strategy=await plan(s,c);
    return mutate(userId,t=>{const current=findCampaign(t,cid);if(current.goal!==c.goal||current.audience!==c.audience)throw new HttpError(409,"This goal changed while planning. Generate a new strategy.");current.strategy=strategy;current.strategyApproved=false;current.status="draft";for(const a of t.actions)if(a.campaignId===cid&&a.status==="queued")a.status="pending";activity(t,"The agent proposed a strategy",c.title,"plan");return current;});
  });res.json(result);
});
orbitRouter.post("/campaigns/:id/research",async(req,res)=>{
  const userId=owner(req),cid=param(req);
  const result=await bounded(`research:${userId}`,async()=>{
    const s=await readState(userId),c=findCampaign(s,cid);
    if(!c.strategy)throw new HttpError(409,"Create a strategy before discovering contacts.");
    const found=await research(s,c);
    return mutate(userId,t=>{
      const current=findCampaign(t,cid);
      if(current.goal!==c.goal||current.audience!==c.audience)throw new HttpError(409,"This goal changed while researching. Run discovery again.");
      const added=[];
      for(const item of found) {
        if(t.contacts.filter(x=>x.campaignId===cid).length>=c.targetCount)break;
        if(t.contacts.some(x=>x.campaignId===cid&&x.name.toLowerCase()===item.name.toLowerCase()&&x.company.toLowerCase()===item.company.toLowerCase()))continue;
        const person={...item,id:id(),status:"new",excluded:false,createdAt:now()};t.contacts.push(person);added.push(person);
      }
      activity(t,"Research finished",`${added.length} source-backed people added. Review their fit before starting outreach.`,"research");return added;
    });
  });res.json(result);
});
orbitRouter.post("/contacts",async(req,res)=>{
  const input=schemas.CreateContactBody.parse(req.body);validateContact(input.email,input.linkedinUrl);
  try { Object.assign(input, instagramIdentity(input.instagramUrl, input.instagramHandle)); }
  catch (e) { throw new HttpError(400, (e as Error).message); }
  const contact=await mutate(owner(req),s=>{
    findCampaign(s,input.campaignId);
    if(s.contacts.length>=1000)throw new HttpError(409,"This private prototype supports up to 1,000 contacts.");
    const duplicate=s.contacts.some(c=>c.campaignId===input.campaignId&&((input.email&&c.email.toLowerCase()===input.email.toLowerCase())||(input.linkedinUrl&&c.linkedinUrl===input.linkedinUrl)||(input.instagramUrl&&c.instagramUrl===input.instagramUrl)||(c.name.toLowerCase()===input.name.toLowerCase()&&c.company.toLowerCase()===input.company.toLowerCase())));
    if(duplicate)throw new HttpError(409,"This person is already in that campaign.");
    const c={...input,id:id(),status:"new",score:0,excluded:false,createdAt:now()};s.contacts.unshift(c);activity(s,"A person was added",c.name,"contact");return c;
  });res.status(201).json(contact);
});
orbitRouter.patch("/contacts/:id",async(req,res)=>{
  const input=schemas.UpdateContactBody.parse(req.body);
  const c=await mutate(owner(req),s=>{
    const c=findContact(s,param(req));validateContact(input.email??c.email,input.linkedinUrl??c.linkedinUrl);
    if (input.instagramUrl !== undefined || input.instagramHandle !== undefined) {
      try {
        Object.assign(input, instagramIdentity(
          input.instagramUrl ?? (input.instagramHandle !== undefined ? "" : c.instagramUrl),
          input.instagramHandle ?? (input.instagramUrl !== undefined ? "" : c.instagramHandle)));
      } catch (e) { throw new HttpError(400, (e as Error).message); }
    }
    if(s.actions.some(a=>a.contactId===c.id&&a.status==="running"))throw new HttpError(409,"An action is in flight. Wait before changing this person.");
    Object.assign(c,input);delete s.evidence?.[c.id];cancelContactQueue(s,c.id,input.excluded?"Person excluded.":"Contact changed; regenerate outreach to use the new details.");
    activity(s,input.excluded?"Person excluded":"Contact updated",c.name,"contact");return c;
  });res.json(c);
});
orbitRouter.delete("/contacts/:id",async(req,res)=>{
  await mutate(owner(req),s=>{
    const c=findContact(s,param(req));
    if(s.actions.some(a=>a.contactId===c.id&&a.status==="running"))throw new HttpError(409,"An action is in flight. Wait for its result before deleting.");
    if(s.actions.some(a=>a.contactId===c.id&&a.kind==="calendar_event"&&a.status==="uncertain"))throw new HttpError(409,"An invitation is unresolved. Keep its original booking record to prevent duplicates.");
    if(s.actions.some(a=>a.contactId===c.id&&a.id===s.instagramFirstSendActionId&&a.status==="uncertain"))throw new HttpError(409,"Verify the uncertain first Instagram send before deleting this person.");
    if(s.actions.some(a=>a.contactId===c.id&&a.id===s.instagramFirstSendActionId)){delete s.instagramFirstSendActionId;delete s.instagramFirstSendSnapshot;}
    s.contacts=s.contacts.filter(p=>p.id!==c.id);s.actions=s.actions.filter(a=>a.contactId!==c.id);s.replies=s.replies.filter(r=>r.contactId!==c.id);
    activity(s,"A person's saved records were deleted",c.name,"contact");
  });res.sendStatus(204);
});
orbitRouter.post("/contacts/:id/draft",async(req,res)=>{
  const input=schemas.DraftOutreachBody.parse(req.body),uid=owner(req),cid=param(req);
  const action=await bounded(`draft:${uid}:${cid}`,async()=>{
    const s=await readState(uid),contact=findContact(s,cid),c=findCampaign(s,contact.campaignId);
    if(input.kind==="reply"&&!s.replies.some(r=>r.contactId===cid))throw new HttpError(409,"Record or sync the actual reply before drafting a response.");
    const a=await draft(s,c,contact,input.kind,input.instructions);
    return mutate(uid,t=>{
      const current=findContact(t,cid),campaign=findCampaign(t,current.campaignId);
      if(["name","email","linkedinUrl","instagramUrl","instagramHandle","company","role"].some(key=>current[key as keyof typeof current]!==contact[key as keyof typeof contact])||campaign.goal!==c.goal||campaign.audience!==c.audience)throw new HttpError(409,"The person or goal changed while drafting. Generate a new message.");
      if(current.excluded)throw new HttpError(409,"This person was excluded while drafting.");
      if(input.kind==="reply"&&latestReply(t,cid)?.id!==metadata(a).sourceReplyId)throw new HttpError(409,"A newer reply arrived. Generate a new response.");
      if(t.actions.some(x=>x.contactId===cid&&["queued","pending","running","uncertain"].includes(x.status)))throw new HttpError(409,"Review or reject this person's existing action before creating another.");
      if(campaign.mode!=="auto"||!t.profile.liveEnabled||!campaign.strategyApproved)a.status="pending";
      t.actions.unshift(a);activity(t,"A personalized message was drafted",contact.name,"draft");return a;
    });
  });res.status(201).json(publicAction(action));
});
orbitRouter.post("/actions/:id/decision",async(req,res)=>{
  const input=schemas.DecideActionBody.parse(req.body);
  const existing=findAction(await readState(owner(req)),param(req));
  if(existing.kind==="calendar_event"&&existing.status==="uncertain"&&input.decision==="retry"){
    await reconcileBooking(owner(req),existing.id);
    res.json(publicAction(findAction(await readState(owner(req)),existing.id)));return;
  }
  const a=await mutate(owner(req),s=>{
    const a=findAction(s,param(req));
    if(a.kind==="calendar_event"&&(a.status==="uncertain"||a.calendarRequest))
      throw new HttpError(409,"This invitation can only be verified against its original Google event. It cannot be edited, rejected or resent.");
    if(["running","sent"].includes(a.status))throw new HttpError(409,"A running or delivered action cannot be edited or resent.");
    if(input.decision==="confirm_sent"){
      if(a.status!=="uncertain")throw new HttpError(409,"Only uncertain deliveries can be manually confirmed.");
      if(a.kind==="calendar_event")throw new HttpError(409,"A calendar invitation needs provider event and conference verification. Leave it uncertain and verify on Google; do not create another invitation.");
      a.status="sent";a.completedAt=now();a.error="Delivery manually confirmed by you.";confirmInstagramFirstSend(s,a);activity(s,"Delivery manually confirmed",a.contactName,"sent");return a;
    }
    if(input.decision==="reject"){
      if(a.channel==="instagram"&&a.id===s.instagramFirstSendActionId&&a.status==="uncertain")throw new HttpError(409,"Check the destination and confirm delivery, or explicitly retry this same first send. Its uncertain result cannot be discarded.");
      a.status="rejected";a.error="Rejected by you.";delete a.cancelledBySystem;return a;
    }
    if(input.decision==="retry"&&!["failed","uncertain"].includes(a.status))throw new HttpError(409,"Only failed or uncertain actions can be retried.");
    if(input.decision==="approve"&&!["pending","failed"].includes(a.status))throw new HttpError(409,"This action is not awaiting approval.");
    const edited=(input.body!==undefined&&input.body.trim()!==a.body)||(input.subject!==undefined&&input.subject.trim()!==a.subject);
    if(input.body!==undefined)a.body=input.body.trim();
    if(input.subject!==undefined)a.subject=input.subject.trim();
    if(edited&&a.kind!=="calendar_event")a.metadata=JSON.stringify({sourceReplyId:metadata(a).sourceReplyId}); // Edits invalidate offers, not conversation identity.
    if(!a.body)throw new HttpError(400,"A message cannot be empty.");
    if(a.kind==="connection_request"&&a.body.length>200)throw new HttpError(400,"Connection notes must be 200 characters or fewer.");
    if(a.channel==="instagram"&&a.body.length>1000)throw new HttpError(400,"Instagram messages must be 1,000 characters or fewer.");
    const c=findContact(s,a.contactId);if(c.excluded)throw new HttpError(409,"This person is excluded.");
    if(!["reply","calendar_event"].includes(a.kind)&&s.replies.some(r=>r.contactId===c.id))throw new HttpError(409,"This sequence was stopped when the person replied.");
    if(a.kind==="calendar_event"){
      const m=metadata(a);
      m.title=a.subject;a.metadata=JSON.stringify(m);
      if(m.origin==="manual"){m.reviewed=true;a.metadata=JSON.stringify(m);}
      validateBooking(s,a);
    }
    a.status="queued";a.approvedByOwner=true;a.error="";a.scheduledAt=now();delete a.leaseId;delete a.leaseUntil;delete a.cancelledBySystem;
    delete a.browserSnapshot;delete a.dispatchAuthorizedAt;
    if(input.approveInstagramFirstSend)approveInstagramFirstSend(s,a);
    if(!s.firstTestActionId||!s.actions.some(x=>x.id===s.firstTestActionId&&["queued","running","sent"].includes(x.status)))s.firstTestActionId=a.id;
    activity(s,"An action was approved",`${a.contactName} — queued, not sent.`,"approval");return a;
  });res.json(publicAction(a));
});
orbitRouter.post("/pause",async(req,res)=>{
  await mutate(owner(req),s=>{
    for(const c of s.campaigns)if(c.status==="active")c.status="paused";
    s.profile.liveEnabled=false;activity(s,"All live outreach was paused","An action already dispatched to a platform may still complete.","pause");
  });res.json({message:"All campaigns paused. Live sending is off. An already dispatched action may still complete."});
});
orbitRouter.get("/connections",async(req,res)=>{
  const s=await readState(owner(req));
  res.json([
    {id:"linkedin",name:"LinkedIn companion",status:!s.device?"disconnected":Date.now()-Date.parse(s.device.lastSeen)<90000?"connected":"offline",detail:!s.device?"Pair your browser companion. No passwords or cookies are shared.":Date.now()-Date.parse(s.device.lastSeen)<90000?"Companion is online. Your LinkedIn browser session is used locally.":"Paired but offline. Open Chrome and start the companion.",connectedAt:s.device?.pairedAt||""},
    {id:"instagram",name:"Instagram companion (experimental)",status:!s.device?"disconnected":Date.now()-Date.parse(s.device.lastSeen)>=90000?"offline":"setup_required",detail:instagramSyncDetail(s),connectedAt:s.device?.pairedAt||""},
    {id:"google",name:"Gmail & Google Calendar",status:s.google?(s.google.error?"offline":"connected"):googleConfigured()?"disconnected":"setup_required",detail:s.google?(s.google.error||`Authorized as ${s.google.email}. Authorization is not proof of live delivery.`):googleConfigured()?"Connect to send email, sync replies and read availability.":"A Google OAuth web client must be configured before connecting.",connectedAt:s.google?.connectedAt||""},
  ]);
});
orbitRouter.post("/connections/google",async(req,res)=>{
  const host=(req.get("x-forwarded-host")||req.get("host")||"").split(",")[0].trim();
  if(!/^[a-z0-9.-]+(?::\d+)?$/i.test(host))throw new HttpError(400,"Invalid connection host.");
  const redirect=process.env.GOOGLE_REDIRECT_URI||`https://${host}/api/orbit/connections/google/callback`;
  const state=randomBytes(32).toString("base64url"),url=googleUrl(redirect,state);
  await mutate(owner(req),s=>{s.oauth={hash:hash(state),expiresAt:new Date(Date.now()+600000).toISOString(),redirectUri:redirect};});
  res.json({url});
});
orbitRouter.delete("/connections/google",async(req,res)=>{
  await mutate(owner(req),s=>{delete s.google;delete s.oauth;activity(s,"Google account disconnected","Stored authorization was removed. You can also revoke the app's access in your Google account (it may appear under its previous name, Orbit).","connection");});res.sendStatus(204);
});
orbitRouter.post("/inbox/sync",async(req,res)=>{
  const count=await bounded(`sync:${owner(req)}`,()=>syncMail(owner(req)));
  const s=await readState(owner(req));
  res.json({message:`Synced ${count} new replies from Gmail.${s.syncCursor?.senders?.length?" Saved the remaining page for the next bounded pass.":""}${s.syncRetryAfter?` Next background check: ${s.syncRetryAfter}.`:""}`});
});
orbitRouter.post("/replies",async(req,res)=>{
  const input=schemas.RecordReplyBody.parse(req.body);
  const reply=await mutate(owner(req),s=>{
    const c=findContact(s,input.contactId),campaign=findCampaign(s,c.campaignId);
    const reply={id:id(),contactId:c.id,contactName:c.name,body:input.body,channel:campaign.channel,createdAt:now()};
    ingestReply(s,reply);return reply;
  });res.status(201).json(reply);
});
orbitRouter.get("/calendar/slots",async(req,res)=>{res.json(await freeSlots(await readState(owner(req))));});
orbitRouter.post("/calendar/meetings",async(req,res)=>{
  const input=schemas.ProposeMeetingBody.parse(req.body);
  interval(input.start.toISOString(),input.end.toISOString());
  const current=await readState(owner(req));
  const slots=await freeSlots(current);
  const offered=slots.find(s=>s.start===input.start.toISOString()&&s.end===input.end.toISOString());
  if(!offered)throw new HttpError(409,"That time is no longer available or outside your scheduling rules. Refresh availability.");
  const a=await mutate(owner(req),s=>{
    const c=findContact(s,input.contactId),campaign=findCampaign(s,c.campaignId);
    if(!s.google)throw new HttpError(409,"Connect Google Calendar first.");
    if(!c.email)throw new HttpError(400,"Add the attendee's verified email first.");
    if(c.excluded)throw new HttpError(409,"This person is excluded.");
    const zone=timezone(s.profile.timezone);
    if(!schedulingAllowed(s,input.start.toISOString(),input.end.toISOString()))throw new HttpError(409,"Scheduling boundaries changed. Refresh availability.");
    if(input.intent!=="invitation"){
      const reply=latestReply(s,c.id);
      const a={id:id(),campaignId:campaign.id,campaignTitle:campaign.title,contactId:c.id,contactName:c.name,kind:"reply",channel:campaign.channel,
        subject:input.title,body:`Would ${offered.label} work for a ${rules(s).durationMinutes}-minute call? Please confirm the full date, time and timezone.`,
        status:"pending" as const,error:"Time proposal only. Approval sends a message, not an invitation.",createdAt:now(),scheduledAt:now(),
        metadata:JSON.stringify({offeredSlots:[offered],sourceReplyId:reply?.id,timezone:zone})};
      if(!reply)throw new HttpError(409,"Record the conversation's reply first.");
      s.actions.unshift(a);return a;
    }
    if(s.actions.some(a=>a.contactId===c.id&&a.kind==="calendar_event"&&!["rejected","failed"].includes(a.status)&&metadata(a).start===input.start.toISOString()))
      throw new HttpError(409,"An invitation for this person and time already exists. Review it instead of creating another.");
    const a={id:id(),campaignId:campaign.id,campaignTitle:campaign.title,contactId:c.id,contactName:c.name,kind:"calendar_event",channel:"calendar",subject:input.title,body:`Meeting with ${c.name}: ${input.title}`,status:"pending" as const,error:"Review and approve these exact meeting details before booking.",createdAt:now(),scheduledAt:now(),metadata:JSON.stringify({...input,origin:"manual",reviewed:false,timezone:zone})};
    s.actions.unshift(a);activity(s,"A meeting was proposed",c.name,"calendar");return a;
  });res.status(201).json(a);
});
orbitRouter.post("/documents/uploads",async(req,res)=>{
  const input=schemas.RequestDocumentUploadBody.parse(req.body);
  if(!["text/plain","application/pdf","application/vnd.openxmlformats-officedocument.wordprocessingml.document"].includes(input.contentType))throw new HttpError(400,"Upload a PDF, DOCX or plain text document.");
  if(!process.env.PRIVATE_OBJECT_DIR)throw new HttpError(503,"Document storage isn't available yet, so nothing was uploaded. Continue without a document or paste your background.");
  const uploadUrl=await storage.getObjectEntityUploadURL();
  const objectPath=storage.normalizeObjectEntityPath(uploadUrl);
  const document=await mutate(owner(req),s=>{
    if(s.documents.length>=10)throw new HttpError(409,"Remove a document before uploading another (maximum 10).");
    const d={...input,id:id(),objectPath,status:"awaiting_upload",extractedText:"",createdAt:now()};s.documents.unshift(d);return d;
  });
  res.status(201).json({document:schemas.ExtractDocumentResponse.parse(document),uploadUrl});
});
orbitRouter.post("/documents/:id/extract",async(req,res)=>{
  const uid=owner(req),did=param(req),s=await readState(uid),doc=s.documents.find(d=>d.id===did);
  if(!doc)throw new HttpError(404,"Document not found.");
  const file=await storage.getObjectEntityFile(doc.objectPath),[metadata]=await file.getMetadata();
  if(Number(metadata.size)>5242880||Number(metadata.size)!==doc.size)throw new HttpError(400,"Uploaded document size doesn't match, or exceeds 5 MB.");
  const [buffer]=await file.download();
  let text="";
  if(doc.contentType==="text/plain")text=buffer.toString("utf8");
  else if(doc.contentType==="application/pdf"){
    const parser=new PDFParse({data:new Uint8Array(buffer)});
    try{text=(await parser.getText()).text;}finally{await parser.destroy();}
  }else text=(await mammoth.extractRawText({buffer})).value;
  if(!text.trim())throw new HttpError(422,"No readable text found. Try a text-based PDF, DOCX or TXT file.");
  const result=await mutate(uid,t=>{
    const d=t.documents.find(d=>d.id===did);if(!d)throw new HttpError(404,"Document no longer exists.");
    d.status="ready";d.extractedText=text.slice(0,15000);delete d.profileSuggestion;activity(t,"Document text is ready for review",d.name,"document");return d;
  });
  res.json(schemas.ExtractDocumentResponse.parse(result));
});
orbitRouter.post("/documents/:id/profile",async(req,res)=>{
  const uid=owner(req),did=schemas.SuggestDocumentProfileParams.parse(req.params).id;
  const suggestion=await bounded(`document-profile:${uid}:${did}`,async()=>{
    const s=await readState(uid),doc=s.documents.find(d=>d.id===did);
    if(!doc)throw new HttpError(404,"Document not found.");
    if(doc.status!=="ready"||!doc.extractedText.trim())throw new HttpError(409,"Extract the document text before filling your profile.");
    if(doc.profileSuggestion)return doc.profileSuggestion;
    const result=await metered(uid,doc.extractedText.length+12000,0,()=>profileFromDocument(doc.extractedText));
    return mutate(uid,t=>{
      const current=t.documents.find(d=>d.id===did);
      if(!current)throw new HttpError(404,"Document no longer exists.");
      if(current.extractedText!==doc.extractedText)throw new HttpError(409,"This document changed while preparing your profile. Try again.");
      current.profileSuggestion=result;
      activity(t,"Profile details prepared from your document",doc.name,"profile");
      return result;
    });
  });
  res.json(schemas.SuggestDocumentProfileResponse.parse(suggestion));
});
orbitRouter.delete("/documents/:id",async(req,res)=>{
  const uid=owner(req),did=param(req),s=await readState(uid),doc=s.documents.find(d=>d.id===did);
  if(!doc)throw new HttpError(404,"Document not found.");
  try{const file=await storage.getObjectEntityFile(doc.objectPath);await file.delete({ignoreNotFound:true});}catch(e){if(doc.status!=="awaiting_upload")throw e;}
  await mutate(uid,t=>{t.documents=t.documents.filter(d=>d.id!==did);activity(t,"Document deleted",doc.name,"document");});res.sendStatus(204);
});
orbitRouter.post("/companion/pairing",async(req,res)=>{
  const code=randomBytes(5).toString("hex").slice(0,8).toUpperCase(),expiresAt=new Date(Date.now()+600000).toISOString();
  await mutate(owner(req),s=>{s.pairing={hash:hash(code),expiresAt,attempts:0};});
  res.status(201).json({code,expiresAt,downloadUrl:"/api/orbit/companion/download.zip"});
});
orbitRouter.delete("/companion/pairing",async(req,res)=>{
  await mutate(owner(req),s=>{delete s.device;delete s.pairing;delete s.linkedinImport;activity(s,"Browser companion revoked","Future actions cannot be claimed. Already dispatched actions may finish.","connection");});res.sendStatus(204);
});
export const orbitErrors:ErrorRequestHandler=(err,_req,res,_next)=>{
  if(err instanceof z.ZodError){res.status(400).json({error:err.issues.map(i=>`${i.path.join(".")}: ${i.message}`).join("; ")});return;}
  if(err instanceof HttpError){res.status(err.status).json({error:err.message});return;}
  logger.error({err},"Introkind request failed");
  res.status(502).json({error:"This operation could not be completed. No unverified delivery was marked as sent. Please try again."});
};
