import { z } from "zod/v4";
import { HttpError, type Action, type State, type Reply } from "./store";

const instant = z.iso.datetime({ offset: true });
const slotSchema = z.object({ start: instant, end: instant, label: z.string() }).strict();
export type Slot = z.infer<typeof slotSchema>;
export function timezone(value: string) {
  if (!value || !/^(?:UTC|[A-Za-z_+-]+\/[A-Za-z_+/-]+)$/.test(value)) throw new HttpError(409, "Review the meeting timezone.");
  try { new Intl.DateTimeFormat("en", { timeZone: value }).format(); }
  catch { throw new HttpError(409, "Review the meeting timezone."); }
  return value;
}
export function interval(start: string, end: string, clock = Date.now()) {
  if (!instant.safeParse(start).success || !instant.safeParse(end).success ||
      Date.parse(start) <= clock || Date.parse(end) - Date.parse(start) < 60000 ||
      Date.parse(end) - Date.parse(start) > 7200000) {
    throw new HttpError(409, "Choose a future meeting between 1 minute and 2 hours long.");
  }
}
export function metadata(a: Action): Record<string, unknown> {
  try { const m = JSON.parse(a.metadata); return m && typeof m === "object" && !Array.isArray(m) ? m : {}; }
  catch { return {}; }
}
export function latestReply(s: State, contactId: string) {
  return s.replies.filter(r => r.contactId === contactId)
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))[0];
}
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
// Deliberately narrow language support: unfamiliar wording needs a person, not
// another model's interpretation. Require the full local date, time and zone.
function slotExpression(slot: Slot, zone: string) {
  const d = new Date(slot.start);
  const part = (options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-GB", { ...options, timeZone: zone }).format(d);
  const day = part({ day: "numeric" }), month = part({ month: "long" }), year = part({ year: "numeric" });
  const shortMonth = part({ month: "short" });
  const weekday = part({ weekday: "long" }), shortDay = part({ weekday: "short" });
  const time = part({ hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
  const date = `(?:(?:${weekday}|${shortDay})[, ]+)?${day} (?:${month}|${shortMonth}) ${year}`;
  return `${date}(?:,? at |,? )${escape(time)}(?:\\s*[–-]\\s*\\d{2}:\\d{2})?\\s*\\(?${escape(zone)}\\)?`;
}
export function bodyOffers(body: string, slot: Slot, zone: string) {
  if (/\b(not|never|cannot|can't|unavailable|busy|unless|maybe|tentative)\b|^[>"]|[“”]/im.test(body)) return false;
  // An end time, when present, must be the actual slot end, not invented metadata.
  const endTime = new Intl.DateTimeFormat("en-GB", { timeZone: zone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(slot.end));
  const expression = slotExpression(slot, zone).replace("\\d{2}:\\d{2}", escape(endTime));
  return new RegExp(`\\b${expression}(?=$|[\\s.,;!?])`, "i").test(body);
}
export function confirms(body: string, slot: Slot, zone: string) {
  // No quoted history, questions, alternatives, instructions, or negations can
  // match this entire-sentence allowlist.
  const expression = slotExpression(slot, zone).replace("(?:\\s*[–-]\\s*\\d{2}:\\d{2})?", "");
  return new RegExp(`^(?:yes[,!]?\\s+)?${expression} (?:works(?: for me)?|is good(?: for me)?|is confirmed|please)[.!]?$`, "i").test(body.trim());
}
export function offeredSlots(s: State, contactId: string, reply?: Reply): Slot[] {
  const offer = s.actions.filter(a => a.contactId === contactId && a.status === "sent" &&
    a.kind !== "calendar_event" && (!reply || Date.parse(a.completedAt || a.createdAt) <= Date.parse(reply.createdAt)) &&
    Array.isArray(metadata(a).offeredSlots) && (metadata(a).offeredSlots as unknown[]).length > 0)
    .sort((a, b) => Date.parse(b.completedAt || b.createdAt) - Date.parse(a.completedAt || a.createdAt))[0];
  if (!offer || metadata(offer).timezone !== s.profile.timezone) return [];
  const parsed = z.array(slotSchema).max(3).safeParse(metadata(offer).offeredSlots);
  if (!parsed.success) return [];
  const supported = parsed.data.every(slot => {
    try { interval(slot.start, slot.end); return bodyOffers(offer.body, slot, timezone(s.profile.timezone)); }
    catch { return false; }
  });
  return supported ? parsed.data : [];
}
export function needsIndependentReview(body: string) {
  return /\b(bank|passport|password|secret|pay|payment|fee|guarantee|promise|commit|contract|terms attached|unsubscribe|remove me|do not contact|not interested)\b/i.test(body);
}
export function checkDraft(s: State, contactId: string, kind: string, parsed: {
  body: string; requiresReview?: boolean; confirmedSlotStart?: string | null; offeredSlotStarts?: string[];
}, available: Slot[]) {
  const zone = timezone(s.profile.timezone);
  const reply = kind === "reply" ? latestReply(s, contactId) : undefined;
  const offered = offeredSlots(s, contactId, reply);
  const starts = parsed.offeredSlotStarts || [];
  const proposed = available.filter(slot => starts.includes(slot.start));
  const unsupported = new Set(starts).size !== starts.length || proposed.length !== starts.length ||
    proposed.some(slot => !bodyOffers(parsed.body, slot, zone));
  const confirmed = reply && offered.find(slot => slot.start === parsed.confirmedSlotStart && confirms(reply.body, slot, zone));
  const requiresReview = parsed.requiresReview !== false || unsupported ||
    Boolean(reply && needsIndependentReview(reply.body)) ||
    Boolean(parsed.confirmedSlotStart && !confirmed) ||
    Boolean(kind === "reply" && offered.length && !confirmed);
  return {
    requiresReview,
    offeredSlots: unsupported || requiresReview ? [] : proposed,
    confirmedSlot: requiresReview ? null : confirmed || null,
    sourceReplyId: reply?.id, timezone: zone,
  };
}
export function validateBooking(s: State, a: Action) {
  const m = metadata(a);
  if(s.actions.some(other=>other.id!==a.id&&other.kind==="calendar_event"&&
    other.contactId===a.contactId&&["running","sent","uncertain"].includes(other.status)&&metadata(other).start===m.start))
    throw new HttpError(409,"An invitation for this person and time is already dispatched or needs verification. Do not create a duplicate.");
  if (typeof m.start !== "string" || typeof m.end !== "string" || typeof m.title !== "string" || !m.title.trim()) {
    throw new HttpError(409, "Review the meeting details before booking.");
  }
  interval(m.start, m.end);
  if (typeof m.timezone !== "string" || timezone(m.timezone) !== timezone(s.profile.timezone)) {
    throw new HttpError(409, "The timezone changed or is missing. Propose the meeting again.");
  }
  if (m.origin === "manual" && m.reviewed === true) return { start: m.start, end: m.end, title: m.title, timezone: m.timezone };
  const reply = latestReply(s, a.contactId);
  const slot = offeredSlots(s, a.contactId, reply).find(slot => slot.start === m.start && slot.end === m.end);
  if (m.origin !== "reply" || !reply || reply.id !== m.sourceReplyId || needsIndependentReview(reply.body) ||
      !slot || !confirms(reply.body, slot, m.timezone)) {
    throw new HttpError(409, "No unambiguous acceptance of this offered time. Review the reply and propose a meeting manually.");
  }
  return { start: m.start, end: m.end, title: m.title, timezone: m.timezone };
}
