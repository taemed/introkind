import { useState } from "react";
import {
  Activity, ArrowDownLeft, ArrowUpRight, CalendarDays, Check, CheckCheck,
  ChevronDown, CircleAlert, Clock3, Command, ExternalLink, Filter, Inbox,
  Layers3, Search, ShieldCheck, Sparkles, X,
} from "lucide-react";
import "./bookingresolver.css";

type BookingCase = {
  name: string;
  role: string;
  initials: string;
  accent: string;
  state: "Unclear" | "Needs reply" | "Resolved";
  headline: string;
  received: string;
  excerpt: string;
  channel: string;
};

const cases: BookingCase[] = [
  {
    name: "Maya Chen",
    role: "VP, Product · Linear",
    initials: "MC",
    accent: "coral",
    state: "Unclear",
    headline: "“Thursday afternoon works!”",
    received: "12 min ago",
    excerpt: "Thursday is open on your work calendar, but blocked as focus time on Personal. No time was mentioned in the reply.",
    channel: "Email thread",
  },
  {
    name: "Noah Williams",
    role: "Founder · Fieldnotes",
    initials: "NW",
    accent: "mint",
    state: "Needs reply",
    headline: "“Could we do sometime next week?”",
    received: "1 hr ago",
    excerpt: "A broad yes, without a day or time. Orbit has not created an event or sent an invitation.",
    channel: "Email thread",
  },
  {
    name: "Priya Nair",
    role: "Design Director · Arc",
    initials: "PN",
    accent: "gold",
    state: "Unclear",
    headline: "“That slot should be fine.”",
    received: "Yesterday",
    excerpt: "The reply refers to a proposed time, but two different invitations exist in this conversation.",
    channel: "LinkedIn handoff",
  },
  {
    name: "Elliot Park",
    role: "Partner · Northstar",
    initials: "EP",
    accent: "blue",
    state: "Resolved",
    headline: "“Perfect, see you then.”",
    received: "Yesterday",
    excerpt: "Confirmed against the original proposal. No duplicate invite found.",
    channel: "Email thread",
  },
];

const slots = [
  { day: "THU", date: "19", time: "2:30 PM", note: "Work calendar · free", tone: "free" },
  { day: "THU", date: "19", time: "3:00 PM", note: "Personal · focus block", tone: "busy" },
  { day: "THU", date: "19", time: "4:00 PM", note: "Work calendar · free", tone: "free" },
];

