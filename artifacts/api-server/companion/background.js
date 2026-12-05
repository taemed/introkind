import {linkedinTask} from "./linkedin.js";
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
  throw new Error("LinkedIn did not finish loading.");
}
async function inject(tabId,task,stage){
  const result=await chrome.scripting.executeScript({target:{tabId},func:linkedinTask,args:[task,stage]});
  if(!result[0]?.result)throw new Error("Could not inspect LinkedIn. No delivery was assumed.");
  return result[0].result;
}
async function tick(){
  if(processing)return;processing=true;
  let job,tabId;
  try{
    const s=await chrome.storage.local.get(["running","current","token"]);
    if(!s.running||!s.token)return;
    if(s.current){
      // A service-worker interruption never causes replay of the original send.
      await api(`/result/${s.current.id}`,{leaseId:s.current.leaseId,status:"uncertain",detail:"The browser companion restarted during delivery. Verify the destination before retrying."}).catch(()=>{});
      await chrome.storage.local.remove("current");
      await chrome.storage.local.set({running:false,status:"Interrupted delivery needs your review in Introkind."});return;
    }
    const next=await api("/poll");
    if(!next.action&&!next.scan){await chrome.storage.local.set({status:next.reason||"Waiting for an approved action."});return;}
    if(next.scan){
      const scan=next.scan;
      const tab=await chrome.tabs.create({url:scan.linkedinUrl,active:false});tabId=tab.id;
      await ready(tabId);const result=await inject(tabId,scan,"scan");
      if(result.body)await api("/reply",{contactId:scan.contactId,body:result.body});
      if(/verification|restriction|sign.in/i.test(result.detail||""))await chrome.storage.local.set({running:false,status:result.detail});
      else{await chrome.tabs.remove(tabId);tabId=undefined;await chrome.storage.local.set({status:result.body?"A reply was synced to Introkind.":"Checked a contacted person's conversation. Unrecognized conversations must be recorded manually."});}
      return;
    }
    job=next.action;
    await chrome.storage.local.set({current:{id:job.id,leaseId:job.leaseId},status:`Preparing ${job.kind.replaceAll("_"," ")} for ${job.contactName}.`});
    if(!/^https:\/\/www\.linkedin\.com\/in\/[^/?#]+\/?$/.test(job.linkedinUrl))throw new Error("The approved LinkedIn URL is invalid.");
    const tab=await chrome.tabs.create({url:job.linkedinUrl,active:true});tabId=tab.id;
    await ready(tabId);
    const prepared=await inject(tabId,job,"prepare");
    if(prepared.status!=="prepared"){
      await api(`/result/${job.id}`,{leaseId:job.leaseId,status:"failed",detail:prepared.detail||"The action could not be prepared."});
      await chrome.storage.local.remove("current");
      await chrome.storage.local.set({running:false,status:prepared.detail||"Review the LinkedIn page."});return;
    }
    const latest=await chrome.storage.local.get("running");
    if(!latest.running)throw new Error("The companion was paused before send. Nothing was sent.");
    await api(`/authorize/${job.id}`,{leaseId:job.leaseId});
    // One final execution checks recipient + note again immediately before click.
    const result=await inject(tabId,job,"send");
    await api(`/result/${job.id}`,{leaseId:job.leaseId,status:result.status,detail:result.detail});
    await chrome.storage.local.remove("current");
    await chrome.storage.local.set({status:result.detail,running:result.status==="sent"});
    if(result.status==="sent"){await chrome.tabs.remove(tabId);tabId=undefined;}
  }catch(e){
    if(job){
      await api(`/result/${job.id}`,{leaseId:job.leaseId,status:"uncertain",detail:`Companion interruption: ${e.message}. Check the destination before retrying.`}).catch(()=>{});
      await chrome.storage.local.remove("current");
    }
    await chrome.storage.local.set({running:false,status:e.message||"Companion stopped. Review Introkind and LinkedIn."});
  }finally{processing=false;}
}
chrome.alarms.create("orbit-poll",{periodInMinutes:0.5});
chrome.alarms.onAlarm.addListener(alarm=>{if(alarm.name==="orbit-poll")void tick();});
chrome.runtime.onMessage.addListener((message,_sender,respond)=>{if(message.type==="start"){void tick();respond({started:true});}});
