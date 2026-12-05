import "./_group.css";
import "./PersonalConcierge.css";
import { useEffect, useRef, useState } from "react";
import { Bell, CalendarDays, Check, ChevronDown, Compass, MessageCircle, ShieldCheck, Target, Users } from "lucide-react";
import { exampleJourney, exampleWorkspace, type CallRecord } from "./_stubs";

type Detail = { eyebrow?: string; title: string; body: string; note?: string };

const initials = (name: string) => name.split(" ").map(part => part[0]).slice(0, 2).join("");
const dateTime = (value: string, timezone: string, dateStyle: "full" | "medium" = "full") =>
  new Intl.DateTimeFormat("en-GB", { timeZone: timezone, dateStyle, timeStyle: "short" }).format(new Date(value));
const paragraphs = (value: string) => value.split(/\n\n+/).filter(Boolean);

export function PersonalConcierge() {
  const [mode, setMode] = useState<"auto" | "manual">(exampleWorkspace.profile.mode as "auto" | "manual");
  const [detail, setDetail] = useState<Detail | null>(null);
  const [toast, setToast] = useState("");
  const closeRef = useRef<HTMLButtonElement>(null);
  const calls = [...exampleJourney.calls].filter(call => Date.parse(call.end) > Date.now()).sort((a, b) => a.start.localeCompare(b.start));
  const featured = calls[0];
  const nextCall = calls[1];
  const firstName = exampleWorkspace.profile.name.split(" ")[0];

  useEffect(() => {
    if (detail) closeRef.current?.focus();
  }, [detail]);
  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(""), 2800);
    return () => window.clearTimeout(timer);
  }, [toast]);
  useEffect(() => {
    if (!detail) return;
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") setDetail(null); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [detail]);

  const showCall = (call: CallRecord) => setDetail({
    eyebrow: "Prepared conversation",
    title: `A little context for ${call.contactName}`,
    body: `${dateTime(call.start, call.timezone)} · ${call.attendee}\nStatus: ${call.status}\n\n${call.briefing}`,
    note: `Example join reference: ${call.joinUrl} · Example calendar reference: ${call.eventUrl} · Source: ${call.sources.join(", ")}. These are fixture references only; nothing launches externally. Independently verify details before relying on them.`,
  });
  const showGoal = (goal: typeof exampleWorkspace.campaigns[number]) => {
    const people = exampleWorkspace.contacts.filter(contact => contact.campaignId === goal.id && !contact.excluded);
    setDetail({
      eyebrow: "A relationship worth building",
      title: goal.title,
      body: `${goal.goal}\n\nThe hope: ${goal.outcome}. There are ${people.length} example people connected to this goal, with a thoughtful introduction strategy in place.`,
      note: `Progress shown from fictional example records: ${people.length} of ${goal.targetCount} people. No outreach is being sent from this prototype.`,
    });
  };
  const showNotification = (notification: typeof exampleJourney.notifications[number]) => setDetail({
    eyebrow: "A note for you",
    title: notification.title,
    body: notification.body,
    note: notification.id === "n2"
      ? "Nia's reply needs your personal knowledge. Routine coordination can continue in Auto; a detail that only you know stays with you."
      : "Maya's briefing is ready to review. Meeting and join details here are examples only; nothing opens an external calendar or call.",
  });
  const showActivity = (item: typeof exampleWorkspace.activity[number]) => setDetail({
    eyebrow: "Recent activity",
    title: item.title,
    body: item.detail || "A small step toward a relationship that matters.",
    note: "This is fictional activity from the example workspace. No real message or meeting was created.",
  });
  const toggleMode = (next: "auto" | "manual") => {
    setMode(next);
    setToast(next === "auto"
      ? "Auto selected — routine outreach and scheduling can be handled for you."
      : "Manual selected — drafts wait for your approval; replies return to you.");
  };

  return (
    <div className="concierge">
      <div className="concierge-frame">
        <aside className="concierge-rail" aria-label="Main navigation">
          <div className="concierge-wordmark">Introkind</div>
          <div className="concierge-rail-label">Your space</div>
          <nav className="concierge-nav">
            <button className="active" aria-current="page" onClick={() => setToast("You're already at your personal overview.")}><Compass />Today</button>
            <button onClick={() => setDetail({ eyebrow: "Your intentions", title: "Goals", body: exampleWorkspace.campaigns.map(goal => `${goal.title}\n${goal.goal}`).join("\n\n"), note: "Choose a goal below to see the people and progress connected to it." })}><Target />Goals</button>
            <button onClick={() => setDetail({ eyebrow: "People in your orbit", title: "Relationships", body: exampleWorkspace.contacts.map(person => `${person.name} · ${person.role} at ${person.company}`).join("\n"), note: "Fictional people from the example workspace." })}><Users />People</button>
            <button onClick={() => showNotification(exampleJourney.notifications[1])}><Bell />A note for you <span style={{ marginLeft: "auto", fontSize: 10, color: "#d8e7a2" }}>1</span></button>
          </nav>
          <div className="concierge-rail-spacer" />
          <div className="concierge-presence">
            <div className="concierge-presence-top"><span className="concierge-presence-dot" />Quietly looking after the details</div>
            <p>Routine follow-ups are handled with care. Personal replies stay personal.</p>
          </div>
        </aside>

        <main className="concierge-main">
          <header className="concierge-topbar">
            <div className="concierge-mobile-brand">Introkind</div>
            <span className="overline">Your relationships, thoughtfully tended</span>
            <div className="concierge-user"><span>{exampleWorkspace.profile.name}</span><span className="concierge-avatar" aria-hidden="true">{initials(exampleWorkspace.profile.name)}</span></div>
          </header>

          <div className="concierge-content">
            <div className="concierge-welcome">
              <div>
                <div className="concierge-kicker">A good day to make a connection</div>
                <h1>Good morning, {firstName}.</h1>
                <p>{exampleWorkspace.profile.headline} One conversation at a time.</p>
              </div>
              <div className="concierge-date">{new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: exampleWorkspace.profile.timezone }).format(new Date())}</div>
            </div>

            {featured && (
              <>
                <section className="concierge-feature" aria-labelledby="featured-call">
                  <div className="concierge-feature-copy">
                    <div className="concierge-call-label"><span className="dot" />Next meaningful conversation</div>
                    <h2 id="featured-call">{featured.contactName}</h2>
                    <div className="concierge-role">Partner at Northline Ventures <span className="concierge-chip">A first conversation</span></div>
                    <p className="concierge-reason">A chance to share your accessible-technology work, and hear what an early-stage investor might want to understand.</p>
                    <div className="concierge-time"><CalendarDays aria-hidden="true" /><span>{dateTime(featured.start, featured.timezone)} <span className="concierge-chip">30 minutes</span></span></div>
                    <div className="concierge-actions">
                      <button className="pc-button primary" onClick={() => showCall(featured)}>Open your briefing</button>
                      <button className="pc-button secondary" onClick={() => setToast("Example call details only — no meeting link was opened.")}>See conversation details</button>
                    </div>
                  </div>
                  <div className="concierge-feature-side">
                    <div className="concierge-prepared-head"><strong>You're well prepared</strong><span className="concierge-ready">Ready for you</span></div>
                    <div className="concierge-progress" role="progressbar" aria-label="Briefing preparation" aria-valuenow={86} aria-valuemin={0} aria-valuemax={100}><span /></div>
                    <ul className="concierge-prep-list">
                      <li><Check /><span>Why you're meeting: discuss your project and learn from an investor's perspective.</span></li>
                      <li><Check /><span>Two gentle questions to help the conversation find its shape.</span></li>
                      <li><ShieldCheck /><span>Context is grounded in the example briefing.<span className="source">No commitment implied; no unverified claims presented as fact.</span></span></li>
                    </ul>
                  </div>
                </section>
              </>
            )}

            <div className="concierge-section-heading">
              <h3>People and possibilities</h3>
              <span>Small steps, with a reason behind them</span>
            </div>
            <div className="concierge-lower">
              <section className="concierge-card" aria-label="Upcoming conversations">
                {nextCall && (
                  <div className="concierge-next-card">
                    <div className="concierge-initials">{initials(nextCall.contactName)}</div>
                    <div><h4>{nextCall.contactName} <span style={{ fontWeight: 400, color: "var(--pc-muted)" }}>· Founder, Fieldwork Studio</span></h4><p>A chance to learn about early product decisions and founder life.</p><p style={{ marginTop: 5 }}>{dateTime(nextCall.start, nextCall.timezone, "medium")} · 30 minutes</p></div>
                    <button onClick={() => showCall(nextCall)}>Get ready</button>
                  </div>
                )}
                {exampleWorkspace.campaigns.filter(g => g.id !== "funding").slice(0, 2).map(goal => {
                  const n = exampleWorkspace.contacts.filter(p => p.campaignId === goal.id && !p.excluded).length;
                  return (
                    <div className="concierge-goal" key={goal.id}>
                      <div className="concierge-goal-top"><strong>{goal.title}</strong><span>{n}/{goal.targetCount}</span></div>
                      <div className="concierge-goal-meta">{goal.goal}</div>
                      <div className="concierge-progress" aria-hidden="true"><span style={{ width: `${Math.min(100, n / goal.targetCount * 100)}%` }} /></div>
                      <button className="concierge-inline" onClick={() => showGoal(goal)}>See what this could become</button>
                    </div>
                  );
                })}
              </section>
              <section className="concierge-card" aria-label="A reply needing your input">
                <div className="concierge-nudge" style={{ margin: 0 }}>
                  <div className="concierge-nudge-icon"><MessageCircle /></div>
                  <div>
                    <strong>Nia wrote back</strong>
                    <p>She'd love to chat, and asked for a little more context about your project. That detail is yours to share.</p>
                    <button className="concierge-inline" onClick={() => setDetail({
                      eyebrow: "A personal reply",
                      title: "Nia is interested in learning more",
                      body: "“Happy to chat. Could you share a little more about the project first?”\n\nA draft is ready: “Thanks, Nia. Happy to share a little more context before we find a time.”",
                      note: mode === "manual" ? "Manual mode: this draft waits for your approval, and the conversation is yours once Nia replies." : "Your agent won't guess personal details. Add your context before any next step; nothing is sent from this prototype.",
                    })}>Add your context</button>
                  </div>
                </div>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, marginTop: 18, paddingTop: 15, borderTop: "1px solid #e5ebe2" }}>
                  <span style={{ fontSize: 11, color: "var(--pc-muted)" }}>How much would you like handled?</span>
                  <div className="concierge-mode" role="group" aria-label="Coordination mode">
                    <button className={mode === "auto" ? "selected" : ""} aria-pressed={mode === "auto"} onClick={() => toggleMode("auto")}>Auto</button>
                    <button className={mode === "manual" ? "selected" : ""} aria-pressed={mode === "manual"} onClick={() => toggleMode("manual")}>Manual</button>
                  </div>
                </div>
                <div style={{ fontSize: 10, color: "var(--pc-muted)", marginTop: 8, lineHeight: 1.5 }}>
                  {mode === "auto" ? "Auto takes care of routine outreach, replies and scheduling. When a reply needs your knowledge, it comes to you." : "Manual keeps drafts for your approval. When someone replies, the conversation is yours to continue."}
                </div>
              </section>
            </div>

            <section className="concierge-activity">
              <div className="concierge-section-heading" style={{ margin: "0 0 14px" }}><h3>Quiet progress</h3><span>Recent moments, not a to-do list</span></div>
              <ol>
                {exampleWorkspace.activity.map(item => (
                  <li key={item.id}>
                    <button onClick={() => showActivity(item)}>{item.title}</button>
                    <time>{new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: exampleWorkspace.profile.timezone }).format(new Date(item.createdAt))} · recent</time>
                  </li>
                ))}
              </ol>
            </section>

            <details className="concierge-details">
              <summary><span>Behind the scenes · activity, usage &amp; controls</span><ChevronDown size={15} /></summary>
              <div className="concierge-detail-grid">
                <div><h4>Agent activity</h4>{exampleWorkspace.activity.map(item => <p key={item.id}>{item.title}</p>)}</div>
                <div><h4>Today's usage</h4><p>AI tokens · {Math.max(exampleJourney.usage.actualTokens, exampleJourney.usage.reservedTokens).toLocaleString()} / {exampleJourney.usage.tokenLimit.toLocaleString()}</p><p>Tool calls · {exampleJourney.usage.toolCalls} / {exampleJourney.usage.toolLimit}</p><p>{exampleJourney.usage.model}</p><p>{exampleJourney.usage.note}</p></div>
                <div><h4>Control &amp; example status</h4><p>Selected: {mode === "auto" ? "Auto" : "Manual"}</p><p>Routine coordination is handled according to your selected mode.</p><p>{exampleJourney.blockers.length ? exampleJourney.blockers.join(", ") : "No blockers in this example."}</p><p>Fictional workspace; no live account connection or sends.</p></div>
              </div>
            </details>
            <div className="concierge-disclosure">Interactive prototype · fictional example data · no real email, meeting or account connection</div>
          </div>
        </main>
      </div>

      {detail && (
        <div className="concierge-dialog-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) setDetail(null); }}>
          <section className="concierge-dialog" role="dialog" aria-modal="true" aria-labelledby="concierge-dialog-title">
            <div className="concierge-dialog-head">
              <div><div className="concierge-kicker">{detail.eyebrow || "A closer look"}</div><h2 id="concierge-dialog-title">{detail.title}</h2></div>
              <button ref={closeRef} className="concierge-dialog-close" onClick={() => setDetail(null)} aria-label="Close details">×</button>
            </div>
            <div className="concierge-dialog-body">{paragraphs(detail.body).map((p, index) => <p key={index}>{p}</p>)}</div>
            {detail.note && <div className="concierge-dialog-note">{detail.note}</div>}
            <div className="concierge-dialog-footer"><button className="pc-button primary" onClick={() => setDetail(null)}>That's helpful</button></div>
          </section>
        </div>
      )}
      {toast && <div className="concierge-toast" role="status">{toast}</div>}
    </div>
  );
}
