import { createHash } from "node:crypto";
import { type State, type Action, HttpError } from "./store";
import { metadata } from "./calendar-safety";

const digest = (value: string) => createHash("sha256").update(value).digest("hex");
export type CalendarRequest = NonNullable<Action["calendarRequest"]>;
export type ProviderEvent = {
  id?: string; status?: string; summary?: string; description?: string;
  organizer?: { email?: string; self?: boolean };
  attendees?: { email?: string }[];
  start?: { dateTime?: string }; end?: { dateTime?: string };
  extendedProperties?: { private?: Record<string, string> };
  htmlLink?: string; hangoutLink?: string;
  conferenceData?: { entryPoints?: { entryPointType: string; uri: string }[] };
};
export function calendarRequest(s: State, a: Action, attendee: string): CalendarRequest {
  if (!s.google) throw new HttpError(409, "Connect the original Google account before checking this invitation.");
  const m = metadata(a);
  return {
    owner: s.profile.id, account: s.google.email.toLowerCase(),
    connection: digest(s.google.encrypted), calendarId: s.google.email.toLowerCase(),
    eventId: digest(a.id).slice(0, 40),
    marker: digest(JSON.stringify([s.profile.id, a.id, a.contactId, a.campaignId])),
    attendee: attendee.toLowerCase(), start: String(m.start), end: String(m.end),
    title: String(m.title), description: a.body,
  };
}
export function originalCalendarRequest(s: State, a: Action) {
  const r = a.calendarRequest, c = s.contacts.find(c => c.id === a.contactId);
  if (!r || !c || !s.google ||
      !Object.entries(calendarRequest(s, a, c.email)).every(([key,value])=>r[key as keyof CalendarRequest]===value))
    throw new HttpError(409, "Original booking identity is missing or changed. Restore the original Google connection and meeting details, or inspect Google manually. No invitation was resent.");
  return r;
}
export function compareCalendarEvent(r: CalendarRequest, e: ProviderEvent): string | undefined {
  if (e.status !== "confirmed") return "The event is missing, cancelled or not confirmed.";
  const sameInstant = (a: string | undefined, b: string) =>
    Boolean(a && Number.isFinite(Date.parse(a)) && Date.parse(a) === Date.parse(b));
  if (e.id !== r.eventId || e.organizer?.self !== true ||
      e.organizer.email?.toLowerCase() !== r.account ||
      e.extendedProperties?.private?.introkindBooking !== r.marker ||
      e.summary !== r.title || (e.description || "") !== r.description ||
      e.attendees?.length !== 1 || e.attendees[0].email?.toLowerCase() !== r.attendee ||
      !sameInstant(e.start?.dateTime, r.start) || !sameInstant(e.end?.dateTime, r.end))
    return "The provider event does not match the original account, attendee, time or booking identity.";
  return undefined;
}
export function eventLinks(e: ProviderEvent) {
  return { eventUrl: e.htmlLink || "", joinUrl: e.hangoutLink ||
    e.conferenceData?.entryPoints?.find(p => p.entryPointType === "video")?.uri || "" };
}
