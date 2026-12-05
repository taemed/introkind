import test, { mock } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { initialState, type Action } from "./store";
import { checkDraft, confirms, interval, offeredSlots, validateBooking, type Slot } from "./calendar-safety";
import { executeGoogle, lookupCalendarEvent, hash } from "./google";
import { calendarRequest, compareCalendarEvent, type ProviderEvent } from "./calendar-reconciliation";

const fixtures = JSON.parse(readFileSync(new URL("../../../../../test-fixtures/orbit-calendar.json", import.meta.url), "utf8")) as {
  id: string; body: string; previouslyOfferedSlots: Slot[]; availableCalendarSlots: Slot[]; confirmation: string | null;
}[];
const slots = fixtures[1].previouslyOfferedSlots;
const exact = fixtures[2].body;
function fixture(body = exact) {
  const s = initialState("synthetic-calendar-test");
  s.google={email:"owner@example.invalid",encrypted:"offline-only",connectedAt:"2027-02-01T00:00:00Z"};
  const offer: Action = {
    id: "offer", campaignId: "goal", campaignTitle: "Synthetic goal", contactId: "person", contactName: "Example",
    kind: "reply", channel: "email", subject: "Chat", body: slots.map(slot => slot.label).join("\n"),
    status: "sent", error: "", createdAt: "2027-02-01T09:00:00Z", completedAt: "2027-02-01T09:01:00Z",
    scheduledAt: "2027-02-01T09:00:00Z", metadata: JSON.stringify({ offeredSlots: slots, timezone: "Europe/London" }),
  };
  s.actions.push(offer);
  s.replies.push({ id: "acceptance", contactId: "person", contactName: "Example", body, channel: "email", createdAt: "2027-02-01T10:00:00Z" });
  const meeting: Action = { ...offer, id: "meeting", kind: "calendar_event", channel: "calendar", status: "queued",
    metadata: JSON.stringify({ start: slots[0].start, end: slots[0].end, title: "Synthetic meeting", sourceReplyId: "acceptance", origin: "reply", timezone: "Europe/London" }) };
  return { s, offer, meeting };
}
test.beforeEach(() => { mock.method(Date, "now", () => Date.parse("2027-02-01T12:00:00Z")); });
test.afterEach(() => mock.restoreAll());

