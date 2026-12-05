import { pool } from "@workspace/db";
import { logger } from "../logger";
import { type State, type Reply, type Action, mutate, readState, canSend, findContact, activity, now, id, cancelContactQueue, suppressionKeys, HttpError } from "./store";
import { executeGoogle, inbox } from "./google";
import { research, draft } from "./ai";
import { latestReply, metadata, validateBooking } from "./calendar-safety";

export function ingestReply(s:State,reply:Reply) {
  if(reply.providerId&&s.replies.some(r=>r.providerId===reply.providerId))return false;
  s.replies.unshift(reply);
  const contact=findContact(s,reply.contactId);
  contact.status="replied";
  cancelContactQueue(s,contact.id,"Stopped because this person replied.");
  if(/\b(unsubscribe|remove me|do not contact|don't contact|stop emailing|not interested)\b/i.test(reply.body)) {
    contact.excluded=true;
    s.suppressed=[...new Set([...(s.suppressed||[]),...suppressionKeys(contact)])];
    for(const other of s.contacts)if(suppressionKeys(other).some(key=>s.suppressed!.includes(key))){
      other.excluded=true;cancelContactQueue(s,other.id,"This person opted out, including in another goal.");
    }
    activity(s,"Opt-out respected",`${contact.name} was excluded. All pending outreach was cancelled.`,"reply");
  } else activity(s,"A new reply arrived",contact.name,"reply");
  return true;
}
export async function syncMail(userId:string) {
  const s=await readState(userId);
  const replies=await inbox(s);
  await mutate(userId,t=>{
    for(const r of replies)ingestReply(t,r);
    if(t.google)t.google.lastSync=now();
  });
  return replies.length;
}
let busy=false;
const working=new Set<string>();
export async function runAgent(userId:string) {
  if(working.has(userId))return;
  working.add(userId);
  try {
    let s=await readState(userId);
    if(!s.profile.liveEnabled)return;
    if(!s.actions.some(a=>a.id===s.firstTestActionId&&a.status==="sent"))return;
    for(const campaign of s.campaigns.filter(c=>c.status==="active"&&c.strategyApproved&&c.mode==="auto")) {
      s=await readState(userId);
      if(!s.profile.liveEnabled)break;
      const current=s.campaigns.find(c=>c.id===campaign.id);
      if(!current||current.status!=="active"||current.mode!=="auto")continue;
      let contacts=s.contacts.filter(c=>c.campaignId===campaign.id);
      const recentResearch=s.activity.some(a=>a.kind===`research:${campaign.id}`&&Date.now()-Date.parse(a.createdAt)<86400000);
      if(contacts.length<campaign.targetCount&&!recentResearch) {
        await mutate(userId,t=>activity(t,"The agent started researching",campaign.title,`research:${campaign.id}`));
        const found=await research(s,campaign);
        await mutate(userId,t=>{
          const live=t.campaigns.find(c=>c.id===campaign.id);
          if(!live||live.status!=="active"||live.mode!=="auto"||!t.profile.liveEnabled)return;
            if(live.goal!==campaign.goal||live.audience!==campaign.audience)return;
          for(const p of found.slice(0,campaign.targetCount-contacts.length)) {
            if(!t.contacts.some(x=>x.name.toLowerCase()===p.name.toLowerCase()&&x.company.toLowerCase()===p.company.toLowerCase()))
              t.contacts.push({...p,id:id(),excluded:false,status:"new",createdAt:now()});
          }
          activity(t,"Contact research finished",`${found.length} source-backed results found.`,"research");
        });
        s=await readState(userId);contacts=s.contacts.filter(c=>c.campaignId===campaign.id);
      }
      for(const c of contacts.filter(c=>!c.excluded).slice(0,s.profile.dailyLimit)) {
        if(s.activity.some(a=>a.kind===`draft-error:${c.id}`&&Date.now()-Date.parse(a.createdAt)<86400000))continue;
        const actions=s.actions.filter(a=>a.contactId===c.id);
        const reply=latestReply(s,c.id);
        const repliedTo=reply&&actions.some(a=>a.kind==="reply"&&Date.parse(a.createdAt)>=Date.parse(reply.createdAt));
        let kind:string|undefined;
        if(reply&&!repliedTo)kind="reply";
        else if(!actions.length)kind=campaign.channel==="linkedin"?"connection_request":"email";
        else if(!reply&&!actions.some(a=>["pending","queued","running","uncertain","failed"].includes(a.status))) {
          const sent=actions.filter(a=>a.status==="sent").sort((a,b)=>Date.parse(b.completedAt||b.createdAt)-Date.parse(a.completedAt||a.createdAt));
          if(sent[0]&&Date.now()-Date.parse(sent[0].completedAt||sent[0].createdAt)>4*86400000&&actions.filter(a=>a.kind==="followup").length<s.profile.maxFollowups)kind="followup";
        }
        if(!kind)continue;
        try {
          const a=await draft(s,campaign,c,kind);
          await mutate(userId,t=>{
            const live=t.campaigns.find(x=>x.id===campaign.id);
            if(!live||live.status!=="active"||live.mode!=="auto"||!t.profile.liveEnabled)return;
            const current=t.contacts.find(x=>x.id===c.id);
            if(!current||current.excluded||["name","email","linkedinUrl","company","role"].some(key=>current[key as keyof typeof current]!==c[key as keyof typeof c])||live.goal!==campaign.goal)return;
            if(kind==="reply"&&t.actions.some(x=>x.contactId===c.id&&x.kind==="reply"&&Date.parse(x.createdAt)>=Date.parse(reply!.createdAt)))return;
            if(kind==="reply"&&(latestReply(t,c.id)?.id!==reply?.id||metadata(a).sourceReplyId!==reply?.id))return;
            if(kind!=="reply"&&t.actions.some(x=>x.contactId===c.id&&["pending","queued","running"].includes(x.status)))return;
            t.actions.unshift(a);activity(t,"The agent drafted outreach",c.name,"draft");
            const confirmed=metadata(a).confirmedSlot as {start:string;end:string}|null;
            if(kind==="reply"&&confirmed&&metadata(a).requiresReview===false&&c.email&&reply&&!t.actions.some(x=>x.kind==="calendar_event"&&metadata(x).sourceReplyId===reply.id)) {
              const title=`${t.profile.name} & ${c.name}`;
              const meeting:Action={
                id:id(),campaignId:campaign.id,campaignTitle:campaign.title,contactId:c.id,contactName:c.name,
                kind:"calendar_event",channel:"calendar",subject:title,body:`A conversation about ${campaign.goal}`,
                status:a.status==="queued"?"queued":"pending",error:"",createdAt:now(),scheduledAt:now(),
                metadata:JSON.stringify({start:confirmed.start,end:confirmed.end,title,sourceReplyId:reply.id,origin:"reply",timezone:t.profile.timezone}),
              };
              validateBooking(t,meeting);
              t.actions.unshift(meeting);
              activity(t,"A meeting time was agreed",`${c.name} accepted a previously offered calendar slot.`,"calendar");
            }
          });
        }catch(e){await mutate(userId,t=>activity(t,"A person needs your review",`${c.name}: ${e instanceof Error?e.message:"Draft failed"}`,`draft-error:${c.id}`));}
      }
    }
  }finally{working.delete(userId);}
}
async function tick() {
  if(busy)return;
  busy=true;
  try{
    const rows=await pool.query(`SELECT user_id FROM orbit_workspaces WHERE (payload->'profile'->>'liveEnabled')::boolean=true OR payload @> '{"actions":[{"status":"running"}]}'::jsonb`);
    for(const row of rows.rows) {
      const userId=row.user_id as string;
      let s=await readState(userId);
      if(s.profile.liveEnabled&&s.google&&(!s.google.lastSync||Date.now()-Date.parse(s.google.lastSync)>120000)) {
        try{await syncMail(userId);}catch(e){logger.warn({err:e},"Gmail sync failed");}
      }
      await mutate(userId,t=>{
        for(const a of t.actions)if(a.status==="running"&&a.leaseUntil&&Date.parse(a.leaseUntil)<Date.now()) {
          a.status="uncertain";a.error="Delivery was interrupted. Verify on the destination before confirming delivery or explicitly retrying. Never automatically resent.";
          activity(t,"Delivery needs verification",a.contactName,"warning");
        }
      });
      s=await readState(userId);
      if(!s.profile.liveEnabled)continue;
      const candidate=s.actions.find(a=>a.status==="queued"&&(a.channel==="email"||a.kind==="calendar_event")&&Date.parse(a.scheduledAt)<=Date.now());
      if(candidate) {
        const claimed=await mutate(userId,t=>{
          const a=t.actions.find(a=>a.id===candidate.id);
          if(!a||a.status!=="queued")return;
          try{canSend(t,a);if(a.kind==="calendar_event")validateBooking(t,a);}catch(e){
            if(a.kind==="calendar_event"){a.status="pending";a.error=e instanceof Error?e.message:"Review meeting details.";}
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
              beforeCalendarDispatch:async()=>{
                const current=await readState(userId),action=current.actions.find(a=>a.id===active.id);
                if(!action||action.status!=="running")throw new HttpError(409,"The meeting changed before dispatch. Review it again.");
                canSend(current,action);
                validateBooking(current,action);
                if(action.metadata!==active.metadata||findContact(current,action.contactId).email!==findContact(fresh,active.contactId).email)
                  throw new HttpError(409,"The meeting or attendee changed. Review it again.");
              },
            });
            await mutate(userId,t=>{
              const a=t.actions.find(a=>a.id===claimed.a.id);if(!a)return;
              a.status="sent";a.providerId=providerId;a.completedAt=now();a.error="";
              findContact(t,a.contactId).status=a.kind==="calendar_event"?"meeting_booked":"contacted";
              activity(t,a.kind==="calendar_event"?"A meeting was booked":"An email was sent",a.contactName,"sent");
            });
          }catch(e){
            await mutate(userId,t=>{const a=t.actions.find(a=>a.id===claimed.a.id);if(a){
              const blocked=e instanceof HttpError&&[400,409,429].includes(e.status);
              a.status=blocked?"pending":"uncertain";
              a.error=blocked?e.message:`Provider did not confirm delivery: ${e instanceof Error?e.message:"Unknown error"}. Check the destination before retrying.`;
            }});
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
