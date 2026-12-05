import { pool } from "@workspace/db";
import { logger } from "../logger";
import { type State, type Reply, type Action, mutate, readState, canSend, findContact, activity, now, id, cancelContactQueue, suppressionKeys, HttpError, BudgetExceeded, WorkDeferred } from "./store";
import { executeGoogle, inbox, lookupCalendarEvent } from "./google";
import { originalCalendarRequest } from "./calendar-reconciliation";
import { research, draft } from "./ai";
import { freshFirstDegree } from "./network";
import { latestReply, metadata, validateBooking } from "./calendar-safety";
import { evidenceStatus, notify, updateCall, reminders, rules, usage, syncRemaining, idleSyncInterval, nextUtcReset } from "./journey";

export function ingestReply(s:State,reply:Reply) {
  if(reply.providerId&&s.replies.some(r=>r.providerId===reply.providerId))return false;
  s.replies.unshift(reply);
  const contact=findContact(s,reply.contactId);
  const newest=latestReply(s,contact.id)?.id===reply.id;
  const optedOut=/\b(unsubscribe|remove me|(?:do not|don't) (?:contact|message|dm)|stop (?:emailing|messaging|contacting|dming)|not interested)\b/i.test(reply.body)||/^\s*(?:please\s+)?stop[.! ]*$/i.test(reply.body);
  if(newest)contact.status="replied";
  // Historical imports still stop cold outreach, but cannot invalidate a
  // response/invitation already prepared for a later message in this thread.
  cancelContactQueue(s,contact.id,"Stopped because this person replied.",a=>
    !["reply","calendar_event"].includes(a.kind)||(newest&&metadata(a).sourceReplyId!==reply.id));
  notify(s,`reply:${reply.id}`,optedOut?"Opt-out respected":!newest?"Earlier conversation history imported":findMode(s,contact.campaignId)==="manual"?"Your turn: a reply arrived":"A reply arrived",
    optedOut?`${contact.name}. All matching outreach stopped, including pending responses and invitations.`:
    `${contact.name}. Cold follow-ups stopped. ${!newest?"The response to the newer reply is unchanged.":findMode(s,contact.campaignId)==="manual"?"Introkind will prepare an editable draft; nothing is sent without approval.":"Routine scheduling continues inside your boundaries; exceptions need review."}`);
  if(optedOut) {
    contact.excluded=true;
    s.suppressed=[...new Set([...(s.suppressed||[]),...suppressionKeys(contact)])];
    for(const other of s.contacts)if(suppressionKeys(other).some(key=>s.suppressed!.includes(key))){
      other.excluded=true;cancelContactQueue(s,other.id,"This person opted out, including in another goal.");
    }
    activity(s,"Opt-out respected",`${contact.name} was excluded. All pending outreach was cancelled.`,"reply");
  } else activity(s,"A new reply arrived",contact.name,"reply");
  return true;
}
const findMode=(s:State,campaignId:string)=>s.campaigns.find(c=>c.id===campaignId)?.mode;
const handlesSource=(a:Action,replyId:string)=>metadata(a).sourceReplyId===replyId&&!(a.status==="rejected"&&a.cancelledBySystem);
export function deliveryFailed(s:State,a:Action,e:unknown){
  if(a.kind==="calendar_event"&&a.calendarRequest){
    a.status="uncertain";
    const goal=s.campaigns.find(c=>c.id===a.campaignId);if(goal)goal.status="paused";
    a.error="Google did not confirm this invitation. Introkind will check the exact event read-only; no second invitation will be sent.";
    notify(s,`delivery:${a.id}`,"Invitation needs verification",`${a.contactName}: ${a.error}`);
    return;
  }
  if(e instanceof BudgetExceeded||(e instanceof HttpError&&e.status===429)){
    a.status="queued";a.scheduledAt=e instanceof WorkDeferred?e.resumeAt:nextUtcReset();
    a.error=e.message;delete a.leaseUntil;delete a.leaseId;
    notify(s,`deferred-action:${a.id}:${usage(s).day}`,e instanceof BudgetExceeded?"Approved work is waiting for its budget":"Approved work will retry automatically",`${a.contactName}: ${e.message}`);
    return;
  }
  const blocked=e instanceof HttpError&&[400,409,429].includes(e.status);
  a.status=blocked?"pending":"uncertain";
  if(!blocked){const goal=s.campaigns.find(c=>c.id===a.campaignId);if(goal)goal.status="paused";}
  a.error=blocked?e.message:`Provider did not confirm delivery: ${e instanceof Error?e.message:"Unknown error"}. Check the destination before retrying.`;
  notify(s,`delivery:${a.id}`,"An action needs attention",`${a.contactName}: ${a.error}`);
}
export function syncDue(s:State,clock=Date.now()){
  if(!s.google)return false;
  if(s.syncRetryAfter)return Date.parse(s.syncRetryAfter)<=clock;
  return Boolean(s.syncCursor?.senders?.length)||!s.google.lastSync||clock-Date.parse(s.google.lastSync)>=idleSyncInterval(s);
}
export function syncFailed(s:State,e:unknown){
  if(e instanceof BudgetExceeded){
    s.syncRetryAfter=e.resumeAt;
    notify(s,`sync-budget:${usage(s).day}`,"Reply sync is waiting for its allowance",e.message);
    return;
  }
  if(e instanceof HttpError&&e.status===409)return;
  s.syncRetryAfter=new Date(Date.now()+3600000).toISOString();
  if(s.google)s.google.error="Gmail sync failed. Email work is paused; review permissions and reconnect or retry sync.";
  notify(s,"google-sync:"+usage(s).day,"Google needs attention","Reply sync failed. Email work is paused; check Connections and retry sync.");
}
const syncing=new Set<string>();
export async function syncMail(userId:string,request?:Parameters<typeof inbox>[1]) {
  if(syncing.has(userId))throw new HttpError(409,"Reply sync is already running.");
  syncing.add(userId);
  let count=0;
  try{
    // One listing or message per checkpoint, at most four provider operations
    // per pass. A process restart or exhausted allowance retains remaining IDs.
    for(let step=0;step<4;step++){
      const s=await readState(userId);
      if(!syncRemaining(s))throw new BudgetExceeded("sync",nextUtcReset());
      const result=await inbox(s,request);
      const saved=await mutate(userId,t=>{
        if(!t.google||t.google.encrypted!==s.google?.encrypted||t.google.email!==s.google?.email)return false;
        for(const r of result.replies){
          const original=s.contacts.find(c=>c.id===r.contactId),current=t.contacts.find(c=>c.id===r.contactId);
          if(current&&original&&original.email===current.email&&current.campaignId===original.campaignId&&ingestReply(t,r))count++;
        }
        t.syncCursor=result.cursor;
        t.syncRetryAfter=new Date(Date.now()+(result.hasMore?30000:idleSyncInterval(t))).toISOString();
        if(!syncRemaining(t))syncFailed(t,new BudgetExceeded("sync",nextUtcReset()));
        if(result.unmatched)notify(t,`unmatched:${result.cursor.after}`,"Email needs thread verification",`${result.unmatched} message(s) from known senders did not match one unique Introkind thread. Import into the correct conversation manually; no reply was generated from them.`);
        t.google.lastSync=now();delete t.google.error;
        return true;
      });
      if(!saved||!result.hasMore||!syncRemaining(await readState(userId)))break;
    }
    return count;
  }catch(e){
    if(e instanceof BudgetExceeded)await mutate(userId,t=>syncFailed(t,e));
    throw e;
  }finally{syncing.delete(userId);}
}
let busy=false;
const working=new Set<string>();
export async function reconcileBooking(userId:string,actionId:string,lookup=lookupCalendarEvent) {
  const claim=await mutate(userId,s=>{
    const a=s.actions.find(a=>a.id===actionId);
    if(!a||a.kind!=="calendar_event"||a.status!=="uncertain")return;
    if(a.calendarCheck&&Date.parse(a.calendarCheck.nextAt)>Date.now())return;
    a.calendarCheck={attempts:(a.calendarCheck?.attempts||0)+1,nextAt:new Date(Date.now()+3600000).toISOString()};
    try{originalCalendarRequest(s,a);}catch(e){
      a.error=e instanceof Error?e.message:"Inspect the original Google event manually.";
      notify(s,`calendar-review:${a.id}`,"Invitation still needs review",`${a.contactName}: ${a.error}`);return;
    }
    return {s,action:a,check:a.calendarCheck.nextAt,attempt:a.calendarCheck.attempts,identity:JSON.stringify(a.calendarRequest)};
  });
  if(!claim)return;
  try{
    const result=await lookup(claim.s,claim.action);
    await mutate(userId,s=>{
      const a=s.actions.find(a=>a.id===actionId);
      if(!a||a.status!=="uncertain"||a.calendarCheck?.nextAt!==claim.check||a.calendarCheck.attempts!==claim.attempt||
          JSON.stringify(a.calendarRequest)!==claim.identity)return;
      // Recheck the owner, account and original request after the external read.
      originalCalendarRequest(s,a);
      a.status="sent";a.providerId=result.providerId;a.providerAccount=a.calendarRequest!.account;
      a.completedAt=now();a.error="";delete a.leaseUntil;delete a.leaseId;
      a.metadata=JSON.stringify({...metadata(a),attendee:a.calendarRequest!.attendee,eventUrl:result.eventUrl,joinUrl:result.joinUrl});
      findContact(s,a.contactId).status="meeting_booked";
      updateCall(s,a);
      activity(s,"The original invitation was verified",`${a.contactName}. No invitation was resent; the goal remains paused.`,"calendar");
    });
  }catch(e){
    await mutate(userId,s=>{
      const a=s.actions.find(a=>a.id===actionId);
      if(!a||a.status!=="uncertain"||a.calendarCheck?.nextAt!==claim.check||a.calendarCheck.attempts!==claim.attempt)return;
      a.error=`Invitation remains uncertain: ${e instanceof Error?e.message:"Google lookup failed"}. Inspect the original Google calendar; do not create another invitation. Outreach stays paused.${claim.attempt>=6?" Automatic checks stopped after six attempts. Check original event allows another hourly read-only check.":""}`;
      notify(s,`calendar-review:${a.id}`,"Invitation still needs review",`${a.contactName}: ${a.error}`);
    });
  }
}
async function refreshCalls(userId:string,s:State){
  for(const call of (s.calls||[]).filter(c=>c.status==="conference_pending"&&Date.parse(c.end)>Date.now()).slice(0,2)){
    if(s.activity.some(a=>a.kind===`conference:${call.id}`&&Date.now()-Date.parse(a.createdAt)<3600000))continue;
    await mutate(userId,t=>activity(t,"Checking conference status",call.contactName,`conference:${call.id}`));
    try{
      const original=s.actions.find(a=>a.id===call.id);
      if(!original?.calendarRequest)continue; // Legacy calls lack verifiable dispatch identity.
      const links=await lookupCalendarEvent(s,original);
      if(links.joinUrl)await mutate(userId,t=>{const a=t.actions.find(a=>a.id===call.id);if(a&&a.status==="sent"){originalCalendarRequest(t,a);a.metadata=JSON.stringify({...metadata(a),...links});updateCall(t,a);notify(t,`conference-ready:${call.id}`,"Your meeting link is ready",`${call.contactName} · ${call.start}`,links.joinUrl);}});
    }catch(e){logger.warn({err:e},"Conference status unavailable");}
  }
}
export async function runAgent(userId:string,services={research,draft}) {
  if(working.has(userId))return;
  working.add(userId);
  try {
    let s=await readState(userId);
     if(s.agentRetryAfter&&Date.parse(s.agentRetryAfter)>Date.now())return;
     const canAuto=s.profile.liveEnabled&&rules(s).approved&&s.actions.some(a=>a.id===s.firstTestActionId&&a.status==="sent");
     let drafts=0;
     for(const campaign of s.campaigns.filter(c=>c.status==="active"&&c.strategyApproved)) {
      s=await readState(userId);
      const current=s.campaigns.find(c=>c.id===campaign.id);
       if(!current||current.status!=="active")continue;
      const channelCanAuto = canAuto && (current.channel !== "instagram" || Boolean(s.instagramFirstSendConfirmed && rules(s).instagram));
      let contacts=s.contacts.filter(c=>c.campaignId===campaign.id);
      const recentResearch=s.activity.some(a=>a.kind===`research:${campaign.id}`&&Date.now()-Date.parse(a.createdAt)<86400000);
       if(channelCanAuto&&current.mode==="auto"&&contacts.length<campaign.targetCount&&!recentResearch) {
        await mutate(userId,t=>activity(t,"The agent started researching",campaign.title,`research:${campaign.id}`));
         const found=await services.research(s,campaign);
        await mutate(userId,t=>{
          const live=t.campaigns.find(c=>c.id===campaign.id);
          if(!live||live.status!=="active"||live.mode!=="auto"||!t.profile.liveEnabled)return;
            if(live.goal!==campaign.goal||live.audience!==campaign.audience)return;
          for(const p of found.slice(0,campaign.targetCount-contacts.length)) {
            if(!t.contacts.some(x=>x.name.toLowerCase()===p.name.toLowerCase()&&x.company.toLowerCase()===p.company.toLowerCase()))
              t.contacts.push({...p,id:id(),excluded:false,status:"new",createdAt:now()});
          }
           activity(t,"Contact research finished",`${found.length} candidates found; current evidence and contactability require owner verification.`,"research");
           if(found.length)notify(t,`research:${campaign.id}:${new Date().toISOString().slice(0,10)}`,"Review new target evidence","Research candidates are blocked from automatic outreach until identity, role, fit and exact contact details are verified.");
        });
        s=await readState(userId);contacts=s.contacts.filter(c=>c.campaignId===campaign.id);
      }
      for(const c of contacts.filter(c=>!c.excluded).slice(0,s.profile.dailyLimit)) {
         if(drafts>=3)return;
        if(s.activity.some(a=>a.kind===`draft-error:${c.id}`&&Date.now()-Date.parse(a.createdAt)<86400000))continue;
        const actions=s.actions.filter(a=>a.contactId===c.id);
        const reply=latestReply(s,c.id);
         const repliedTo=reply&&actions.some(a=>a.kind==="reply"&&handlesSource(a,reply.id));
        let kind:string|undefined;
         if(reply&&!repliedTo&&!actions.some(a=>["running","uncertain"].includes(a.status)))kind="reply";
         else if(channelCanAuto&&current.mode==="auto"&&!actions.length)kind=campaign.channel==="linkedin"?(freshFirstDegree(s,c.linkedinUrl)?"linkedin_message":"connection_request"):campaign.channel==="instagram"?"instagram_message":"email";
        else if(!reply&&!actions.some(a=>["pending","queued","running","uncertain","failed"].includes(a.status))) {
          const sent=actions.filter(a=>a.status==="sent").sort((a,b)=>Date.parse(b.completedAt||b.createdAt)-Date.parse(a.completedAt||a.createdAt));
          if(sent[0]&&Date.now()-Date.parse(sent[0].completedAt||sent[0].createdAt)>4*86400000&&actions.filter(a=>a.kind==="followup").length<s.profile.maxFollowups)kind="followup";
        }
         if(!kind||(!reply&&(!channelCanAuto||current.mode!=="auto")))continue;
         if(!reply&&evidenceStatus(s,c)!=="verified_by_owner"){
           await mutate(userId,t=>notify(t,`evidence:${c.id}`,"A target needs verification",`${c.name}: verify the current role, source, relevance and exact contact. Automatic outreach is blocked.`));
           continue;
         }
        try {
           drafts++;
           const a=await services.draft(s,campaign,c,kind);
          await mutate(userId,t=>{
            const live=t.campaigns.find(x=>x.id===campaign.id);
             if(!live||live.status!=="active")return;
             if(live.mode!=="auto"||!t.profile.liveEnabled||!rules(t).approved)a.status="pending";
            const current=t.contacts.find(x=>x.id===c.id);
            if(!current||current.excluded||["name","email","linkedinUrl","instagramUrl","instagramHandle","company","role"].some(key=>current[key as keyof typeof current]!==c[key as keyof typeof c])||live.goal!==campaign.goal)return;
             if(kind==="reply"&&t.actions.some(x=>x.contactId===c.id&&x.kind==="reply"&&handlesSource(x,reply!.id)))return;
            if(kind==="reply"&&(latestReply(t,c.id)?.id!==reply?.id||metadata(a).sourceReplyId!==reply?.id))return;
            if(kind!=="reply"&&t.actions.some(x=>x.contactId===c.id&&["pending","queued","running"].includes(x.status)))return;
            t.actions.unshift(a);activity(t,"The agent drafted outreach",c.name,"draft");
             if(a.status==="pending")notify(t,`draft:${a.id}`,live.mode==="manual"?"Your reply draft is ready":"A conversation needs your review",`${c.name}: edit and approve in Approvals. Nothing has been sent.`);
            const confirmed=metadata(a).confirmedSlot as {start:string;end:string}|null;
            if(kind==="reply"&&confirmed&&metadata(a).requiresReview===false&&c.email&&reply&&!t.actions.some(x=>x.kind==="calendar_event"&&handlesSource(x,reply.id))) {
              const title=`${t.profile.name} & ${c.name}`;
              const meeting:Action={
                id:id(),campaignId:campaign.id,campaignTitle:campaign.title,contactId:c.id,contactName:c.name,
                kind:"calendar_event",channel:"calendar",subject:title,body:`A conversation about ${campaign.goal}`,
                 status:a.status==="queued"&&rules(t).scheduling?"queued":"pending",error:"",createdAt:now(),scheduledAt:now(),
                metadata:JSON.stringify({start:confirmed.start,end:confirmed.end,title,sourceReplyId:reply.id,origin:"reply",timezone:t.profile.timezone}),
              };
              validateBooking(t,meeting);
              t.actions.unshift(meeting);
              activity(t,"A meeting time was agreed",`${c.name} accepted a previously offered calendar slot.`,"calendar");
            }
          });
         }catch(e){
           if(e instanceof BudgetExceeded)throw e;
           await mutate(userId,t=>{activity(t,"A person needs your review",`${c.name}: ${e instanceof Error?e.message:"Draft failed"}`,`draft-error:${c.id}`);notify(t,`draft-error:${c.id}:${new Date().toISOString().slice(0,10)}`,"Draft preparation needs help",`${c.name}: ${e instanceof Error?e.message:"Draft failed"}`);});
         }
      }
    }
  }catch(e){
    if(e instanceof BudgetExceeded){
      await mutate(userId,t=>{t.agentRetryAfter=e.resumeAt;notify(t,`agent-budget:${usage(t).day}`,"The agent is waiting for its budget",e.message);});
      return;
    }
    throw e;
  }finally{working.delete(userId);}
}
async function tick() {
  if(busy)return;
  busy=true;
  try{
     const rows=await pool.query(`SELECT user_id FROM orbit_workspaces WHERE payload ? 'google' OR payload ? 'calls' OR jsonb_array_length(payload->'replies')>0 OR (payload->'profile'->>'liveEnabled')::boolean=true OR payload @> '{"actions":[{"status":"running"}]}'::jsonb`);
    for(const row of rows.rows) {
      const userId=row.user_id as string;
      let s=await readState(userId);
       if(syncDue(s)) {
         try{await syncMail(userId);}catch(e){logger.warn({err:e},"Gmail sync paused");await mutate(userId,t=>syncFailed(t,e));}
      }
      await mutate(userId,t=>{
         reminders(t);
         if(t.device&&Date.now()-Date.parse(t.device.lastSeen)>90000&&t.actions.some(a=>["linkedin","instagram"].includes(a.channel)&&["queued","running"].includes(a.status)))
           notify(t,`offline:${t.device.lastSeen}`,"Browser companion is offline","LinkedIn or Instagram work is waiting. Open Chrome and start the companion; check interrupted actions before retrying.");
        for(const a of t.actions)if(a.status==="running"&&a.leaseUntil&&Date.parse(a.leaseUntil)<Date.now()) {
          a.status="uncertain";a.error="Delivery was interrupted. Verify on the destination before confirming delivery or explicitly retrying. Never automatically resent.";
           const goal=t.campaigns.find(c=>c.id===a.campaignId);if(goal)goal.status="paused";
          activity(t,"Delivery needs verification",a.contactName,"warning");
           notify(t,`uncertain:${a.id}`,"Delivery needs verification",`${a.contactName}: check the provider before retrying; Introkind will not resend automatically.`);
        }
      });
      s=await readState(userId);
       for(const a of s.actions.filter(a=>a.kind==="calendar_event"&&a.status==="uncertain"&&a.calendarRequest&&
         (a.calendarCheck?.attempts||0)<6&&(!a.calendarCheck||Date.parse(a.calendarCheck.nextAt)<=Date.now())).slice(0,2))
         await reconcileBooking(userId,a.id);
       s=await readState(userId);
       if(s.google&&!s.google.error)await refreshCalls(userId,s);
       if(!s.profile.liveEnabled){await runAgent(userId);continue;}
      const candidate=s.actions.find(a=>a.status==="queued"&&(a.channel==="email"||a.kind==="calendar_event")&&Date.parse(a.scheduledAt)<=Date.now());
      if(candidate) {
        const claimed=await mutate(userId,t=>{
          const a=t.actions.find(a=>a.id===candidate.id);
          if(!a||a.status!=="queued")return;
          try{canSend(t,a);if(a.kind==="calendar_event")validateBooking(t,a);}catch(e){
             if(e instanceof HttpError&&e.status===429){deliveryFailed(t,a,e);return;}
             a.status="pending";a.error=e instanceof Error?e.message:"Review action details.";
             notify(t,`blocked:${a.id}`,"Work is waiting for your review",`${a.contactName}: ${a.error}`);
            return;
          }
          if(!t.google)return;
          a.status="running";a.leaseUntil=new Date(Date.now()+120000).toISOString();a.completedAt=now();
          return {a,contact:findContact(t,a.contactId)};
        });
        if(claimed) {
          try{
            // Re-read after claiming: a pause/revocation cancels work before provider dispatch.
            const fresh=await readState(userId);
            const active=fresh.actions.find(a=>a.id===claimed.a.id);
            if(!active||active.status!=="running"||!fresh.profile.liveEnabled||fresh.campaigns.find(c=>c.id===active.campaignId)?.status!=="active") {
              await mutate(userId,t=>{const a=t.actions.find(a=>a.id===claimed.a.id);if(a&&a.status==="running"){a.status="queued";a.error="Paused before dispatch.";}});continue;
            }
            active.status="queued";
            try{canSend(fresh,active);}finally{active.status="running";}
             const providerId=await executeGoogle(fresh,active,findContact(fresh,active.contactId),{
              beforeMessageDispatch:async()=>{
                const current=await readState(userId),action=current.actions.find(a=>a.id===active.id);
                if(!action||action.status!=="running")throw new HttpError(409,"The message changed before dispatch.");
                canSend(current,action);
                if(action.body!==active.body||action.metadata!==active.metadata||current.google?.encrypted!==fresh.google?.encrypted||findContact(current,action.contactId).email!==findContact(fresh,active.contactId).email)
                  throw new HttpError(409,"The message, recipient or connected account changed before dispatch.");
              },
              beforeCalendarDispatch:async(identity)=>{
                const current=await readState(userId),action=current.actions.find(a=>a.id===active.id);
                if(!action||action.status!=="running")throw new HttpError(409,"The meeting changed before dispatch. Review it again.");
                canSend(current,action);
                validateBooking(current,action);
                if(action.metadata!==active.metadata||current.google?.encrypted!==fresh.google?.encrypted||current.google?.email!==fresh.google?.email||findContact(current,action.contactId).email!==findContact(fresh,active.contactId).email)
                  throw new HttpError(409,"The meeting or attendee changed. Review it again.");
                await mutate(userId,t=>{
                  const a=t.actions.find(a=>a.id===active.id);
                  if(!a||a.status!=="running"||a.calendarRequest)throw new HttpError(409,"The invitation already dispatched or changed.");
                  canSend(t,a);validateBooking(t,a);
                  a.calendarRequest=identity;
                  // The transaction is the final authorization boundary; persist
                  // identity before the write so lost responses can be recovered.
                  originalCalendarRequest(t,a);
                });
              },
            });
            await mutate(userId,t=>{
              const a=t.actions.find(a=>a.id===claimed.a.id);if(!a)return;
               if(a.kind==="calendar_event"){
                 if(a.status!=="running")throw new HttpError(409,"The invitation changed while Google was responding.");
                 originalCalendarRequest(t,a);
               }
              a.status="sent";a.providerId=providerId;a.completedAt=now();a.error="";
               a.threadId=active.threadId;
               a.providerAccount=active.providerAccount;
               if(a.kind==="calendar_event")a.metadata=active.metadata;
              findContact(t,a.contactId).status=a.kind==="calendar_event"?"meeting_booked":"contacted";
              activity(t,a.kind==="calendar_event"?"A meeting was booked":"An email was sent",a.contactName,"sent");
               updateCall(t,a);
            });
          }catch(e){
            await mutate(userId,t=>{const a=t.actions.find(a=>a.id===claimed.a.id);if(a)deliveryFailed(t,a,e);});
          }
        }
      }
      try{await runAgent(userId);}catch(e){logger.warn({err:e},"Agent planning failed");await mutate(userId,t=>activity(t,"The agent needs attention","Research or drafting failed. No unverified outreach was sent.","warning"));}
    }
  }catch(e){logger.error({err:e},"Networking worker failed");}finally{busy=false;}
}
export function startWorker() {
  const timer=setInterval(()=>void tick(),30000);timer.unref();
  logger.info("Networking queue worker enabled (live actions require explicit user opt-in)");
}
