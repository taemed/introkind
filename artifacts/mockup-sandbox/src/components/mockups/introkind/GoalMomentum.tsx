import "./_group.css";
import "./GoalMomentum.css";
import { useEffect, useRef, useState } from "react";
import {
  ArrowDownRight, ArrowRight, ArrowUpRight, BookOpen, CalendarDays,
  Check, ChevronDown, CircleHelp, Clock3, Gauge, HandHeart, Menu, MessageCircle,
  MoreHorizontal, Settings2, Sparkles, Target, Users, X,
} from "lucide-react";
import { ago, exampleJourney, exampleWorkspace, type CallRecord, type OrbitNotification } from "./_stubs";

type Detail =
  | { kind: "call"; call: CallRecord }
  | { kind: "goal"; goal: (typeof exampleWorkspace.campaigns)[number] }
  | { kind: "activity"; activity: (typeof exampleWorkspace.activity)[number] }
  | { kind: "notification"; notification: OrbitNotification }
  | { kind: "inbox" }
  | null;

const dateTime = (start: string, timezone: string) =>
  new Intl.DateTimeFormat("en-GB", { timeZone: timezone, weekday: "long", day: "numeric", month: "long", hour: "numeric", minute: "2-digit" }).format(new Date(start));

function initials(name: string) {
  return name.split(" ").map((part) => part[0]).slice(0, 2).join("").toUpperCase();
}

