import { Router, type Request } from "express";
import { randomBytes, timingSafeEqual } from "node:crypto";
import { join } from "node:path";
import { ZipArchive } from "archiver";
import { z } from "zod/v4";
import { CompleteCompanionProfileImportBody } from "@workspace/api-zod";
import { CompleteCompanionNetworkReadBody } from "@workspace/api-zod";
import { pendingNetworkRead, networkReadView, completeNetworkRead } from "../lib/orbit/network";
import { pendingProfileImport, profileImportView, completeProfileImport } from "../lib/orbit/linkedin-profile";
import { pool } from "@workspace/db";
import { hash } from "../lib/orbit/google";
import { mutate, readState, ownerByDevice, findAction, findContact, HttpError, activity, now, id, confirmInstagramFirstSend } from "../lib/orbit/store";
import { ingestReply, deliveryFailed } from "../lib/orbit/worker";
import { notify, rules } from "../lib/orbit/journey";
import { claimBrowserAction, authorizeBrowserAction } from "../lib/orbit/browser-work";
import { claimInstagramScan, authorizeInstagramScan, ingestInstagramScan, instagramScanResult, instagramProofSchema, saveInstagramProof } from "../lib/orbit/instagram-sync";

export const companionRouter=Router();
const recent=new Map<string,{count:number;until:number}>();
const scans=new Map<string,number>();
async function device(req:Request) {
  const raw=req.get("authorization");
  if(!raw?.startsWith("Bearer ")||raw.length>300)throw new HttpError(401,"Pair this companion first.");
  const digest=hash(raw.slice(7)),uid=await ownerByDevice(digest);
  if(!uid)throw new HttpError(401,"Companion access was revoked. Pair again.");
  return {uid,digest};
}
function checkDevice(s:{device?:{hash:string}},digest:string) {
  if(!s.device||!timingSafeEqual(Buffer.from(s.device.hash),Buffer.from(digest)))throw new HttpError(401,"Companion access revoked.");
}
companionRouter.get("/download.zip",(_req,res,next)=>{
  res.attachment("introkind-companion.zip");
  const archive=new ZipArchive({zlib:{level:9}});
  archive.on("error",next);archive.pipe(res);
  // Resolve correctly in both tsx dev and bundled deployment.
  const root=process.cwd().endsWith("api-server")?process.cwd():join(process.cwd(),"artifacts/api-server");
  archive.glob("**/*",{cwd:join(root,"companion"),ignore:["**/*.test.js"]});
  void archive.finalize();
});
companionRouter.post("/pair",async(req,res)=>{
  const ip=req.ip||"unknown",current=recent.get(ip);
  const limit=current&&current.until>Date.now()?current:{count:0,until:Date.now()+60000};
  limit.count++;recent.set(ip,limit);
  if(recent.size>1000)for(const [key,val]of recent)if(val.until<Date.now())recent.delete(key);
  if(limit.count>10)throw new HttpError(429,"Too many pairing attempts. Wait a minute.");
  const {code}=z.object({code:z.string().regex(/^[A-F0-9]{8}$/i)}).parse(req.body);
  const codeHash=hash(code.toUpperCase());
  const r=await pool.query("SELECT user_id FROM orbit_workspaces WHERE payload->'pairing'->>'hash'=$1 LIMIT 1",[codeHash]);
  const uid=r.rows[0]?.user_id as string|undefined;
  if(!uid)throw new HttpError(400,"Invalid or expired pairing code.");
  const token=randomBytes(32).toString("base64url");
  await mutate(uid,s=>{
    if(!s.pairing||s.pairing.hash!==codeHash||Date.parse(s.pairing.expiresAt)<Date.now())throw new HttpError(400,"Invalid or expired pairing code.");
    delete s.pairing;s.device={hash:hash(token),lastSeen:now(),pairedAt:now()};
    // Explicit re-pairing clears a stopped scan; never discard saved reply IDs.
    if(s.instagramSync){delete s.instagramSync.error;delete s.instagramSync.lease;}
    activity(s,"Your browser companion was paired","No LinkedIn or Instagram password or cookies were shared.","connection");
  });res.json({token});
});
companionRouter.post("/poll",async(req,res)=>{
  const {uid,digest}=await device(req);
  // Old companions poll without a capability list and must never receive Instagram work.
   const {channels,instagramReplies} = z.object({channels:z.array(z.enum(["linkedin","instagram"])).max(2).default(["linkedin"]),instagramReplies:z.literal(1).optional()}).parse(req.body || {});
  const result=await mutate(uid,s=>{
    checkDevice(s,digest);s.device!.lastSeen=now();
    if(!s.profile.liveEnabled)return {action:null,reason:"Live sending is off."};
    if(s.actions.some(a=>a.status==="running"&&["linkedin","instagram"].includes(a.channel)))return {action:null,reason:"Waiting for the current action."};
    for(const a of s.actions.filter(a=>a.status==="queued"&&channels.some(c=>c===a.channel)&&Date.parse(a.scheduledAt)<=Date.now())) {
      try{return {action:claimBrowserAction(s,a,digest),reason:"Action claimed."};}
      catch(e){if(e instanceof HttpError&&e.status===429){deliveryFailed(s,a,e);continue;}a.status="pending";a.error=e instanceof Error?e.message:"Review before sending.";notify(s,`blocked:${a.id}`,"Browser work needs review",a.error);continue;}
    }
    return {action:null,reason:"No approved action ready for the permitted browser channels."};
  });
  if(!result.action&&instagramReplies===1&&channels.includes("instagram")){
    const scan=await mutate(uid,s=>{
      checkDevice(s,digest);
      try{return claimInstagramScan(s,digest);}catch(e){
        // Budget/pause is resumable and must not be reported as a broken connection.
        if(e instanceof HttpError)return;
        throw e;
      }
    });
    if(scan){res.json({...result,scan});return;}
  }
  if(!result.action&&Date.now()-(scans.get(uid)||0)>180000) {
    const s=await readState(uid);
    if(channels.includes("linkedin")&&s.profile.liveEnabled&&rules(s).approved&&rules(s).linkedin&&s.device?.hash===digest) {
      const contacts=s.contacts.filter(c=>!c.excluded&&c.linkedinUrl&&s.actions.some(a=>a.contactId===c.id&&a.channel==="linkedin"&&a.status==="sent")&&s.campaigns.some(p=>p.id===c.campaignId&&p.status==="active"));
      if(contacts.length){
        const index=Math.floor(Date.now()/180000)%contacts.length,contact=contacts[index];
        scans.set(uid,Date.now());
        res.json({...result,scan:{contactId:contact.id,linkedinUrl:contact.linkedinUrl,contactName:contact.name}});return;
      }
    }
  }
  res.json(result);
});
companionRouter.post("/profile-import/request",async(req,res):Promise<void>=>{
  const {uid,digest}=await device(req);
  res.json(await mutate(uid,s=>{
    pendingProfileImport(s,digest);
    s.device!.lastSeen=now();
    return profileImportView(s);
  }));
});
companionRouter.post("/network/request",async(req,res):Promise<void>=>{
  const {uid,digest}=await device(req);
  res.json(await mutate(uid,s=>{
    pendingNetworkRead(s,digest);s.device!.lastSeen=now();
    return networkReadView(s);
  }));
});
companionRouter.post("/network/result",async(req,res):Promise<void>=>{
  const {uid,digest}=await device(req),input=CompleteCompanionNetworkReadBody.parse(req.body);
  res.json(await mutate(uid,s=>{
    const result=completeNetworkRead(s,digest,input);
    activity(s,result.status==="complete"?"Read-only network observations saved":"Network read needs review",result.detail,"connection");
    return result;
  }));
});
companionRouter.post("/profile-import/result",async(req,res):Promise<void>=>{
  const {uid,digest}=await device(req);
  const input=CompleteCompanionProfileImportBody.parse(req.body);
  res.json(await mutate(uid,s=>{
    const result=completeProfileImport(s,digest,input);
    if(input.status==="ready")activity(s,"LinkedIn profile details imported","Read-only import ready for review. Live sending and outreach permissions were not changed.","profile");
    return result;
  }));
});
companionRouter.post("/authorize/:id",async(req,res)=>{
  const {uid,digest}=await device(req),{leaseId}=z.object({leaseId:z.string()}).parse(req.body);
  const allowed=await mutate(uid,s=>{
    checkDevice(s,digest);const a=findAction(s,String(req.params.id));
    try{authorizeBrowserAction(s,a.id,leaseId,digest);}catch(e){
      if(e instanceof HttpError&&e.status===429){deliveryFailed(s,a,e);return false;}
      throw e;
    }
    return true;
  });
  if(!allowed){res.status(429).json({error:"Daily allowance reached. This unsent approved action remains queued until the UTC reset."});return;}
  res.json({authorized:true});
});
companionRouter.post("/result/:id",async(req,res)=>{
  const {uid,digest}=await device(req);
   const input=z.object({leaseId:z.string(),status:z.enum(["sent","failed","uncertain"]),detail:z.string().max(2000),proof:instagramProofSchema.optional()}).parse(req.body);
  await mutate(uid,s=>{
    checkDevice(s,digest);const a=findAction(s,String(req.params.id));
    if(a.status!=="running"||a.leaseId!==input.leaseId)throw new HttpError(409,"This action no longer belongs to this execution.");
    if(input.status==="sent"&&!a.dispatchAuthorizedAt)throw new HttpError(409,"This send was not authorized.");
    a.status=input.status;a.error=input.status==="sent"?"":input.detail;a.completedAt=now();
    if(input.status==="uncertain"){const goal=s.campaigns.find(c=>c.id===a.campaignId);if(goal)goal.status="paused";}
    if(input.status==="sent"){findContact(s,a.contactId).status=a.kind==="connection_request"?"connection_requested":"contacted";confirmInstagramFirstSend(s,a);if(a.channel==="instagram")saveInstagramProof(s,a,input.proof);}
    const platform=a.channel==="instagram"?"Instagram":"LinkedIn";
    activity(s,input.status==="sent"?`${platform} confirmed the action`:`${platform} action needs attention`,`${a.contactName}: ${input.detail}`,input.status==="sent"?"sent":"warning");
    if(input.status!=="sent")notify(s,`${a.channel}:${a.id}`,`${platform} needs attention`,`${a.contactName}: ${input.detail}. Check the destination; uncertain actions are never retried automatically.`);
    if(/verification|captcha|restriction|checkpoint|account|login|sign.in/i.test(input.detail)&&input.status!=="sent"){
      s.profile.liveEnabled=false;
      for(const c of s.campaigns)if(c.status==="active")c.status="paused";
      activity(s,"Live sending was stopped","Resolve the platform prompt yourself, then review before re-enabling.","pause");
    }
  });res.json({ok:true});
});
companionRouter.post("/instagram/authorize-scan",async(req,res)=>{
  const {uid,digest}=await device(req),{leaseId}=z.object({leaseId:z.string()}).parse(req.body);
  await mutate(uid,s=>{checkDevice(s,digest);authorizeInstagramScan(s,digest,leaseId);});
  res.json({authorized:true});
});
companionRouter.post("/instagram/replies",async(req,res)=>{
  const {uid,digest}=await device(req),input=instagramScanResult.parse(req.body);
  const result=await mutate(uid,s=>{
    checkDevice(s,digest);
    const ours=s.instagramSync?.lease?.id===input.leaseId&&s.instagramSync.lease.device===digest;
    try{return {count:ingestInstagramScan(s,digest,input)};}catch(e){
      if(!(e instanceof HttpError))throw e;
      if(ours&&s.instagramSync){
        s.instagramSync.lastCheck=now();s.instagramSync.error=e.message;delete s.instagramSync.lease;
      }
      return {error:e.message,status:e.status};
    }
  });
  if(result.error){res.status(result.status||409).json({error:result.error});return;}
  res.json({ok:true,count:result.count});
});
companionRouter.post("/reply",async(req,res)=>{
  const {uid,digest}=await device(req);
  const input=z.object({contactId:z.string(),body:z.string().min(1).max(15000)}).parse(req.body);
  await mutate(uid,s=>{
    checkDevice(s,digest);const c=findContact(s,input.contactId);
    if(s.contacts.filter(other=>other.linkedinUrl===c.linkedinUrl&&s.actions.some(a=>a.contactId===other.id&&a.channel==="linkedin"&&a.status==="sent")).length!==1)
      throw new HttpError(409,"This LinkedIn identity has parallel goal conversations. Import the reply into the correct goal manually; automatic matching is paused.");
    if(!s.actions.some(a=>a.contactId===c.id&&a.channel==="linkedin"&&a.status==="sent"))throw new HttpError(409,"No prior LinkedIn outreach exists for this contact.");
    ingestReply(s,{id:id(),contactId:c.id,contactName:c.name,body:input.body,channel:"linkedin",createdAt:now(),providerId:`linkedin:${hash(`${c.id}:${input.body}`)}`});
  });res.json({ok:true});
});
