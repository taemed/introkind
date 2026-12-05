const el=id=>document.getElementById(id);
async function show(){
  const s=await chrome.storage.local.get(["origin","token","running","status"]);
  el("pair").style.display=s.token?"none":"block";
  el("controls").style.display=s.token?"block":"none";
  el("status").textContent=(s.token?`${s.running?"Running":"Paused"} · ${s.origin}\n`:"")+(s.status||"Not paired.");
  if(s.origin)el("origin").value=s.origin;
}
el("pair").addEventListener("submit",async e=>{
  e.preventDefault();el("pairButton").disabled=true;
  try{
    const url=new URL(el("origin").value);
    if(url.protocol!=="https:"||url.username||url.password)throw new Error("Use your Introkind app's HTTPS origin, with no username or password.");
    const granted=await chrome.permissions.request({origins:[`${url.origin}/*`]});
    if(!granted)throw new Error("Permission to connect to your Introkind app was declined.");
    const r=await fetch(`${url.origin}/api/orbit/companion/pair`,{method:"POST",headers:{"Content-Type":"application/json"},credentials:"omit",body:JSON.stringify({code:el("code").value.trim().toUpperCase()})});
    const data=await r.json();if(!r.ok)throw new Error(data.error||"Pairing failed.");
    await chrome.storage.local.set({origin:url.origin,token:data.token,running:false,status:"Paired. Sign into LinkedIn directly, then click Start."});
    el("code").value="";await show();
  }catch(e){el("status").textContent=e.message;}finally{el("pairButton").disabled=false;}
});
el("start").onclick=async()=>{await chrome.storage.local.set({running:true,status:"Starting. Only approved, enabled actions will execute."});await chrome.runtime.sendMessage({type:"start"});await show();};
el("stop").onclick=async()=>{await chrome.storage.local.set({running:false,status:"Paused. An already clicked send may still complete."});await show();};
el("forget").onclick=async()=>{await chrome.storage.local.remove(["token","origin"]);await chrome.storage.local.set({running:false,status:"Pairing forgotten. Revoke the device in Introkind Connections too."});await show();};
chrome.storage.onChanged.addListener(show);void show();
