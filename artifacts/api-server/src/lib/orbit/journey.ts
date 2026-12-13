import { z } from "zod/v4";
import { GetJourneyResponse, VerifyTargetBody } from "@workspace/api-zod";
import { type State, type Contact, type Action, HttpError, BudgetExceeded, id, now, mutate, findCampaign } from "./store";
import { metadata, needsIndependentReview, latestReply, offeredSlots, confirms } from "./calendar-safety";
import { FREE_PLAN } from "./free-plan";

export const MODEL = process.env.OPENAI_MODEL || "gpt-5.4-mini";
export const defaults = {
  approved: false, email: true, linkedin: false, instagram: false, scheduling: false,
  workdays: [1, 2, 3, 4, 5], startHour: 9, endHour: 17, durationMinutes: 30 as const,
  noticeHours: 24, bufferMinutes: 15, dailyAiTokens: 80000, dailyToolCalls: 100,
};
export const rules = (s: State) => {
  const d = s.profile.delegation || defaults;
  return { ...d, dailyAiTokens: Math.min(d.dailyAiTokens, FREE_PLAN.dailyAiTokens),
    dailyToolCalls: Math.min(d.dailyToolCalls, FREE_PLAN.dailyToolCalls) };
};
export type Evidence = z.infer<typeof VerifyTargetBody> & { fingerprint: string; verifiedAt: string };
export type Notification = z.infer<typeof GetJourneyResponse>["notifications"][number];
export type Call = z.infer<typeof GetJourneyResponse>["calls"][number];
export type Usage = { day: string; reservedTokens: number; actualTokens: number; toolCalls: number; failedOperations: number; syncToolCalls?: number };
export function fingerprint(c: Contact) {
  const existing = [c.name, c.role, c.company, c.email, c.linkedinUrl, c.sourceUrl, c.rationale];
  // Do not invalidate legacy email/LinkedIn evidence merely by adding a channel.
  return JSON.stringify(c.instagramUrl || c.instagramHandle ? [...existing, c.instagramUrl || "", c.instagramHandle || ""] : existing);
}
export function evidenceStatus(s: State, c: Contact) {
  const e = s.evidence?.[c.id];
  return e && e.fingerprint === fingerprint(c) && Date.now() - Date.parse(e.verifiedAt) < 30 * 86400000
    ? "verified_by_owner" : "Needs current identity, role, fit and exact contact verification. Review the source or find an alternative.";
}
export function verifyEvidence(s: State, c: Contact, input: z.infer<typeof VerifyTargetBody>) {
  let source: URL;
  try { source = new URL(c.sourceUrl); } catch { throw new HttpError(400, "Add a public source URL before verifying this person."); }
  if (source.protocol !== "https:" || source.username || source.password ||
      !source.hostname.includes(".") || /(^|\.)localhost$|\.local$|^[\d.]+$|:/.test(source.hostname))
    throw new HttpError(400, "Use a public HTTPS evidence source.");
  const includes = (quote: string, value: string) => value.trim().length > 1 && quote.toLowerCase().includes(value.trim().toLowerCase());
  if (!input.attested || c.name.trim().split(/\s+/).length < 2 ||
      /\b(unknown|unnamed|team member|placeholder|example|tbd)\b/i.test(c.name) ||
      !includes(input.identityQuote, c.name) || !includes(input.roleQuote, c.role) ||
      !includes(input.roleQuote, c.company) ||
      !includes(input.contactQuote, findCampaign(s, c.campaignId).channel === "email" ? c.email :
        findCampaign(s, c.campaignId).channel === "instagram" ? c.instagramUrl || "" : c.linkedinUrl))
    throw new HttpError(400, "Confirm an identifiable person, current role/company, goal fit and exact published contact details. Do not guess.");
  (s.evidence ||= {})[c.id] = { ...input, fingerprint: fingerprint(c), verifiedAt: now() };
}
export function notify(s: State, key: string, title: string, body: string, joinUrl = "") {
  s.notifications ||= [];
  if (s.notifications.some(n => n.key === key)) return;
  s.notifications.unshift({ id: id(), key, title, body, joinUrl, createdAt: now(), read: false, status: "delivered_in_app" });
}
export function usage(s: State): Usage {
  const day = new Date(Date.now()).toISOString().slice(0, 10);
  if (!s.usage || s.usage.day !== day) s.usage = { day, reservedTokens: 0, actualTokens: 0, toolCalls: 0, failedOperations: 0 };
  return s.usage;
}
export function nextUtcReset() {
  const date=new Date(Date.now());date.setUTCHours(24,0,0,0);return date.toISOString();
}
// Keep at least 60% of the tool allowance available for useful external work.
export const syncToolLimit=(s:State)=>Math.max(1,Math.floor(rules(s).dailyToolCalls*0.4));
export function syncRemaining(s:State){
  const u=usage(s);
  return Math.max(0,Math.min(syncToolLimit(s)-(u.syncToolCalls||0),rules(s).dailyToolCalls-u.toolCalls));
}
export const idleSyncInterval=(s:State)=>Math.max(3600000,Math.ceil(86400000/syncToolLimit(s)));
// Reservations are charged before work and never refunded on timeout/crash.
// This is a conservative token/tool spending envelope, not an invented USD bill.
export function reserve(s: State, tokens: number, tools: number, lane: "work"|"sync"="work") {
  const u = usage(s), r = rules(s);
  if (u.reservedTokens + tokens > r.dailyAiTokens || u.toolCalls + tools > r.dailyToolCalls) {
    throw new BudgetExceeded("daily",nextUtcReset());
  }
  if(lane==="sync"&&(u.syncToolCalls||0)+tools>syncToolLimit(s))throw new BudgetExceeded("sync",nextUtcReset());
  u.reservedTokens += tokens; u.toolCalls += tools;
  if(lane==="sync")u.syncToolCalls=(u.syncToolCalls||0)+tools;
}
export async function metered<T>(owner: string, tokens: number, tools: number, fn: () => Promise<T>,lane: "work"|"sync"="work"): Promise<T> {
  await mutate(owner, s => reserve(s, tokens, tools,lane));
  try { return await fn(); }
  catch (e) {
    await mutate(owner, s => { usage(s).failedOperations++; });
    throw e;
  }
}
export function assertDelegation(s: State, a: Action) {
  const r = rules(s), c = s.contacts.find(c => c.id === a.contactId);
  if (!r.approved || (a.channel === "email" && !r.email) || (a.channel === "linkedin" && !r.linkedin) || (a.channel === "instagram" && !r.instagram) ||
      (a.kind === "calendar_event" && !r.scheduling)) throw new HttpError(409, "Review and approve channel and scheduling boundaries in Settings.");
  if (c && evidenceStatus(s, c) !== "verified_by_owner") throw new HttpError(409, "This person's evidence and contactability need verification before outreach.");
  if (a.kind === "reply") {
    const reply = latestReply(s, a.contactId);
    if (!reply || metadata(a).sourceReplyId !== reply.id) throw new HttpError(409, "The conversation changed. Draft a response to the newest reply.");
  }
}
export function schedulingAllowed(s: State, start: string, end: string, clock = Date.now()) {
  const r = rules(s), a = Date.parse(start), b = Date.parse(end);
  const parts = (d: number) => {
    const p = new Intl.DateTimeFormat("en-GB", { timeZone: s.profile.timezone, weekday: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(d);
    const v = (key: string) => p.find(x => x.type === key)?.value || "";
    return { day: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(v("weekday")), minutes: Number(v("hour")) * 60 + Number(v("minute")) };
  };
  const first = parts(a), last = parts(b);
  return a >= clock + r.noticeHours * 3600000 && b - a === r.durationMinutes * 60000 &&
    first.day === last.day && r.workdays.includes(first.day) &&
    first.minutes >= r.startHour * 60 && last.minutes <= r.endHour * 60;
}
export function routineReply(s: State, c: Contact, slots: { start: string; end: string; label: string }[]): Action | undefined {
  const reply = latestReply(s, c.id), campaign = findCampaign(s, c.campaignId);
  if (!reply || needsIndependentReview(reply.body)) return;
  const confirmed=offeredSlots(s,c.id,reply).find(slot=>confirms(reply.body,slot,s.profile.timezone));
  if(confirmed)return {id:id(),campaignId:campaign.id,campaignTitle:campaign.title,contactId:c.id,contactName:c.name,
    kind:"reply",channel:campaign.channel,subject:"Re: A conversation",body:`Thanks for confirming ${confirmed.label}. Please check the calendar invitation for the final meeting details and joining link.\n${s.profile.name.split(" ")[0]}`,
    status:campaign.mode==="auto"&&s.profile.liveEnabled?"queued":"pending",error:"",createdAt:now(),scheduledAt:now(),
    metadata:JSON.stringify({confirmedSlot:confirmed,sourceReplyId:reply.id,timezone:s.profile.timezone,requiresReview:false,routine:true})};
  if(/^(?:what (?:is this|would you like to (?:talk|chat)) about|what(?:'s| is) your goal|how long (?:is|would be) the call)[?.! ]*$/i.test(reply.body.trim()))
    return {id:id(),campaignId:campaign.id,campaignTitle:campaign.title,contactId:c.id,contactName:c.name,kind:"reply",channel:campaign.channel,
      subject:"Re: A conversation",body:`My goal is: ${campaign.goal}\nI’m asking for a ${rules(s).durationMinutes}-minute conversation to learn from your perspective. There is no commitment beyond the call.\n${s.profile.name.split(" ")[0]}`,
      status:campaign.mode==="auto"&&s.profile.liveEnabled?"queued":"pending",error:"",createdAt:now(),scheduledAt:now(),
      metadata:JSON.stringify({sourceReplyId:reply.id,timezone:s.profile.timezone,requiresReview:false,routine:true})};
  // Closed allowlist: never manufacture personal facts or commitments from model output.
  if (!/^(?:hi[,.! ]*)?(?:yes[,.! ]*)?(?:i(?:'d| would) (?:love|like) to (?:chat|talk|meet)|(?:happy|glad) to (?:chat|talk|meet)|(?:when|what time) (?:are you free|works for you)|let'?s (?:chat|talk|meet))[?.! ]*$/i.test(reply.body.trim()) || !slots.length) return;
  const offered = slots.slice(0, 3);
  return { id: id(), campaignId: campaign.id, campaignTitle: campaign.title, contactId: c.id, contactName: c.name,
    kind: "reply", channel: campaign.channel, subject: "Re: A conversation",
    body: `Thanks for getting back to me. Would any of these times work for a ${rules(s).durationMinutes}-minute call?\n${offered.map(x => x.label).join("\n")}\nPlease confirm the full date, time and timezone, or suggest another time.\n${s.profile.name.split(" ")[0]}`,
    status: campaign.mode === "auto" && s.profile.liveEnabled ? "queued" : "pending", error: "", createdAt: now(), scheduledAt: now(),
    metadata: JSON.stringify({ offeredSlots: offered, timezone: s.profile.timezone, sourceReplyId: reply.id, requiresReview: false, routine: true }) };
}
export function groundedOutreach(s: State,c:Contact,kind:string):Action|undefined {
  const campaign=findCampaign(s,c.campaignId);
  if(campaign.mode!=="auto"||kind==="reply"||evidenceStatus(s,c)!=="verified_by_owner")return;
  const first=c.name.split(" ")[0].slice(0,25),sender=s.profile.name.split(" ")[0].slice(0,25);
  const body=kind==="connection_request"
    ? `Hi ${first}, I’m ${sender}. My goal: ${campaign.goal.slice(0,60)}. I'd value your perspective. Open to connecting?`
    : kind==="followup"
      ? `Hi ${first}, a brief follow-up on my request for a conversation. No pressure if it is not relevant or the timing is wrong. Let me know if you prefer no further messages.\n${sender}`
      : `Hi ${first},\nI’m ${sender}. Your work as ${c.role} at ${c.company} seems relevant to my goal: ${campaign.goal}\nWould you be open to a ${rules(s).durationMinutes}-minute conversation to share your perspective? No worries if not.\n${sender}`;
  return {id:id(),campaignId:campaign.id,campaignTitle:campaign.title,contactId:c.id,contactName:c.name,kind,channel:campaign.channel,
    subject:`A conversation about ${campaign.title}`.slice(0,200),body,status:s.profile.liveEnabled?"queued":"pending",error:"",createdAt:now(),scheduledAt:now(),metadata:JSON.stringify({groundedTemplate:true}),
    ...(campaign.channel === "instagram" ? { recipientUrl: c.instagramUrl || "" } : {})};
}
export function briefing(s: State, c: Contact) {
  const campaign = findCampaign(s, c.campaignId), e = s.evidence?.[c.id];
  const history = [
    ...s.actions.filter(a => a.contactId === c.id && a.status === "sent" && a.kind !== "calendar_event").map(a => ({ at: a.completedAt || a.createdAt, text: `You: ${a.body}` })),
    ...s.replies.filter(r => r.contactId === c.id).map(r => ({ at: r.createdAt, text: `${c.name}: ${r.body}` })),
  ].sort((a, b) => a.at.localeCompare(b.at)).slice(-12);
  return `${c.name} — ${c.role}, ${c.company}\nEvidence: ${evidenceStatus(s, c)}${e ? `; owner checked ${e.verifiedAt}. Source claims: ${e.roleQuote}` : "; role and credentials uncertain."}\nGoal: ${campaign.goal}\nRelevance (owner/research supplied, not independently guaranteed): ${e?.fitReason || c.rationale}\nConversation:\n${history.map(x => `${x.at} ${x.text}`).join("\n")}\nSuggested questions:\nWhat are you focusing on in your current work?\nWhat would you suggest for someone pursuing this goal?\nWhat is a useful next step after this conversation?\nNo prior relationship or unlisted credentials are assumed.`;
}
export function updateCall(s: State, a: Action) {
  if (a.kind !== "calendar_event" || a.status !== "sent" || !a.providerId) return;
  const m = metadata(a), c = s.contacts.find(c => c.id === a.contactId);
  if (!c) return;
  const validLink = (value: unknown) => typeof value === "string" && /^https:\/\/[^\s]+$/.test(value) ? value : "";
  const joinUrl = validLink(m.joinUrl), eventUrl = validLink(m.eventUrl);
  const callable = Boolean(joinUrl && eventUrl);
  const call: Call = { id: a.id, contactId: c.id, contactName: c.name, attendee: typeof m.attendee==="string"?m.attendee:c.email, start: String(m.start), end: String(m.end),
    timezone: String(m.timezone), providerId: a.providerId, eventUrl, joinUrl, status: callable ? "confirmed" : "conference_pending",
    briefing: briefing(s, c), sources: c.sourceUrl ? [c.sourceUrl] : [] };
  s.calls ||= [];
  const index = s.calls.findIndex(x => x.id === a.id);
  if (index < 0) s.calls.push(call); else s.calls[index] = call;
  notify(s, `booking:${a.id}`, callable ? "Your call is confirmed" : "Invitation created; provider links pending",
    `${c.name} · ${call.start} (${call.timezone}). ${callable ? "Join using the verified provider link." : "Do not create another invitation. Check the calendar event for its conference status."}`, callable ? joinUrl : "");
}
export function reminders(s: State) {
  for (const call of s.calls || []) {
    const left = Date.parse(call.start) - Date.now();
    if (call.status === "confirmed" && call.joinUrl && left > 0 && left <= 3600000)
      notify(s, `reminder:${call.id}`, "Your call starts within an hour", `${call.contactName} · ${call.start} (${call.timezone})`, call.joinUrl);
  }
}
export function journey(s: State) {
  return GetJourneyResponse.parse({
    delegation: rules(s), usage: { ...usage(s), model: MODEL, tokenLimit: rules(s).dailyAiTokens, toolLimit: rules(s).dailyToolCalls,
      note: `UTC daily limits. Gmail sync used ${usage(s).syncToolCalls||0}/${syncToolLimit(s)} tools; at least 60% is reserved for other work. ${s.syncRetryAfter?`Next background sync: ${s.syncRetryAfter}. `:""}Reservations include input/output upper bounds; failures remain charged. No model fallback. Not a dollar invoice.` },
    calls: (s.calls || []).map(call => ({ ...call, briefing: s.contacts.some(c => c.id === call.contactId) ? briefing(s, s.contacts.find(c => c.id === call.contactId)!) : call.briefing })),
    notifications: s.notifications || [],
    blockers: [...(!s.google ? ["Google authorization is unavailable. Connect a configured Google OAuth client; provider delivery has not been verified."] : []),
      ...(s.google?.error ? [s.google.error] : []),
      ...(!s.device || Date.now() - Date.parse(s.device.lastSeen) >= 90000 ? ["LinkedIn and experimental Instagram require the paired Chrome companion online. Instagram replies must be imported manually in Inbox."] : []),
      ...(!rules(s).approved ? ["Approve delegation boundaries before live work."] : [])],
    conversations: s.contacts.map(c => {
      const campaign = findCampaign(s, c.campaignId), reply = latestReply(s, c.id);
      const messages = [
        ...s.actions.filter(a => a.contactId === c.id).map(a => ({ id: a.id, direction: "outbound", body: a.body, status: a.status, createdAt: a.completedAt || a.createdAt, providerId: a.providerId || "", threadId: a.threadId || "" })),
        ...s.replies.filter(r => r.contactId === c.id).map(r => ({ id: r.id, direction: "inbound", body: r.body, status: "received", createdAt: r.createdAt, providerId: r.providerId || "", threadId: r.threadId || "" })),
      ].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
      return { contactId: c.id, contactName: c.name, campaignId: campaign.id, goal: campaign.title, channel: campaign.channel, mode: campaign.mode,
        status: c.excluded ? "stopped" : s.actions.some(a => a.contactId === c.id && a.status === "uncertain") ? "delivery_uncertain" :
          reply && campaign.mode === "manual" ? "Your turn · review the editable draft in Approvals" : reply ? "Agent handling reply or awaiting exception review" : "Awaiting reply",
        evidenceStatus: evidenceStatus(s, c), messages };
    }),
  });
}