export function GoalMomentum() {
  const [mode, setMode] = useState<"auto" | "manual">(exampleWorkspace.profile.mode as "auto" | "manual");
  const [detail, setDetail] = useState<Detail>(null);
  const [notice, setNotice] = useState("");
  const [replyDraft, setReplyDraft] = useState(exampleWorkspace.actions[0].body);
  const [menuOpen, setMenuOpen] = useState(false);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const firstActionRef = useRef<HTMLButtonElement>(null);
  const sortedCalls = [...exampleJourney.calls].sort((a, b) => a.start.localeCompare(b.start));
  const upcoming = sortedCalls.filter((call) => Date.parse(call.end) > Date.now());

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (detail && !dialog.open) {
      dialog.showModal();
      window.setTimeout(() => firstActionRef.current?.focus(), 0);
    } else if (!detail && dialog.open) {
      dialog.close();
    }
  }, [detail]);

  const openDetail = (next: Detail) => {
    setDetail(next);
    setMenuOpen(false);
  };

  const acknowledge = (message: string) => {
    setNotice(message);
    window.setTimeout(() => setNotice(""), 3400);
  };

  const goalPeople = (goalId: string) => exampleWorkspace.contacts.filter((contact) => contact.campaignId === goalId && !contact.excluded);
  const modalHeading = detail?.kind === "call" ? `A little context for ${detail.call.contactName}`
    : detail?.kind === "goal" ? detail.goal.title
    : detail?.kind === "activity" ? detail.activity.title
    : detail?.kind === "notification" ? detail.notification.title
    : detail?.kind === "inbox" ? "A reply worth your attention" : "";

  return (
    <div className="momentum">
      <header className="momentum-topbar">
        <a href="#home" className="momentum-wordmark" aria-label="Introkind home">introkind<span>.</span></a>
        <nav className="momentum-nav" aria-label="Main navigation">
          <a className="is-current" href="#goals">Your goals</a>
          <button onClick={() => openDetail({ kind: "inbox" })}>People <span className="nav-count">4</span></button>
          <button onClick={() => openDetail({ kind: "notification", notification: exampleJourney.notifications[1] })}>Updates <span className="nav-count nav-alert">2</span></button>
        </nav>
        <div className="momentum-top-actions">
          <span className="connection-state"><span /> Example setup</span>
          <button className="top-avatar" onClick={() => acknowledge("Profile controls are represented for this example workspace.")} aria-label="Profile options">AM</button>
          <button className="mobile-menu" onClick={() => setMenuOpen(!menuOpen)} aria-expanded={menuOpen} aria-label="Toggle navigation"><Menu size={20} /></button>
        </div>
      </header>
      {menuOpen && <nav className="momentum-mobile-nav" aria-label="Mobile navigation">
        <a href="#goals" onClick={() => setMenuOpen(false)}>Your goals</a>
        <button onClick={() => openDetail({ kind: "inbox" })}>People and replies</button>
        <button onClick={() => openDetail({ kind: "notification", notification: exampleJourney.notifications[1] })}>Updates needing a look</button>
      </nav>}

      <main id="home" className="momentum-main">
        <section className="welcome-strip">
          <div className="welcome-copy">
            <p className="eyebrow"><span className="eyebrow-mark"><Sparkles size={13} /></span> YOUR NEXT CHAPTER, IN MOTION</p>
            <h1>Good morning,<br /><em>Alex.</em></h1>
            <p className="welcome-subtitle">Your ambitions are turning into conversations.<br className="desktop-break" /> Here’s what’s taking shape.</p>
            <p className="momentum-briefline"><strong>3 goals</strong><i /> 6 people in your circle <i /> 14 introductions, 4 replies</p>
          </div>
          <div className="welcome-art" aria-hidden="true">
            <div className="art-riser riser-one" /><div className="art-riser riser-two" /><div className="art-riser riser-three" />
            <div className="art-note"><span>small steps</span><ArrowDownRight size={23} /></div>
            <div className="art-disc">A<br />GOOD<br />INTRO</div>
          </div>
        </section>

        <section className="momentum-section" id="goals" aria-labelledby="goals-heading">
          <div className="section-heading">
            <div>
              <p className="eyebrow">THE BIG PICTURE</p>
              <h2 id="goals-heading">Where you’re headed</h2>
            </div>
            <span className="section-side-note"><span className="note-line" /> three intentions, moving at your pace</span>
          </div>

          <div className="goal-layout">
            <div className="goal-list">
              {exampleWorkspace.campaigns.map((goal, index) => {
                const people = goalPeople(goal.id);
                const meetings = people.filter((person) => person.status === "meeting_booked").length;
                const progress = Math.min(100, people.length / goal.targetCount * 100);
                return (
                  <article className={`goal-card goal-card-${index + 1}`} key={goal.id}>
                    <div className="goal-marker"><span>0{index + 1}</span><div /></div>
                    <div className="goal-content">
                      <div className="goal-topline">
                        <span className="goal-status"><span /> In motion</span>
                        <button className="goal-more" onClick={() => openDetail({ kind: "goal", goal })} aria-label={`More about ${goal.title}`}><MoreHorizontal size={18} /></button>
                      </div>
                      <button className="goal-title" onClick={() => openDetail({ kind: "goal", goal })}>{goal.title}<ArrowUpRight size={15} /></button>
                      <p className="goal-desc">{goal.goal}</p>
                      <div className="goal-foot">
                        <div className="goal-progress" aria-label={`${people.length} of ${goal.targetCount} people explored`}>
                          <div className="progress-meta"><span>{people.length} of {goal.targetCount} people considered</span><span>{meetings > 0 ? `${meetings} conversation${meetings > 1 ? "s" : ""}` : "Getting acquainted"}</span></div>
                          <div className="progress-track"><span style={{ width: `${progress}%` }} /></div>
                        </div>
                        <button className="goal-open" onClick={() => openDetail({ kind: "goal", goal })} aria-label={`View ${goal.title}`}><ArrowRight size={16} /></button>
                      </div>
                    </div>
                  </article>
                );
              })}
              <button className="new-goal-link" onClick={() => acknowledge("New goals are not created in this interactive example.")}><span>+</span> Make room for another ambition</button>
            </div>

            <aside className="right-rail">
              <section className="next-conversation">
                <div className="conversation-label"><CalendarDays size={15} /> YOUR NEXT CONVERSATION</div>
                {upcoming.length ? <>
                  <div className="conversation-date">{dateTime(upcoming[0].start, upcoming[0].timezone).split(" at ")[0]}</div>
                  <div className="conversation-time">{new Intl.DateTimeFormat("en-GB", { timeZone: upcoming[0].timezone, hour: "numeric", minute: "2-digit" }).format(new Date(upcoming[0].start))} <span>· 30 min</span></div>
                  <div className="conversation-person">
                    <div className="person-initials">{initials(upcoming[0].contactName)}</div>
                    <div><strong>{upcoming[0].contactName}</strong><span>{exampleWorkspace.contacts.find((c) => c.name === upcoming[0].contactName)?.company}</span></div>
                  </div>
                  <div className="conversation-purpose"><span>WHY THIS MATTERS</span><p>Explore what it takes to build an accessible-technology company with intention.</p></div>
                  <button className="briefing-button" onClick={() => openDetail({ kind: "call", call: upcoming[0] })}><BookOpen size={16} /> Read your briefing <ArrowRight size={15} /></button>
                  <div className="quiet-note"><Check size={13} /> Prepared from your conversation history</div>
                  {upcoming.length > 1 && <button className="more-call" onClick={() => openDetail({ kind: "call", call: upcoming[1] })}>Also coming up: Leo Park <ArrowRight size={13} /></button>}
                </> : <div className="no-call">No conversations booked yet. The next one will find a home here.</div>}
              </section>

              <section className="care-card">
                <div className="care-icon"><HandHeart size={18} /></div>
                <p className="eyebrow">A MOMENT FOR YOU</p>
                <h3>One reply needs your voice.</h3>
                <p>Nia asked for a detail only you can answer. No guesswork, just your perspective.</p>
                <button onClick={() => openDetail({ kind: "inbox" })}>See what Nia asked <ArrowRight size={14} /></button>
              </section>
            </aside>
          </div>
        </section>

        <section className="lower-grid">
          <section className="activity-section">
            <div className="lower-heading"><div><p className="eyebrow">GOOD THINGS, QUIETLY HAPPENING</p><h2>A little momentum</h2></div><span className="activity-count">04 NOTES</span></div>
            <ol className="activity-list">
              {exampleWorkspace.activity.map((activity, index) => (
                <li key={activity.id}>
                  <span className={`activity-pin pin-${index}`} />
                  <button className="activity-text" onClick={() => openDetail({ kind: "activity", activity })}>
                    <strong>{activity.title}</strong><span>{activity.detail}</span>
                    <small>{ago(activity.createdAt)}</small>
                  </button>
                  <ArrowUpRight className="activity-arrow" size={14} />
                </li>
              ))}
            </ol>
          </section>
          <aside className="control-panel">
            <div className="lower-heading"><div><p className="eyebrow">HOW WE WORK TOGETHER</p><h2>Your pace, your call</h2></div><Settings2 size={17} /></div>
            <div className="mode-switch" role="group" aria-label="Choose agent mode">
              <button className={mode === "auto" ? "mode-selected" : ""} onClick={() => { setMode("auto"); acknowledge("Auto selected: routine approved outreach and scheduling can continue on their own."); }} aria-pressed={mode === "auto"}>Auto</button>
              <button className={mode === "manual" ? "mode-selected" : ""} onClick={() => { setMode("manual"); acknowledge("Manual selected: you review editable drafts, and take over when someone replies."); }} aria-pressed={mode === "manual"}>Manual</button>
            </div>
            <p className="mode-explainer">{mode === "auto"
              ? "Routine outreach and scheduling follow your approved plan. We’ll pause when a reply needs something only you can know."
              : "You review editable drafts before they go out. When someone replies, the conversation is yours to continue."}</p>
            <div className="control-divider" />
            <div className="usage-row"><span><Gauge size={15} /> Today’s example usage</span><strong>{(exampleJourney.usage.actualTokens / 1000).toFixed(1)}k <i>/ 50k tokens</i></strong></div>
            <div className="usage-meter"><span style={{ width: `${exampleJourney.usage.actualTokens / exampleJourney.usage.tokenLimit * 100}%` }} /></div>
            <p className="usage-foot">{exampleJourney.usage.toolCalls} of {exampleJourney.usage.toolLimit} tool actions · {exampleJourney.usage.failedOperations} failed</p>
            <div className="setup-row"><span><span className="setup-dot" /> Connection setup</span><button onClick={() => acknowledge("No email or calendar account is connected in this prototype.")}>Example only <ChevronDown size={13} /></button></div>
            <p className="setup-note">No messages have been sent and no calendar is connected.</p>
            <p className="blocker-note"><Check size={12} /> No blockers reported in this example</p>
          </aside>
        </section>

        <section className="bottom-note">
          <div className="bottom-glyph"><MessageCircle size={18} /></div>
          <p><strong>Thoughtful, not automated for automation’s sake.</strong><br />Every introduction should make sense for the person on both sides.</p>
          <button onClick={() => acknowledge("Introkind helps move personal goals toward genuine conversations.")} aria-label="About Introkind"><CircleHelp size={18} /></button>
        </section>
      </main>

      <footer className="momentum-footer"><span>introkind<span className="footer-dot">.</span></span><span>Private by design · Take the next step when you’re ready</span><a href="#home">Back to top <ArrowUpRight size={12} /></a></footer>
      <div className="prototype-disclosure"><span className="disclosure-dot" /> Interactive prototype · fictional example data</div>
      {notice && <div className="momentum-toast" role="status"><Check size={15} />{notice}<button onClick={() => setNotice("")} aria-label="Dismiss message"><X size={14} /></button></div>}

      <dialog className="momentum-dialog" ref={dialogRef} onClose={() => setDetail(null)} onClick={(event) => { if (event.target === dialogRef.current) dialogRef.current?.close(); }}>
        <div className="dialog-inner">
          <div className="dialog-top"><span className="eyebrow">INT ROKIND · A PERSONAL NOTE</span><button onClick={() => dialogRef.current?.close()} aria-label="Close details"><X size={18} /></button></div>
          <h2>{modalHeading}</h2>
          {detail?.kind === "call" && <div className="dialog-copy">
            <div className="dialog-call-meta"><CalendarDays size={16} /><span>{dateTime(detail.call.start, detail.call.timezone)} · {detail.call.timezone}</span></div>
            <div className="dialog-call-meta"><Users size={16} /><span>{detail.call.attendee} · {exampleWorkspace.contacts.find((c) => c.name === detail.call.contactName)?.role}</span></div>
            <div className="briefing-copy">{detail.call.briefing.split("\n\n").map((paragraph) => <p key={paragraph}>{paragraph}</p>)}</div>
            <div className="source-note"><BookOpen size={14} /><span>Source note: {detail.call.sources.join(", ")} · fictional design fixture, not verified research.</span></div>
            <button ref={firstActionRef} className="dialog-primary" onClick={() => { dialogRef.current?.close(); acknowledge("Briefing reviewed. Meeting launch is disabled in this example."); }}>Got it, I’m ready</button>
            <button className="dialog-secondary" onClick={() => acknowledge("No calendar event or meeting link will open from this prototype.")}>View example calendar details</button>
          </div>}
          {detail?.kind === "goal" && <div className="dialog-copy">
            <p>{detail.goal.goal}</p>
            <div className="dialog-statline"><Target size={16} /><strong>{goalPeople(detail.goal.id).length} people in scope</strong><span>of {detail.goal.targetCount} intended</span></div>
            <p className="dialog-subtitle">People connected to this intention</p>
            <ul className="dialog-people">{goalPeople(detail.goal.id).map((person) => <li key={person.id}><span className="person-initials">{initials(person.name)}</span><span><strong>{person.name}</strong><small>{person.role} · {person.company}</small></span><em>{person.status.replaceAll("_", " ")}</em></li>)}</ul>
            <p className="dialog-footnote">Strategy: approved · Channel: {detail.goal.channel} · Routine work follows your approved goal.</p>
            <button ref={firstActionRef} className="dialog-primary" onClick={() => { dialogRef.current?.close(); acknowledge("Goal details reviewed."); }}>Back to your goals</button>
          </div>}
          {detail?.kind === "activity" && <div className="dialog-copy">
            <p>{detail.activity.detail}</p><div className="dialog-statline"><Clock3 size={16} /><strong>{ago(detail.activity.createdAt)}</strong><span>in your recent journey</span></div>
            <p className="dialog-footnote">This activity is an example record from the fictional workspace. No real outreach or scheduling action occurred.</p>
            <button ref={firstActionRef} className="dialog-primary" onClick={() => dialogRef.current?.close()}>Close activity</button>
          </div>}
          {detail?.kind === "notification" && <div className="dialog-copy">
            <p>{detail.notification.body}</p>
            {detail.notification.id === "n2" ? <div className="reply-excerpt"><span>FROM NIA BROOKS</span><p>“Happy to chat. Could you share a little more about the project first?”</p></div> : <div className="dialog-statline"><CalendarDays size={16} /><strong>Maya · briefing prepared</strong><span>today</span></div>}
            <p className="dialog-footnote">{detail.notification.id === "n2" ? "Your agent won’t guess at personal details. In Manual mode, you can also edit drafts before they’re sent." : "The briefing uses fictional example details. The meeting link is not active."}</p>
            <button ref={firstActionRef} className="dialog-primary" onClick={() => { if (detail.notification.id === "n1") setDetail({ kind: "call", call: upcoming[0] }); else setDetail({ kind: "inbox" }); }}> {detail.notification.id === "n1" ? "Open briefing" : "Reply in context"} <ArrowRight size={15} /></button>
          </div>}
          {detail?.kind === "inbox" && <div className="dialog-copy">
            <div className="reply-excerpt"><span>NIA BROOKS · HARBOR LABS</span><p>“Happy to chat. Could you share a little more about the project first?”</p></div>
            <p>That’s a personal detail only you can answer. Your agent paused here instead of making something up.</p>
            {mode === "manual" ? <label className="draft-editor"><span>EDIT YOUR REPLY · EXAMPLE ONLY</span><textarea aria-label="Edit your example reply to Nia" value={replyDraft} onChange={(event) => setReplyDraft(event.target.value)} rows={4} /><small>Manual mode keeps the reply with you. This draft cannot be sent from this prototype.</small></label>
              : <div className="draft-preview"><span>YOUR DRAFT · EXAMPLE ONLY</span><p>{replyDraft}</p><small>Nothing is sent here. Switch to Manual to edit the draft.</small></div>}
            {mode === "manual"
              ? <button ref={firstActionRef} className="dialog-primary" onClick={() => { dialogRef.current?.close(); acknowledge("Example draft saved locally for this view. Nothing was sent."); }}>Save example draft</button>
              : <button ref={firstActionRef} className="dialog-primary" onClick={() => { dialogRef.current?.close(); acknowledge("Reply details viewed. No message was sent."); }}>Keep this for later</button>}
            {mode === "auto" && <button className="dialog-secondary" onClick={() => { setMode("manual"); acknowledge("Manual mode selected. Replies stay with you."); }}>Switch to Manual</button>}
            {mode === "manual" && <p className="dialog-footnote">In Manual mode, a real message would need your approval before it went out.</p>}
          </div>}
        </div>
      </dialog>
    </div>
  );
}
