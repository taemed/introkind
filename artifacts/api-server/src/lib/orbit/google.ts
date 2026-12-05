import { OAuth2Client } from "google-auth-library";
import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { type State, type Action, type Contact, type Reply, HttpError, now, id } from "./store";
import { timezone, validateBooking } from "./calendar-safety";
import { metered, rules, schedulingAllowed } from "./journey";
import { calendarRequest, originalCalendarRequest, compareCalendarEvent, eventLinks, type ProviderEvent, type CalendarRequest } from "./calendar-reconciliation";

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
async function api<T>(s: State, url: string, init: RequestInit = {},lane:"work"|"sync"="work"): Promise<T> {
  return metered(s.profile.id, 0, 1, async () => {
  const token = await access(s);
  const res = await fetch(`https://www.googleapis.com/${url}`, { ...init, headers:{ Authorization:`Bearer ${token}`, "Content-Type":"application/json", ...init.headers }, signal:AbortSignal.timeout(30000) });
  if (!res.ok) throw new HttpError(502, `Google request failed (${res.status}). Reconnect if permissions were revoked; nothing was marked as sent.`);
  return await res.json() as T;
  },lane);
}
export async function refreshConference(s:State,eventId:string){
  const event=await api<{htmlLink?:string;hangoutLink?:string;conferenceData?:{entryPoints?:{entryPointType:string;uri:string}[]}}>(s,`calendar/v3/calendars/primary/events/${encodeURIComponent(eventId)}`);
  return {eventUrl:event.htmlLink||"",joinUrl:event.hangoutLink||event.conferenceData?.entryPoints?.find(p=>p.entryPointType==="video")?.uri||""};
}
// Exact event GET only: never lists candidates, creates conferences or replays writes.
export async function lookupCalendarEvent(s:State,a:Action,request:typeof api=api) {
  const r=originalCalendarRequest(s,a);
  const event=await request<ProviderEvent>(s,`calendar/v3/calendars/${encodeURIComponent(r.calendarId)}/events/${encodeURIComponent(r.eventId)}`,{method:"GET"});
  const mismatch=compareCalendarEvent(r,event);
  if(mismatch)throw new HttpError(409,`${mismatch} Inspect Google manually; the booking remains uncertain and no invitation was resent.`);
  return {providerId:r.eventId,...eventLinks(event)};
}
export async function freeSlots(s: State) {
  if(!s.google)throw new HttpError(409,"Connect Google Calendar first.");
  if(s.google.error)throw new HttpError(409,s.google.error);
  timezone(s.profile.timezone);
  const start = new Date(), end = new Date(Date.now()+7*86400000);
  const result = await api<{calendars:Record<string,{busy:{start:string;end:string}[];errors?:unknown[]}>}>(s,"calendar/v3/freeBusy",{
    method:"POST", body:JSON.stringify({timeMin:start.toISOString(),timeMax:end.toISOString(),timeZone:s.profile.timezone,items:[{id:"primary"}]})
  });
  if (!result.calendars.primary || result.calendars.primary.errors?.length) throw new HttpError(502,"Calendar availability could not be read.");
  const busy=result.calendars.primary.busy;
  const slots:{start:string;end:string;label:string}[]=[];
  for(let ms=Date.now()+rules(s).noticeHours*3600000;ms<end.getTime()&&slots.length<12;ms+=900000) {
    const d=new Date(ms); d.setUTCMinutes(Math.ceil(d.getUTCMinutes()/30)*30,0,0);
    const label=d.toLocaleString("en-GB",{timeZone:s.profile.timezone,weekday:"short",day:"numeric",month:"short",year:"numeric",hour:"2-digit",minute:"2-digit"});
    const finish=new Date(d.getTime()+rules(s).durationMinutes*60000);
    if(!schedulingAllowed(s,d.toISOString(),finish.toISOString()))continue;
    const buffer=rules(s).bufferMinutes*60000;
    if(busy.some(b=>Date.parse(b.start)<finish.getTime()+buffer&&Date.parse(b.end)>d.getTime()-buffer)) continue;
    if(slots.some(x=>x.start===d.toISOString()))continue;
    slots.push({start:d.toISOString(),end:finish.toISOString(),label:`${label} (${s.profile.timezone})`});
  }
  return slots;
}
export async function executeGoogle(s:State,a:Action,c:Contact,options: {
  request?: typeof api; beforeCalendarDispatch: (identity:CalendarRequest) => Promise<void>; beforeMessageDispatch?: () => Promise<void>;
}) {
  const request=options.request||api;
  if(!/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(c.email))throw new HttpError(400,"A valid recipient email is required.");
  if(a.kind==="calendar_event") {
    if(a.calendarRequest)throw new HttpError(409,"This invitation already reached dispatch. Only read-only verification is allowed; it cannot be resent.");
    const m=validateBooking(s,a);
    if(!schedulingAllowed(s,m.start,m.end))throw new HttpError(409,"Meeting falls outside your scheduling boundaries. Review duration, working hours and notice.");
    const buffer=rules(s).bufferMinutes*60000;
    const free=await request<{calendars?:Record<string,{busy?:unknown[];errors?:unknown[]}>}>(s,"calendar/v3/freeBusy",{method:"POST",body:JSON.stringify({timeMin:new Date(Date.parse(m.start)-buffer).toISOString(),timeMax:new Date(Date.parse(m.end)+buffer).toISOString(),timeZone:m.timezone,items:[{id:"primary"}]})});
    if(!free.calendars?.primary||free.calendars.primary.errors?.length||!Array.isArray(free.calendars.primary.busy)||free.calendars.primary.busy.length) throw new HttpError(409,"That time is no longer available. Select a new time.");
    const identity=calendarRequest(s,a,c.email);
    await options.beforeCalendarDispatch(identity);
    validateBooking(s,a);
    a.calendarRequest=identity;
    // Deterministic provider ID makes event creation idempotent.
    const eventId=hash(a.id).slice(0,40);
    const result=await request<{id:string;htmlLink?:string;hangoutLink?:string;conferenceData?:{entryPoints?:{entryPointType:string;uri:string}[]}}>(s,"calendar/v3/calendars/primary/events?sendUpdates=all&conferenceDataVersion=1",{
      method:"POST",body:JSON.stringify({id:eventId,summary:m.title,description:a.body,extendedProperties:{private:{introkindBooking:identity.marker}},start:{dateTime:m.start,timeZone:m.timezone},end:{dateTime:m.end,timeZone:m.timezone},attendees:[{email:c.email}],conferenceData:{createRequest:{requestId:eventId,conferenceSolutionKey:{type:"hangoutsMeet"}}}})
    });
    if(result.id!==eventId)throw new HttpError(502,"Calendar did not confirm the exact requested event. Only read-only verification is allowed.");
    a.metadata=JSON.stringify({...JSON.parse(a.metadata),attendee:c.email,eventUrl:result.htmlLink||"",joinUrl:result.hangoutLink||result.conferenceData?.entryPoints?.find(p=>p.entryPointType==="video")?.uri||""});
    return result.id;
  }
  if(!/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(c.email))throw new HttpError(400,"A valid recipient email is required.");
  const messageId=`<orbit-${a.id}@networking.local>`;
  const headers=[`To: ${c.email}`,`Subject: =?UTF-8?B?${Buffer.from(a.subject.replace(/[\r\n]/g," ")).toString("base64")}?=`,`Message-ID: ${messageId}`,"MIME-Version: 1.0","Content-Type: text/plain; charset=UTF-8","Content-Transfer-Encoding: base64"];
  let threadId:string|undefined;
  const mapped=s.actions.filter(x=>x.contactId===c.id&&x.channel==="email"&&x.status==="sent"&&x.providerId&&x.providerAccount===s.google?.email);
  const previous=a.kind==="reply"&&mapped.length?s.replies.find(r=>r.contactId===c.id&&r.channel==="email"&&r.providerId&&mapped.some(a=>a.threadId===r.threadId))?.providerId||mapped[0].providerId:
    a.kind==="followup"?mapped[0]?.providerId:undefined;
  if(["reply","followup"].includes(a.kind)&&!previous)throw new HttpError(409,"This conversation has no thread mapping for the connected Google account. Review it manually; Introkind will not start an unrelated email thread.");
  if(previous) {
    const previousMessage=await request<{threadId:string;payload:{headers:{name:string;value:string}[]}}>(s,`gmail/v1/users/me/messages/${encodeURIComponent(previous)}?format=metadata&metadataHeaders=Message-ID&metadataHeaders=Subject`);
    threadId=previousMessage.threadId;
    const originalId=previousMessage.payload.headers.find(h=>h.name.toLowerCase()==="message-id")?.value;
    const originalSubject=previousMessage.payload.headers.find(h=>h.name.toLowerCase()==="subject")?.value;
    if(originalId&&!/[\r\n]/.test(originalId)){headers.push(`In-Reply-To: ${originalId}`,`References: ${originalId}`);}
    if(originalSubject)headers[1]=`Subject: =?UTF-8?B?${Buffer.from((/^re:/i.test(originalSubject)?originalSubject:`Re: ${originalSubject}`).replace(/[\r\n]/g," ")).toString("base64")}?=`;
  }
  await options.beforeMessageDispatch?.();
  const result=await request<{id:string;threadId?:string}>(s,"gmail/v1/users/me/messages/send",{method:"POST",body:JSON.stringify({threadId,raw:Buffer.from(`${headers.join("\r\n")}\r\n\r\n${Buffer.from(a.body).toString("base64")}`).toString("base64url")})});
  if(!result.id||!result.threadId)throw new HttpError(502,"Gmail did not confirm the message and thread. Check delivery before retrying.");
  a.threadId=result.threadId;
  a.providerAccount=s.google?.email;
  return result.id;
}
type GmailPart={mimeType?:string;body?:{data?:string};parts?:GmailPart[]};
export function textPart(p:GmailPart):string {
  if(p.mimeType==="text/plain"&&p.body?.data)return Buffer.from(p.body.data,"base64url").toString("utf8");
  if(p.parts?.length){
    const plain=p.parts.find(x=>x.mimeType==="text/plain");
    return plain?textPart(plain):p.parts.map(textPart).filter(Boolean).join("\n");
  }
  if(p.mimeType==="text/html"&&p.body?.data)return Buffer.from(p.body.data,"base64url").toString("utf8")
    .replace(/<(script|style|blockquote)\b[^>]*>[\s\S]*?<\/\1>/gi,"")
    .replace(/<(br|\/p|\/div|\/li)\b[^>]*>/gi,"\n").replace(/<[^>]+>/g,"")
    .replace(/&(?:amp|lt|gt|quot|apos|nbsp);/gi,x=>({"&amp;":"&","&lt;":"<","&gt;":">","&quot;":'"',"&apos;":"'","&nbsp;":" "})[x.toLowerCase()]||x)
    .replace(/&#(x[\da-f]+|\d+);/gi,(_,n:string)=>{const v=n[0].toLowerCase()==="x"?parseInt(n.slice(1),16):Number(n);return v>0&&v<=0x10ffff?String.fromCodePoint(v):"";});
  return "";
}
export function matchThread(s:State,threadId:string,address:string) {
  const ids=new Set(s.actions.filter(a=>a.channel==="email"&&a.status==="sent"&&a.threadId===threadId&&a.providerAccount===s.google?.email).map(a=>a.contactId));
  if(ids.size!==1)return;
  return s.contacts.find(c=>ids.has(c.id)&&c.email.toLowerCase()===address.toLowerCase()&&s.campaigns.some(p=>p.id===c.campaignId&&p.channel==="email"));
}
export async function inbox(s:State,request:typeof api=(s,url,init)=>api(s,url,init,"sync")) {
  if(!s.google)throw new HttpError(409,"Connect Gmail first.");
  // A call performs at most ONE provider operation. Persist its cursor/reply
  // before the next operation so budget exhaustion cannot erase page progress.
  const after=s.syncCursor?.after||String(Math.floor((Date.now()-30*86400000)/1000));
  const scanAfter=s.syncCursor?.scanAfter||String(Math.floor(Date.now()/1000)-120);
  const senders=s.syncCursor?.senders||[...new Set(s.contacts.filter(c=>c.email&&s.actions.some(a=>a.contactId===c.id&&a.channel==="email"&&a.status==="sent"&&a.providerAccount===s.google!.email)).map(c=>c.email.toLowerCase()))].sort();
  type Cursor=NonNullable<State["syncCursor"]>;
  const cursor:Cursor={...s.syncCursor,after,scanAfter,senders,pending:s.syncCursor?.pending?[...s.syncCursor.pending]:undefined};
  const replies:Reply[]=[];
  let unmatched=0;
  const result=(c:Cursor)=>({replies,unmatched,cursor:c,hasMore:Boolean(c.senders?.length)});
  const advance=():Cursor=>{
    if(cursor.pending?.length)return cursor;
    delete cursor.pending;
    if(cursor.nextPageToken){cursor.pageToken=cursor.nextPageToken;delete cursor.nextPageToken;return cursor;}
    delete cursor.pageToken;
    cursor.senderOffset=cursor.groupEnd||senders.length;
    delete cursor.groupEnd;
    return cursor.senderOffset>=senders.length?{after:scanAfter}:cursor;
  };
  if(!senders.length)return result({after:scanAfter});
  if(!cursor.pending?.length){
    const offset=cursor.senderOffset||0;
    let end=offset,bytes=0;
    const from:string[]=[];
    while(end<senders.length&&bytes+senders[end].length<4000){from.push(`from:${senders[end]}`);bytes+=senders[end].length+6;end++;}
    const query=`after:${after} -from:me {${from.join(" ")}}`;
    const page=cursor.pageToken?`&pageToken=${encodeURIComponent(cursor.pageToken)}`:"";
    const list=await request<{messages?:{id:string}[];nextPageToken?:string}>(s,`gmail/v1/users/me/messages?maxResults=20&q=${encodeURIComponent(query)}${page}`);
    cursor.pending=(list.messages||[]).map(x=>x.id);
    cursor.nextPageToken=list.nextPageToken;cursor.groupEnd=end;
    return result(advance());
  }
  const messageId=cursor.pending.shift()!;
  if(!s.replies.some(r=>r.providerId===messageId)){
    const m=await request<{threadId:string;payload:GmailPart&{headers:{name:string;value:string}[]};internalDate:string}>(s,`gmail/v1/users/me/messages/${encodeURIComponent(messageId)}?format=full`);
    const from=m.payload.headers.find(h=>h.name.toLowerCase()==="from")?.value||"";
    const address=(from.match(/<([^>]+)>/)?.[1]||from).trim().toLowerCase();
    const c=matchThread(s,m.threadId,address);
    if(!c){if(s.contacts.some(c=>c.email.toLowerCase()===address))unmatched++;}
    else{
      const firstSent=Math.min(...s.actions.filter(a=>a.contactId===c.id&&a.threadId===m.threadId&&a.status==="sent").map(a=>Date.parse(a.completedAt||a.createdAt)));
      const body=textPart(m.payload).split(/\n(?:On .+wrote:|From:|>|--\s*$)/im)[0].trim().slice(0,15000);
      if(Number(m.internalDate)>=firstSent&&body)replies.push({id:id(),contactId:c.id,contactName:c.name,body,channel:"email",createdAt:new Date(Number(m.internalDate)).toISOString(),providerId:messageId,threadId:m.threadId});
    }
  }
  return result(advance());
}
