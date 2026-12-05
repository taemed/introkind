import {linkedinTask} from "./linkedin.js";
import {instagramTask} from "./instagram.js";
let processing=false;
async function api(path,body){
  const s=await chrome.storage.local.get(["origin","token"]);
  if(!s.origin||!s.token)throw new Error("Pair the companion first.");
  const r=await fetch(`${s.origin}/api/orbit/companion${path}`,{method:"POST",credentials:"omit",headers:{"Content-Type":"application/json",Authorization:`Bearer ${s.token}`},body:JSON.stringify(body||{}),signal:AbortSignal.timeout(30000)});
  let result;try{result=await r.json();}catch{throw new Error(`Introkind returned ${r.status}. No delivery was assumed.`);}
  if(!r.ok)throw new Error(result.error||`Request failed (${r.status}).`);return result;
}
async function ready(tabId){
  for(let n=0;n<60;n++){const tab=await chrome.tabs.get(tabId);if(tab.status==="complete")return;await new Promise(r=>setTimeout(r,500));}
  throw new Error("The platform did not finish loading.");
}
async function inject(tabId,task,stage){
  if(task.channel&&!["linkedin","instagram"].includes(task.channel))throw new Error("Unsupported companion channel.");
  const result=await chrome.scripting.executeScript({target:{tabId},func:task.channel==="instagram"?instagramTask:linkedinTask,args:[task,stage]});
  if(!result[0]?.result)throw new Error("Could not inspect the platform. No delivery was assumed.");
  return result[0].result;
}
async function tick(){
  if(processing)return;processing=true;
  let job,tabId;
  try{
    const s=await chrome.storage.local.get(["running","current","scanCurrent","token"]);
    if(!s.running||!s.token)return;
    if(s.current){
      // A service-worker interruption never causes replay of the original send.
      await api(`/result/${s.current.id}`,{leaseId:s.current.leaseId,status:"uncertain",detail:"The browser companion restarted during delivery. Verify the destination before retrying."}).catch(()=>{});
      await chrome.storage.local.remove("current");
      await chrome.storage.local.set({running:false,status:"Interrupted delivery needs your review in Introkind."});return;
    }
    if(s.scanCurrent){
      await api("/instagram/replies",{leaseId:s.scanCurrent.leaseId,status:"failed",detail:"Instagram scan interrupted. Nothing was imported; review and re-pair before resuming."}).catch(()=>{});
      await chrome.storage.local.remove("scanCurrent");
      await chrome.storage.local.set({running:false,status:"Interrupted Instagram scan needs review. Re-pair to resume."});return;
    }
    const instagramAllowed=await chrome.permissions.contains({origins:["https://www.instagram.com/*"]});
    const next=await api("/poll",{channels:["linkedin",...(instagramAllowed?["instagram"]:[])],instagramReplies:1});
    if(!next.action&&!next.scan){await chrome.storage.local.set({status:next.reason||"Waiting for an approved action."});return;}
    if(next.scan){
      const scan=next.scan;
      const instagram=scan.channel==="instagram";
      if(instagram&&(!await chrome.permissions.contains({origins:["https://www.instagram.com/*"]})||!(await chrome.storage.local.get("running")).running))throw new Error("Instagram scanning paused or site access revoked.");
      const target=instagram?`https://www.instagram.com/direct/t/${scan.proof?.thread}/`:scan.linkedinUrl;
      if(instagram&&!/^https:\/\/www\.instagram\.com\/direct\/t\/[a-zA-Z0-9_-]{1,100}\/$/.test(target))throw new Error("Invalid Instagram scan conversation.");
      const tab=await chrome.tabs.create({url:target,active:instagram});tabId=tab.id;
      if(instagram)await chrome.storage.local.set({scanCurrent:{leaseId:scan.leaseId},status:"Checking one verified Instagram conversation."});
      await ready(tabId);
      if(instagram&&(!await chrome.permissions.contains({origins:["https://www.instagram.com/*"]})||!(await chrome.storage.local.get("running")).running))throw new Error("Instagram scanning paused or site access revoked.");
      if(instagram){
        await api("/instagram/authorize-scan",{leaseId:scan.leaseId});
        if(!await chrome.permissions.contains({origins:["https://www.instagram.com/*"]})||!(await chrome.storage.local.get("running")).running)throw new Error("Instagram scanning paused or site access revoked.");
      }
      const result=await inject(tabId,scan,"scan");
      if(instagram){
        if(!await chrome.permissions.contains({origins:["https://www.instagram.com/*"]})||!(await chrome.storage.local.get("running")).running)throw new Error("Instagram scanning paused or site access revoked.");
        await api("/instagram/replies",{leaseId:scan.leaseId,...result});
        await chrome.storage.local.remove("scanCurrent");
        await chrome.storage.local.set({running:result.status==="checked",status:result.detail});
        if(result.status==="checked"){await chrome.tabs.remove(tabId);tabId=undefined;}
        return;
      }
      if(result.body)await api("/reply",{contactId:scan.contactId,body:result.body});
      if(/verification|restriction|sign.in/i.test(result.detail||""))await chrome.storage.local.set({running:false,status:result.detail});
      else{await chrome.tabs.remove(tabId);tabId=undefined;await chrome.storage.local.set({status:result.body?"A reply was synced to Introkind.":"Checked a contacted person's conversation. Unrecognized conversations must be recorded manually."});}
      return;
    }
    job=next.action;
    await chrome.storage.local.set({current:{id:job.id,leaseId:job.leaseId},status:`Preparing ${job.kind.replaceAll("_"," ")} for ${job.contactName}.`});
    const target=job.channel==="instagram"?job.instagramUrl:job.linkedinUrl;
    if(job.channel==="instagram"?!/^https:\/\/www\.instagram\.com\/[a-z0-9._]{1,30}\/$/.test(target):!/^https:\/\/www\.linkedin\.com\/in\/[^/?#]+\/?$/.test(target))throw new Error("The approved platform profile URL is invalid.");
    const tab=await chrome.tabs.create({url:target,active:true});tabId=tab.id;
    await ready(tabId);
    const prepared=await inject(tabId,job,"prepare");
    if(job.channel==="instagram")job.senderAccount=prepared.senderAccount;
    if(prepared.status!=="prepared"){
      await api(`/result/${job.id}`,{leaseId:job.leaseId,status:"failed",detail:prepared.detail||"The action could not be prepared."});
      await chrome.storage.local.remove("current");
      await chrome.storage.local.set({running:false,status:prepared.detail||"Review the platform page."});return;
    }
    const latest=await chrome.storage.local.get("running");
    if(!latest.running)throw new Error("The companion was paused before send. Nothing was sent.");
    if(job.channel==="instagram"&&!await chrome.permissions.contains({origins:["https://www.instagram.com/*"]}))throw new Error("Instagram site permission was revoked before sending.");
    await api(`/authorize/${job.id}`,{leaseId:job.leaseId});
    const dispatch=await chrome.storage.local.get("running");
    if(!dispatch.running)throw new Error("Paused before dispatch. Nothing was sent.");
    if(job.channel==="instagram"&&!await chrome.permissions.contains({origins:["https://www.instagram.com/*"]}))throw new Error("Instagram site permission was revoked before sending.");
    job.authorizedUntil=Date.now()+5000;
    // One final execution checks recipient + note again immediately before click.
    const result=await inject(tabId,job,"send");
    await api(`/result/${job.id}`,{leaseId:job.leaseId,status:result.status,detail:result.detail,proof:result.proof});
    await chrome.storage.local.remove("current");
    await chrome.storage.local.set({status:result.detail,running:result.status==="sent"});
    if(result.status==="sent"){await chrome.tabs.remove(tabId);tabId=undefined;}
  }catch(e){
    if(job){
      await api(`/result/${job.id}`,{leaseId:job.leaseId,status:"uncertain",detail:`Companion interruption: ${e.message}. Check the destination before retrying.`}).catch(()=>{});
      await chrome.storage.local.remove("current");
    }
    await chrome.storage.local.set({running:false,status:e.message||"Companion stopped. Review Introkind and the platform."});
  }finally{processing=false;}
}
chrome.alarms.create("orbit-poll",{periodInMinutes:0.5});
chrome.alarms.onAlarm.addListener(alarm=>{if(alarm.name==="orbit-poll")void tick();});
chrome.runtime.onMessage.addListener((message,_sender,respond)=>{if(message.type==="start"){void tick();respond({started:true});}});
