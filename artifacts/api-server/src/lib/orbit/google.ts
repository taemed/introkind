import { OAuth2Client } from "google-auth-library";
import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { type State, type Action, type Contact, type Reply, HttpError, now, id } from "./store";
import { timezone, validateBooking } from "./calendar-safety";

const scopes = [
  "https://www.googleapis.com/auth/gmail.send",
  "https://www.googleapis.com/auth/gmail.readonly",
  "https://www.googleapis.com/auth/calendar.events",
  "https://www.googleapis.com/auth/calendar.freebusy",
  "https://www.googleapis.com/auth/userinfo.email",
];
export const hash = (s: string) => createHash("sha256").update(s).digest("hex");
export function googleConfigured() {
  return Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET && process.env.SESSION_SECRET);
}
export function oauth(redirect?: string) {
  if (!googleConfigured()) throw new HttpError(409, "Google connection needs setup: configure a Google OAuth web client (GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET) with Gmail and Calendar APIs enabled. No Google account is connected yet.");
  return new OAuth2Client(process.env.GOOGLE_CLIENT_ID, process.env.GOOGLE_CLIENT_SECRET, redirect);
}
const key = () => {
  if (!process.env.SESSION_SECRET) throw new HttpError(503, "Secure token storage is not configured.");
  return createHash("sha256").update(process.env.SESSION_SECRET).digest();
};
export function encrypt(value: string) {
  const iv = randomBytes(12), cipher = createCipheriv("aes-256-gcm", key(), iv);
  const bytes = Buffer.concat([cipher.update(value, "utf8"), cipher.final()]);
  return [iv, cipher.getAuthTag(), bytes].map(b=>b.toString("base64url")).join(".");
}
function decrypt(value: string) {
  const [iv, tag, bytes] = value.split(".").map(s=>Buffer.from(s,"base64url"));
  const cipher = createDecipheriv("aes-256-gcm", key(), iv);
  cipher.setAuthTag(tag);
  return Buffer.concat([cipher.update(bytes),cipher.final()]).toString("utf8");
}
export function googleUrl(redirect: string, state: string) {
  return oauth(redirect).generateAuthUrl({ access_type:"offline", prompt:"consent", state, scope:scopes });
}
async function access(s: State) {
  if (!s.google) throw new HttpError(409, "Connect your Google account first.");
  const client = oauth();
  client.setCredentials(JSON.parse(decrypt(s.google.encrypted)));
  const token = await client.getAccessToken();
  if (!token.token) throw new HttpError(401, "Google authorization has expired. Reconnect your account.");
  return token.token;
}
async function api<T>(s: State, url: string, init: RequestInit = {}): Promise<T> {
  const token = await access(s);
  const res = await fetch(`https://www.googleapis.com/${url}`, { ...init, headers:{ Authorization:`Bearer ${token}`, "Content-Type":"application/json", ...init.headers }, signal:AbortSignal.timeout(30000) });
  if (!res.ok) throw new HttpError(502, `Google request failed (${res.status}). Reconnect if permissions were revoked; nothing was marked as sent.`);
  return await res.json() as T;
}
export async function freeSlots(s: State) {
  timezone(s.profile.timezone);
  const start = new Date(), end = new Date(Date.now()+7*86400000);
  const result = await api<{calendars:Record<string,{busy:{start:string;end:string}[];errors?:unknown[]}>}>(s,"calendar/v3/freeBusy",{
    method:"POST", body:JSON.stringify({timeMin:start.toISOString(),timeMax:end.toISOString(),timeZone:s.profile.timezone,items:[{id:"primary"}]})
  });
  if (!result.calendars.primary || result.calendars.primary.errors?.length) throw new HttpError(502,"Calendar availability could not be read.");
  const busy=result.calendars.primary.busy;
  const slots:{start:string;end:string;label:string}[]=[];
  for(let ms=Date.now()+3600000;ms<end.getTime()&&slots.length<12;ms+=1800000) {
    const d=new Date(ms); d.setUTCMinutes(Math.ceil(d.getUTCMinutes()/30)*30,0,0);
    const label=d.toLocaleString("en-GB",{timeZone:s.profile.timezone,weekday:"short",day:"numeric",month:"short",year:"numeric",hour:"2-digit",minute:"2-digit"});
    const weekday=d.toLocaleString("en-US",{timeZone:s.profile.timezone,weekday:"short"});
    const hour=Number(d.toLocaleString("en-GB",{timeZone:s.profile.timezone,hour:"2-digit",hourCycle:"h23"}));
    if(["Sat","Sun"].includes(weekday)||hour<9||hour>=17) continue;
    const finish=new Date(d.getTime()+1800000);
    if(busy.some(b=>new Date(b.start)<finish&&new Date(b.end)>d)) continue;
    if(slots.some(x=>x.start===d.toISOString()))continue;
    slots.push({start:d.toISOString(),end:finish.toISOString(),label:`${label} (${s.profile.timezone})`});
  }
  return slots;
}
export async function executeGoogle(s:State,a:Action,c:Contact,options: {
  request?: typeof api; beforeCalendarDispatch: () => Promise<void>;
}) {
  const request=options.request||api;
  if(!/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(c.email))throw new HttpError(400,"A valid recipient email is required.");
  if(a.kind==="calendar_event") {
    const m=validateBooking(s,a);
    const free=await request<{calendars?:Record<string,{busy?:unknown[];errors?:unknown[]}>}>(s,"calendar/v3/freeBusy",{method:"POST",body:JSON.stringify({timeMin:m.start,timeMax:m.end,timeZone:m.timezone,items:[{id:"primary"}]})});
    if(!free.calendars?.primary||free.calendars.primary.errors?.length||!Array.isArray(free.calendars.primary.busy)||free.calendars.primary.busy.length) throw new HttpError(409,"That time is no longer available. Select a new time.");
    await options.beforeCalendarDispatch();
    validateBooking(s,a);
    // Deterministic provider ID makes event creation idempotent.
    const eventId=hash(a.id).slice(0,40);
    const result=await request<{id:string}>(s,"calendar/v3/calendars/primary/events?sendUpdates=all",{
      method:"POST",body:JSON.stringify({id:eventId,summary:m.title,description:a.body,start:{dateTime:m.start,timeZone:m.timezone},end:{dateTime:m.end,timeZone:m.timezone},attendees:[{email:c.email}]})
    });
    if(typeof result.id!=="string"||!result.id)throw new HttpError(502,"Calendar did not confirm the event. Check the destination before retrying.");
    return result.id;
  }
  if(!/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(c.email))throw new HttpError(400,"A valid recipient email is required.");
  const messageId=`<orbit-${a.id}@networking.local>`;
  const headers=[`To: ${c.email}`,`Subject: =?UTF-8?B?${Buffer.from(a.subject.replace(/[\r\n]/g," ")).toString("base64")}?=`,`Message-ID: ${messageId}`,"MIME-Version: 1.0","Content-Type: text/plain; charset=UTF-8","Content-Transfer-Encoding: base64"];
  let threadId:string|undefined;
  const previous=a.kind==="reply"?s.replies.find(r=>r.contactId===c.id&&r.channel==="email"&&r.providerId)?.providerId:
    a.kind==="followup"?s.actions.find(x=>x.contactId===c.id&&x.channel==="email"&&x.status==="sent"&&x.providerId)?.providerId:undefined;
  if(previous) {
    const previousMessage=await api<{threadId:string;payload:{headers:{name:string;value:string}[]}}>(s,`gmail/v1/users/me/messages/${encodeURIComponent(previous)}?format=metadata&metadataHeaders=Message-ID&metadataHeaders=Subject`);
    threadId=previousMessage.threadId;
    const originalId=previousMessage.payload.headers.find(h=>h.name.toLowerCase()==="message-id")?.value;
    const originalSubject=previousMessage.payload.headers.find(h=>h.name.toLowerCase()==="subject")?.value;
    if(originalId&&!/[\r\n]/.test(originalId)){headers.push(`In-Reply-To: ${originalId}`,`References: ${originalId}`);}
    if(originalSubject)headers[1]=`Subject: =?UTF-8?B?${Buffer.from((/^re:/i.test(originalSubject)?originalSubject:`Re: ${originalSubject}`).replace(/[\r\n]/g," ")).toString("base64")}?=`;
  }
  const result=await api<{id:string}>(s,"gmail/v1/users/me/messages/send",{method:"POST",body:JSON.stringify({threadId,raw:Buffer.from(`${headers.join("\r\n")}\r\n\r\n${Buffer.from(a.body).toString("base64")}`).toString("base64url")})});
  return result.id;
}
type GmailPart={mimeType?:string;body?:{data?:string};parts?:GmailPart[]};
function textPart(p:GmailPart):string {
  if(p.mimeType==="text/plain"&&p.body?.data)return Buffer.from(p.body.data,"base64url").toString("utf8");
  return (p.parts||[]).map(textPart).filter(Boolean).join("\n");
}
export async function inbox(s:State):Promise<Reply[]> {
  if(!s.google)throw new HttpError(409,"Connect Gmail first.");
  const contacts=s.contacts.filter(c=>c.email&&!c.excluded&&s.actions.some(a=>a.contactId===c.id&&a.status==="sent"));
  if(!contacts.length)return [];
  const query=`newer_than:30d -from:me {${contacts.map(c=>`from:${c.email}`).join(" ")}}`;
  const list=await api<{messages?:{id:string}[]}>(s,`gmail/v1/users/me/messages?maxResults=30&q=${encodeURIComponent(query)}`);
  const replies:Reply[]=[];
  for(const item of list.messages||[]) {
    if(s.replies.some(r=>r.providerId===item.id))continue;
    const m=await api<{payload:GmailPart&{headers:{name:string;value:string}[]};internalDate:string}>(s,`gmail/v1/users/me/messages/${item.id}?format=full`);
    const from=m.payload.headers.find(h=>h.name.toLowerCase()==="from")?.value||"";
    const address=(from.match(/<([^>]+)>/)?.[1]||from).trim().toLowerCase();
    const c=contacts.find(c=>c.email.toLowerCase()===address);
    if(!c)continue;
    const body=textPart(m.payload).slice(0,15000);
    if(!body)continue;
    replies.push({id:id(),contactId:c.id,contactName:c.name,body,channel:"email",createdAt:new Date(Number(m.internalDate)).toISOString(),providerId:item.id});
  }
  return replies;
}
