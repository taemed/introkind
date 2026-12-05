import { readOwnLinkedInProfile } from "./linkedin-profile.js";
import { readLinkedInNetwork } from "./linkedin-network.js";

const el=id=>document.getElementById(id);
async function profileApi(path, body = {}) {
  const s=await chrome.storage.local.get(["origin","token"]);
  if(!s.origin||!s.token)throw new Error("Pair the companion with your Introkind account first.");
  const r=await fetch(`${s.origin}/api/orbit/companion/profile-import/${path}`,{
    method:"POST",credentials:"omit",headers:{"Content-Type":"application/json",Authorization:`Bearer ${s.token}`},
    body:JSON.stringify(body),signal:AbortSignal.timeout(30000),
  });
  const result=await r.json().catch(()=>null);
  if(!result)throw new Error(`The paired app did not return a valid API response. Check that its address matches the app open in your browser: ${s.origin}`);
  if(r.status===409)throw new Error(`${result.error||"No active import permission."} In ${s.origin}, open onboarding's Background step and click Read my LinkedIn profile first. A request in a different app or preview will not authorize this pairing.`);
  if(!r.ok)throw new Error(result.error||"Profile import failed.");
  return result;
}
async function networkApi(path, body = {}) {
  const s=await chrome.storage.local.get(["origin","token"]);
  if(!s.origin||!s.token)throw new Error("Pair this companion first.");
  const r=await fetch(`${s.origin}/api/orbit/companion/network/${path}`,{
    method:"POST",credentials:"omit",headers:{"Content-Type":"application/json",Authorization:`Bearer ${s.token}`},
    body:JSON.stringify(body),signal:AbortSignal.timeout(30000),
  });
  const result=await r.json();
  if(!r.ok)throw new Error(result.error||"Network read failed.");
  return result;
}
async function show(){
  const s=await chrome.storage.local.get(["origin","token","running","status"]);
  el("pair").style.display=s.token?"none":"block";
  el("controls").style.display=s.token?"block":"none";
  el("status").textContent=(s.token?`${s.running?"Running":"Paused"} · ${s.origin}\n`:"")+(s.status||"Not paired.");
  if(s.origin)el("origin").value=s.origin;
  const instagram=await chrome.permissions.contains({origins:["https://www.instagram.com/*"]});
  el("instagram").textContent=instagram?"Remove Instagram site access":"Allow Instagram site access";
  el("instagramStatus").textContent=instagram?"Site access granted, not proof of account sign-in or delivery.":"Instagram disabled. Optional permission lets the companion inspect approved profiles and compose/send approved DMs.";
}
el("pair").addEventListener("submit",async e=>{
  e.preventDefault();el("pairButton").disabled=true;
  try{
    await chrome.storage.local.set({status:"Pairing with your Introkind app…"});
    const url=new URL(el("origin").value);
    if(url.protocol!=="https:"||url.username||url.password)throw new Error("Use your Introkind app's HTTPS origin, with no username or password.");
    const granted=await chrome.permissions.request({origins:[`${url.origin}/*`]});
    if(!granted)throw new Error("Permission to connect to your Introkind app was declined.");
    const r=await fetch(`${url.origin}/api/orbit/companion/pair`,{method:"POST",headers:{"Content-Type":"application/json"},credentials:"omit",body:JSON.stringify({code:el("code").value.trim().toUpperCase()})});
    const data=await r.json();if(!r.ok)throw new Error(data.error||"Pairing failed.");
    await chrome.storage.local.set({origin:url.origin,token:data.token,running:false,status:"Paired. For profile import, first click Read my LinkedIn profile in this app's onboarding Background step, then open your own LinkedIn profile and choose Import my LinkedIn profile here. Leave outreach paused."});
    el("code").value="";await show();
  }catch(e){await chrome.storage.local.set({status:`Pairing failed: ${e.message||"Could not connect to the app."}`});}finally{el("pairButton").disabled=false;await show();}
});
el("start").onclick=async()=>{await chrome.storage.local.set({running:true,status:"Starting. Only approved, enabled actions will execute."});await chrome.runtime.sendMessage({type:"start"});await show();};
el("readNetwork").onclick=async()=>{
  el("readNetwork").disabled=true;
  let request;
  try{
    const state=await chrome.storage.local.get(["running","current","scanCurrent"]);
    if(state.running||state.current||state.scanCurrent)throw new Error("Pause the outreach companion and wait for any in-progress work to finish before a read-only network check.");
    request=await networkApi("request");
    const [tab]=await chrome.tabs.query({active:true,currentWindow:true});
    if(!tab?.id||!tab.url?.startsWith("https://www.linkedin.com/"))throw new Error("Open the exact approved LinkedIn page and its Me menu first.");
    const results=await chrome.scripting.executeScript({target:{tabId:tab.id},func:readLinkedInNetwork,args:[request]});
    const result=results[0]?.result;
    if(!result||result.error)throw new Error(result?.error||"The page could not be inspected. Nothing was imported.");
    if(Date.now()>=Date.parse(request.expiresAt))throw new Error("Network read permission expired. Request a new read.");
    const saved=await networkApi("result",{requestId:request.requestId,status:"complete",detail:"Read-only visible observations.",...result});
    await chrome.storage.local.set({status:saved.detail});
  }catch(e){
    const detail=String(e.message||"Network read failed.").slice(0,500);
    if(request?.requestId)await networkApi("result",{requestId:request.requestId,status:"failed",detail}).catch(()=>{});
    await chrome.storage.local.set({status:detail});
  }finally{el("readNetwork").disabled=false;await show();}
};
el("importProfile").onclick=async()=>{
  el("importProfile").disabled=true;
  let pending;
  try{
    await chrome.storage.local.set({status:"Checking profile-import permission with your paired Introkind app…"});
    pending=await profileApi("request");
    if(pending.status!=="pending"||!pending.requestId||!Number.isFinite(Date.parse(pending.expiresAt))||Date.now()>=Date.parse(pending.expiresAt))
      throw new Error("The app did not provide active import permission. Return to the paired app's onboarding Background step and request a new read.");
    await chrome.storage.local.set({status:"Permission received. Checking the active LinkedIn profile…"});
    const [tab]=await chrome.tabs.query({active:true,currentWindow:true});
    if(!tab?.id||!/^https:\/\/www\.linkedin\.com\/in\/[^/?#]+\/?(?:[?#].*)?$/.test(tab.url||""))
      throw new Error("Open your own LinkedIn profile using Me → View profile, then reopen this popup.");
    const result=await chrome.scripting.executeScript({target:{tabId:tab.id},func:readOwnLinkedInProfile});
    const profile=result[0]?.result;
    if(!profile?.suggestion?.name)throw new Error("Your own profile could not be read. Nothing was imported.");
    if(Date.now()>=Date.parse(pending.expiresAt))throw new Error("Import permission expired. Request a new import in Introkind.");
    await chrome.storage.local.set({status:"Profile read. Sending your details back to the paired Introkind app…"});
    const saved=await profileApi("result",{requestId:pending.requestId,status:"ready",detail:"Read-only profile import.",...profile});
    if(saved.status!=="ready"||saved.requestId!==pending.requestId)throw new Error("The app did not confirm this import. Return to the paired app and check its import status before trying again.");
    await chrome.storage.local.set({status:"Profile imported. Return to Introkind to review and edit your details. Outreach has not been enabled."});
  }catch(e){
    const detail=String(e.message||"Profile import failed.").slice(0,500);
    if(pending?.requestId)await profileApi("result",{requestId:pending.requestId,status:"failed",detail}).catch(()=>{});
    await chrome.storage.local.set({status:detail});
  }finally{el("importProfile").disabled=false;await show();}
};
el("stop").onclick=async()=>{await chrome.storage.local.set({running:false,status:"Paused. An already clicked send may still complete."});await show();};
el("forget").onclick=async()=>{await chrome.storage.local.remove(["token","origin"]);await chrome.storage.local.set({running:false,status:"Pairing forgotten. Revoke the device in Introkind Connections too."});await show();};
el("instagram").onclick=async()=>{
  const permissions={origins:["https://www.instagram.com/*"]};
  const allowed=await chrome.permissions.contains(permissions);
  if(allowed){await chrome.storage.local.set({running:false,status:"Paused. Instagram access removed; an already dispatched send may still complete."});await chrome.permissions.remove(permissions);}
  else{const granted=await chrome.permissions.request(permissions);await chrome.storage.local.set({status:granted?"Instagram site access granted. Sign in directly on Instagram; approve channel permission and the exact first send in Introkind.":"Instagram site permission declined. Instagram work will not run."});}
  await show();
};
chrome.storage.onChanged.addListener(show);void show();