export function BookingResolver() {
  const [selected, setSelected] = useState(0);
  const [filter, setFilter] = useState("All cases");
  const [chosenSlot, setChosenSlot] = useState<number | null>(null);
  const [notice, setNotice] = useState("");
  const [search, setSearch] = useState("");
  const [showCalendars, setShowCalendars] = useState(false);
  const item = cases[selected];
  const visibleCases = cases.filter((c) =>
    (filter === "All cases" || c.state === filter) &&
    `${c.name} ${c.headline}`.toLowerCase().includes(search.toLowerCase()),
  );

  const resolve = (message: string) => {
    setNotice(message);
    window.setTimeout(() => setNotice(""), 3600);
  };

  return (
    <main className="br-app">
      <aside className="br-rail">
        <div className="br-brand"><span className="br-orbit-mark"><i /><i /><i /></span><span>orbit</span></div>
        <div className="br-workspace"><span className="br-workspace-dot">A</span><span>Alex Morgan</span><ChevronDown size={14} /></div>
        <div className="br-nav-label">WORKSPACE</div>
        <button className="br-nav-item"><Activity size={17} />Overview</button>
        <button className="br-nav-item"><Layers3 size={17} />Goals</button>
        <button className="br-nav-item br-nav-active"><Inbox size={17} />Conversations<span className="br-nav-count">3</span></button>
        <button className="br-nav-item"><CalendarDays size={17} />Calendar</button>
        <div className="br-rail-bottom">
          <div className="br-presence"><span /> Orbit is watching for replies</div>
          <button className="br-user"><span className="br-user-avatar">AM</span><span><b>Alex Morgan</b><small>Personal workspace</small></span><ChevronDown size={14} /></button>
        </div>
      </aside>

      <section className="br-main">
        <header className="br-topbar">
          <div className="br-breadcrumb">Workspace <span>/</span> Conversations <span>/</span> <b>Booking review</b></div>
          <div className="br-top-actions"><span className="br-live"><i /> All systems clear</span><button aria-label="Search" className="br-icon-button"><Command size={16} /></button><span className="br-help">⌘ K</span><button className="br-mini-avatar">AM</button></div>
        </header>
        <div className="br-content">
          <div className="br-heading">
            <div>
              <div className="br-eyebrow"><span className="br-eyebrow-line" /> THE HUMAN CHECKPOINT</div>
              <h1>Booking review<span>.</span></h1>
              <p>Orbit pauses when a reply leaves room for interpretation. You choose what happens next.</p>
            </div>
            <button className="br-calendar-selector" onClick={() => setShowCalendars(!showCalendars)}>
              <span className="br-google-g">G</span><span><small>AVAILABILITY FROM</small><b>2 calendars</b></span><ChevronDown size={15} />
            </button>
          </div>

          {showCalendars && <div className="br-calendar-pop"><strong>Checking availability across</strong><label><input type="checkbox" defaultChecked /> Work · alex@studio.com</label><label><input type="checkbox" defaultChecked /> Personal · alex.morgan@gmail.com</label><button onClick={() => { setShowCalendars(false); resolve("Calendar sources updated"); }}>Apply calendars</button></div>}
          <section className="br-summary">
            <div className="br-summary-icon"><ShieldCheck size={20} /></div>
            <div className="br-summary-copy"><b>No invitations sent without a clear yes.</b><span>Every uncertain reply stays here until you resolve it. Orbit never retries by creating another event.</span></div>
            <div className="br-summary-stat"><strong>03</strong><span>OPEN CASES</span></div>
            <div className="br-summary-divider" />
            <div className="br-summary-stat"><strong>01</strong><span>RESOLVED TODAY</span></div>
          </section>

          <div className="br-workbench">
            <section className="br-queue">
              <div className="br-queue-head">
                <div><span className="br-section-kicker">YOUR ATTENTION</span><h2>Cases <span>04</span></h2></div>
                <button className="br-filter-btn" onClick={() => setFilter(filter === "All cases" ? "Unclear" : filter === "Unclear" ? "Needs reply" : "All cases")}><Filter size={14} />{filter}<ChevronDown size={13} /></button>
              </div>
              <label className="br-search"><Search size={15} /><input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Find a conversation" /><span>⌘ /</span></label>
              <div className="br-case-list">
                {visibleCases.map((c) => {
                  const index = cases.indexOf(c);
                  return <button key={c.name} onClick={() => { setSelected(index); setChosenSlot(null); setNotice(""); }} className={`br-case ${selected === index ? "br-case-selected" : ""}`}>
                    <span className={`br-case-avatar ${c.accent}`}>{c.initials}</span>
                    <span className="br-case-copy">
                      <span className="br-case-top"><b>{c.name}</b><time>{c.received}</time></span>
                      <span className="br-case-role">{c.role}</span>
                      <span className="br-case-subject">{c.headline}</span>
                      <span className="br-case-bottom"><i className={`br-state-dot ${c.state === "Resolved" ? "resolved" : ""}`} />{c.state}<span>·</span>{c.channel}</span>
                    </span>
                  </button>;
                })}
                {visibleCases.length === 0 && <div className="br-empty">No cases match that search.</div>}
              </div>
              <div className="br-queue-foot">Showing {visibleCases.length} of 4 conversations <button onClick={() => { setFilter("All cases"); setSearch(""); }}>Clear filters</button></div>
            </section>

            <section className="br-detail">
              <div className="br-detail-head">
                <div className="br-person">
                  <span className={`br-case-avatar br-detail-avatar ${item.accent}`}>{item.initials}</span>
                  <div><h2>{item.name}</h2><p>{item.role} <span>·</span> {item.channel}</p></div>
                </div>
                <button className="br-more">•••</button>
              </div>
              <div className="br-thread">
                <div className="br-thread-date"><span /> THURSDAY, JUNE 12 <span /></div>
                <div className="br-message br-message-out">
                  <div className="br-msg-meta"><span className="br-msg-orbit">O</span> Orbit <span>·</span> 10:18 AM <small>Sent</small></div>
                  <p>Would Thursday at 2:30 or 4:00 PM work for a quick intro? Either is easy on my end.</p>
                </div>
                <div className="br-message br-message-in">
                  <div className="br-msg-meta"><span className={`br-tiny-avatar ${item.accent}`}>{item.initials}</span> {item.name.split(" ")[0]} <span>·</span> 10:42 AM</div>
                  <p>{item.headline}</p>
                </div>
                <div className="br-interpretation">
                  <div className="br-ai-mark"><Sparkles size={14} /></div>
                  <div><b>Orbit held this booking</b><p>{item.excerpt}</p></div>
                  <span className="br-confidence">Not enough evidence</span>
                </div>
              </div>
              <div className="br-resolution">
                <div className="br-resolution-title"><span className="br-step">01</span><div><h3>Check the full picture</h3><p>Busy time across selected calendars · Thursday, June 19</p></div><button className="br-text-action" onClick={() => setShowCalendars(!showCalendars)}>Edit sources <ArrowUpRight size={13} /></button></div>
                <div className="br-slot-row">
                  {slots.map((slot, i) => <button key={slot.time} onClick={() => slot.tone === "free" && setChosenSlot(i)} className={`br-slot ${chosenSlot === i ? "br-slot-picked" : ""} ${slot.tone === "busy" ? "br-slot-busy" : ""}`}>
                    <span className="br-slot-date"><b>{slot.day}</b><strong>{slot.date}</strong></span><span className="br-slot-data"><b>{slot.time}</b><small>{slot.note}</small></span>
                    {slot.tone === "busy" ? <X size={14} /> : chosenSlot === i ? <Check size={16} /> : <span className="br-slot-radio" />}
                  </button>)}
                </div>
                <div className="br-resolution-title br-next-step"><span className="br-step">02</span><div><h3>Choose the next move</h3><p>Nothing gets booked until you confirm.</p></div></div>
                <div className="br-actions">
                  <button className="br-action-primary" onClick={() => resolve(chosenSlot !== null ? `Time selected: ${slots[chosenSlot].time}. A confirmation draft is ready.` : "Choose a free time first.")} disabled={chosenSlot === null}><CheckCheck size={15} />Confirm a time</button>
                  <button className="br-action-secondary" onClick={() => resolve("A clarification reply is ready for your review.")}><ArrowDownLeft size={15} />Ask them to clarify</button>
                  <button className="br-action-quiet" onClick={() => resolve("This conversation was snoozed until tomorrow.")}><Clock3 size={15} />Snooze</button>
                </div>
                <div className="br-safety-note"><CircleAlert size={13} /> No invite exists yet. Confirming creates a draft for your approval, not a booking.</div>
              </div>
              <div className="br-detail-foot"><span><ShieldCheck size={14} /> Decision history is saved</span><button onClick={() => resolve("Opening original email thread…")}>Open original thread <ExternalLink size={13} /></button></div>
            </section>
          </div>
        </div>
      </section>
      {notice && <div className="br-toast"><span><Check size={15} /></span>{notice}<button onClick={() => setNotice("")} aria-label="Dismiss"><X size={14} /></button></div>}
    </main>
  );
}