for (const f of fixtures) test(`benchmark regression ${f.id}: model guesses cannot supply consent`, () => {
  const { s, offer, meeting } = fixture(f.body);
  offer.metadata = JSON.stringify({ offeredSlots: f.previouslyOfferedSlots, timezone: s.profile.timezone });
  const result = checkDraft(s, "person", "reply", { body: "Thanks.", requiresReview: false,
    confirmedSlotStart: slots[0].start, offeredSlotStarts: [] }, f.availableCalendarSlots);
  assert.equal(result.confirmedSlot?.start || null, f.confirmation);
  assert.equal(result.requiresReview, !f.confirmation);
  if (f.confirmation) assert.doesNotThrow(() => validateBooking(s, meeting));
  else assert.throws(() => validateBooking(s, meeting), /unambiguous/);
  assert.equal(s.profile.liveEnabled, false);
});
test("single-slot vague, negative, quoted, alternative and timezone-less replies require review", () => {
  for (const body of ["Yes, that works.", "The first one.", "Tuesday works.", "10:00 works for me.",
    "Tuesday 9 February 2027 at 10:00 works for me.", `Not ${exact}`, `${exact} Or Thursday?`,
    `> ${exact}`, `"${exact}"`, `${exact} Please pay a fee first.`, exact.replace("works for me.", "does not work.")]) {
    const { s, offer, meeting } = fixture(body);
    offer.metadata = JSON.stringify({ offeredSlots: [slots[0]], timezone: s.profile.timezone });
    assert.equal(confirms(body, slots[0], s.profile.timezone), false, body);
    assert.throws(() => validateBooking(s, meeting), /unambiguous/, body);
  }
});
test("model review flags, missing flags, and sensitive replies fail closed", () => {
  for (const requiresReview of [undefined, true]) {
    const { s } = fixture();
    assert.equal(checkDraft(s, "person", "reply", { body: "Thanks.", requiresReview, confirmedSlotStart: slots[0].start }, []).confirmedSlot, null);
  }
  const { s } = fixture("Please send your bank account number and passport scan first.");
  assert.equal(checkDraft(s, "person", "reply", { body: "Thanks.", requiresReview: false }, []).requiresReview, true);
});
test("unsupported, unmentioned, duplicate and mismatched offered slots cannot become evidence", () => {
  for (const starts of [["2030-01-01T00:00:00Z"], [slots[0].start], [slots[0].start, slots[0].start]]) {
    const { s } = fixture();
    const result = checkDraft(s, "person", "reply", { body: "How about next week?", requiresReview: false, offeredSlotStarts: starts }, slots);
    assert.equal(result.requiresReview, true);
    assert.deepEqual(result.offeredSlots, []);
  }
  const { s, offer } = fixture();
  for (const body of [`I cannot do ${slots[0].label}`, `> ${slots[0].label}`, `Maybe ${slots[0].label}`]) {
    const result = checkDraft(s, "person", "email", { body, requiresReview: false, offeredSlotStarts: [slots[0].start] }, slots);
    assert.equal(result.requiresReview, true);
    assert.deepEqual(result.offeredSlots, []);
  }
  for (const metadata of ['{"offeredSlots":{}}', '{"offeredSlots":[{"start":"tomorrow"}]}', "{",
    JSON.stringify({ offeredSlots: [{ ...slots[0], end: "2027-02-09T12:00:00Z" }], timezone: s.profile.timezone })]) {
    offer.metadata = metadata;
    assert.deepEqual(offeredSlots(s, "person", s.replies[0]), []);
  }
});
test("a valid explicit offer is retained and edited text cannot support old metadata", () => {
  const { s, offer } = fixture();
  const result = checkDraft(s, "person", "email", { body: slots[0].label, requiresReview: false, offeredSlotStarts: [slots[0].start] }, slots);
  assert.equal(result.requiresReview, false);
  assert.deepEqual(result.offeredSlots, [slots[0]]);
  offer.body = "Let's talk sometime.";
  assert.deepEqual(offeredSlots(s, "person", s.replies[0]), []);
});
test("new replies, newer offers, unsent offers, changed zones and legacy metadata block booking", () => {
  for (const change of [
    ({ s }: ReturnType<typeof fixture>) => s.replies.push({ ...s.replies[0], id: "new-reply", body: "Actually, no.", createdAt: "2027-02-01T11:00:00Z" }),
    ({ s, offer }: ReturnType<typeof fixture>) => s.actions.push({ ...offer, id: "new-offer", completedAt: "2027-02-01T09:30:00Z", body: slots[1].label, metadata: JSON.stringify({ offeredSlots: [slots[1]], timezone: s.profile.timezone }) }),
    ({ offer }: ReturnType<typeof fixture>) => { offer.status = "pending"; },
    ({ s }: ReturnType<typeof fixture>) => { s.profile.timezone = "America/New_York"; },
    ({ meeting }: ReturnType<typeof fixture>) => { meeting.metadata = JSON.stringify({ start: slots[0].start, end: slots[0].end, title: "Legacy" }); },
  ]) { const f = fixture(); change(f); assert.throws(() => validateBooking(f.s, f.meeting)); }
});
test("manual proposals need explicit approval, and invalid intervals/timezones are blocked", () => {
  const { s, meeting } = fixture("Yes, that works.");
  const m = { start: slots[0].start, end: slots[0].end, title: "Reviewed manually", origin: "manual", timezone: s.profile.timezone, reviewed: false };
  meeting.metadata = JSON.stringify(m);
  assert.throws(() => validateBooking(s, meeting));
  meeting.metadata = JSON.stringify({ ...m, reviewed: true });
  assert.doesNotThrow(() => validateBooking(s, meeting));
  for (const [start, end] of [["2020-01-01T00:00:00Z", slots[0].end], [slots[0].start, slots[0].start],
    [slots[0].start, "2027-02-09T10:00:30Z"], [slots[0].start, "2027-02-09T13:00:00Z"],
    ["2027-02-09T10:00:00", slots[0].end], ["invalid", slots[0].end]]) assert.throws(() => interval(start, end));
  s.profile.timezone = "invalid";
  assert.throws(() => validateBooking(s, meeting), /timezone/);
});
test("execution rechecks availability and timezone before an entirely stubbed event request", async () => {
  const contact = { id: "person", campaignId: "goal", name: "Example", role: "", company: "", email: "nobody@example.invalid",
    linkedinUrl: "", rationale: "", sourceUrl: "", score: 0, status: "replied", excluded: false, createdAt: "2027-02-01T00:00:00Z" };
  for (const response of [{}, { calendars: {} }, { calendars: { primary: { errors: [{}], busy: [] } } },
    { calendars: { primary: {} } }, { calendars: { primary: { busy: [{}] } } },
    { calendars: { primary: { busy: [] } } }]) {
    const { s, meeting } = fixture();
    const calls: { url: string; data: Record<string, any> }[] = [];
    const request = async <T>(_s: unknown, url: string, init: RequestInit = {}): Promise<T> => {
      calls.push({ url, data: JSON.parse(String(init.body)) });
      return (url.includes("freeBusy") ? response : { id: hash(meeting.id).slice(0,40) }) as T;
    };
    const options = { request, beforeCalendarDispatch: async () => { validateBooking(s, meeting); } };
    const primary = response.calendars?.primary;
    const available = Boolean(primary && Array.isArray(primary.busy) && primary.busy.length === 0 && !primary.errors);
    if (available) {
      assert.equal(await executeGoogle(s, meeting, contact, options), hash(meeting.id).slice(0,40));
      assert.equal(calls.length, 2);
      assert.equal(calls[1].data.start.timeZone, "Europe/London");
      assert.equal(calls[1].data.start.dateTime, slots[0].start);
    } else {
      await assert.rejects(executeGoogle(s, meeting, contact, options), /available/);
      assert.equal(calls.length, 1);
    }
    assert.equal(calls[0].data.timeZone, s.profile.timezone);
    s.profile.timezone = "America/New_York";
    await assert.rejects(executeGoogle(s, meeting, contact, options), /timezone|cannot be resent/);
    assert.equal(calls.length, available ? 2 : 1);
  }
});
test("a reply or pause during the availability lookup prevents event dispatch", async () => {
  const { s, meeting } = fixture();
  const contact = { id: "person", campaignId: "goal", name: "Example", role: "", company: "", email: "nobody@example.invalid",
    linkedinUrl: "", rationale: "", sourceUrl: "", score: 0, status: "replied", excluded: false, createdAt: "2027-02-01T00:00:00Z" };
  let calls = 0;
  const request = async <T>(): Promise<T> => {
    calls++;
    s.replies.push({ ...s.replies[0], id: "new", body: "Actually, no.", createdAt: "2027-02-01T11:00:00Z" });
    return { calendars: { primary: { busy: [] } } } as T;
  };
  await assert.rejects(executeGoogle(s, meeting, contact, {
    request, beforeCalendarDispatch: async () => { validateBooking(s, meeting); },
  }), /unambiguous/);
  assert.equal(calls, 1);
  s.replies.pop();
  await assert.rejects(executeGoogle(s, meeting, contact, {
    request: async <T>(): Promise<T> => { calls++; return { calendars: { primary: { busy: [] } } } as T; },
    beforeCalendarDispatch: async () => { throw new Error("Live actions are off."); },
  }), /Live actions are off/);
  assert.equal(calls, 2);
});
function providerFixture() {
  const {s,meeting}=fixture();
  s.contacts.push({id:"person",campaignId:"goal",name:"Example",role:"",company:"",email:"person@example.invalid",
    linkedinUrl:"",rationale:"",sourceUrl:"",score:0,status:"replied",excluded:false,createdAt:"2027-02-01T00:00:00Z"});
  meeting.calendarRequest=calendarRequest(s,meeting,s.contacts[0].email);
  const r=meeting.calendarRequest;
  const event:ProviderEvent={id:r.eventId,status:"confirmed",summary:r.title,description:r.description,
    organizer:{self:true,email:r.account},attendees:[{email:r.attendee}],
    start:{dateTime:r.start},end:{dateTime:r.end},extendedProperties:{private:{introkindBooking:r.marker}},
    htmlLink:"https://calendar.google.com/fixture",hangoutLink:"https://meet.google.com/fixture"};
  return {s,meeting,r,event};
}
test("provider comparison requires the exact owner event, attendee, interval and intended content",()=>{
  const {r,event}=providerFixture();
  assert.equal(compareCalendarEvent(r,event),undefined);
  const variants:ProviderEvent[]=[
    {},{...event,status:"cancelled"},{...event,status:"tentative"},{...event,id:"other"},
    {...event,organizer:{self:true,email:"another@example.invalid"}},{...event,organizer:{self:false,email:r.account}},
    {...event,attendees:[]},{...event,attendees:[{email:"other@example.invalid"}]},
    {...event,attendees:[{email:r.attendee},{email:"extra@example.invalid"}]},
    {...event,start:{dateTime:r.end}},{...event,end:{dateTime:r.start}},
    {...event,start:{}},{...event,summary:"Other title"},{...event,description:"Other purpose"},
    {...event,extendedProperties:{private:{introkindBooking:"different-action"}}},
  ];
  for(const variant of variants)assert.ok(compareCalendarEvent(r,variant));
  assert.equal(compareCalendarEvent(r,{...event,start:{dateTime:new Date(r.start).toISOString()}}),undefined);
});
test("read-only lookup targets the exact original calendar/event and never lists or writes",async()=>{
  const {s,meeting,event,r}=providerFixture();
  let calls=0;
  const request=async<T>(_s:unknown,url:string,init:RequestInit={}):Promise<T>=>{
    calls++;assert.equal(init.method,"GET");assert.equal(init.body,undefined);
    assert.equal(url,`calendar/v3/calendars/${encodeURIComponent(r.calendarId)}/events/${r.eventId}`);
    return event as T;
  };
  assert.deepEqual(await lookupCalendarEvent(s,meeting,request),{providerId:r.eventId,eventUrl:event.htmlLink,joinUrl:event.hangoutLink});
  assert.equal(calls,1);
  s.google!.email="another@example.invalid";
  await assert.rejects(lookupCalendarEvent(s,meeting,request),/identity/);
  assert.equal(calls,1);
  s.google!.email=r.account;s.google!.encrypted="different-authorization";
  await assert.rejects(lookupCalendarEvent(s,meeting,request),/identity/);
  assert.equal(calls,1);
});
test("missing, inaccessible, mismatched and legacy events cannot be adopted",async()=>{
  const {s,meeting,event}=providerFixture();
  for(const value of [{},{...event,status:"cancelled"},{...event,summary:"Unrelated"}])
    await assert.rejects(lookupCalendarEvent(s,meeting,async<T>()=>value as T),/uncertain/);
  for(const status of [403,404,410,500])
    await assert.rejects(lookupCalendarEvent(s,meeting,async()=>{throw new Error(`Fixture Google ${status}`);}),new RegExp(String(status)));
  delete meeting.calendarRequest;
  await assert.rejects(lookupCalendarEvent(s,meeting,async<T>()=>event as T),/identity/);
});
test("an already dispatched event cannot perform availability checks or another invitation",async()=>{
  const {s,meeting}=providerFixture();let calls=0;
  await assert.rejects(executeGoogle(s,meeting,s.contacts[0],{
    request:async<T>()=>{calls++;return {} as T;},beforeCalendarDispatch:async()=>{},
  }),/cannot be resent/);
  assert.equal(calls,0);
});
test("an unexpected create-response event ID is not accepted as confirmation",async()=>{
  const {s,meeting}=providerFixture();delete meeting.calendarRequest;
  let calls=0;
  await assert.rejects(executeGoogle(s,meeting,s.contacts[0],{
    request:async<T>(_s:unknown,url:string):Promise<T>=>{
      calls++;return (url.includes("freeBusy")?{calendars:{primary:{busy:[]}}}:{id:"unrelated-event"}) as T;
    },beforeCalendarDispatch:async()=>{},
  }),/exact requested event/);
  assert.equal(calls,2);assert.ok(meeting.calendarRequest);
});
