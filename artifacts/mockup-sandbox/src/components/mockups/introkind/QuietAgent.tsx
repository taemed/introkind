import "./_group.css";
import "./QuietAgent.css";
import { useState } from "react";
import { exampleJourney, exampleWorkspace } from "./_stubs";
import { Activity, Bell, BookOpen, CalendarDays, CircleHelp, Clock3, Gauge, Hand, ShieldCheck, Sparkles, Video } from "lucide-react";

type Mode = "auto" | "manual";

export function QuietAgent() {
  const [mode, setMode] = useState<Mode>("auto");
  const [draft, setDraft] = useState(exampleWorkspace.actions[0].body);
  const [saved, setSaved] = useState(false);
  const [toast, setToast] = useState("");
  const say = (message: string) => {
    setToast(message);
    window.setTimeout(() => setToast(""), 2600);
  };
  const calls = [...exampleJourney.calls].filter((call) => Date.parse(call.end) > Date.now()).sort((a, b) => a.start.localeCompare(b.start));
  const call = calls[0];
  const upcomingTime = call ? new Intl.DateTimeFormat("en-GB", { timeZone: call.timezone, weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" }).format(new Date(call.start)) : "No upcoming conversations";
  const meetingEnd = call ? new Intl.DateTimeFormat("en-GB", { timeZone: call.timezone, hour: "2-digit", minute: "2-digit" }).format(new Date(call.end)) : "";

  return (
    <div className="quiet-agent">
      <header className="qa-topbar qa-wrap">
        <div className="qa-wordmark">Introkind</div>
        <div className="qa-top-right">
          <span className="qa-live"><i className="qa-live-dot" /><span className="qa-live-label">Agent is working</span></span>
          <span className="qa-avatar" aria-label="Alex Morgan">AM</span>
        </div>
      </header>

      <main className="qa-wrap">
        <section className="qa-intro" aria-labelledby="qa-title">
          <div>
            <div className="qa-kicker">Your relationship desk</div>
            <h1 className="qa-title" id="qa-title">Good to see you, Alex.</h1>
            <p className="qa-subtitle">Your introductions are moving along. One thoughtful detail is yours to add.</p>
          </div>
          <div className="qa-mode-wrap">
            <div className="qa-mode" role="group" aria-label="Choose how Introkind works">
              <button type="button" aria-pressed={mode === "auto"} onClick={() => { setMode("auto"); say("Auto mode selected. Routine outreach stays delegated."); }}>Auto</button>
              <button type="button" aria-pressed={mode === "manual"} onClick={() => { setMode("manual"); say("Manual mode selected. Replies pause for your review."); }}>Manual</button>
            </div>
            <div className="qa-mode-note">{mode === "auto" ? "Routine steps handled for you" : "You review each draft and reply"}</div>
          </div>
        </section>

        <div className="qa-statusline" role="status">
          <ShieldCheck size={17} aria-hidden="true" />
          <span><strong>{mode === "auto" ? "Nothing routine needs your attention." : "Your review is the next step for routine replies."}</strong> {mode === "auto" ? "I’ll keep moving within your goals." : "You stay in control of each next message."}</span>
          <span className="qa-stretch" />
          <span className="qa-overline">3 goals in motion</span>
        </div>
        <div className="qa-overline" style={{ margin: "-13px 0 21px 2px", letterSpacing: ".05em", textTransform: "none" }}>
          6 people in progress <span aria-hidden="true">·</span> 14 introductions sent <span aria-hidden="true">·</span> 4 replies <span aria-hidden="true">·</span> 2 conversations
        </div>

        <div className="qa-grid">
          <div className="qa-main">
            {call ? (
              <section className="qa-call" aria-labelledby="qa-call-title">
                <div className="qa-callhead">
                  <div>
                    <div className="qa-kicker">Prepared for your next conversation</div>
                    <h2 className="qa-call-title" id="qa-call-title">A little more ready.<br />A lot less to remember.</h2>
                  </div>
                  <div className="qa-call-countdown">Next up<br /><strong>{upcomingTime}</strong></div>
                </div>
                <div className="qa-personline">
                  <div className="qa-person-initials" aria-hidden="true">{call.contactName.split(" ").map((part) => part[0]).join("")}</div>
                  <div>
                    <div className="qa-person-name">{call.contactName}</div>
                    <div className="qa-person-meta">{call.contactName === "Maya Chen" ? "Partner · Northline Ventures" : "Founder · Fieldwork Studio"}</div>
                  </div>
                </div>
                <div className="qa-calltime">
                  <span><Clock3 size={14} />{new Intl.DateTimeFormat("en-GB", { timeZone: call.timezone, hour: "2-digit", minute: "2-digit" }).format(new Date(call.start))}–{meetingEnd} · 30 minutes</span>
                  <span><CalendarDays size={14} />{call.timezone}</span>
                </div>
                <div className="qa-actions">
                  <button className="qa-button qa-button-light" type="button" onClick={() => say("Example meeting link — no external call was opened.")}><Video size={14} />View example join details</button>
                  <button className="qa-button qa-button-outline" type="button" onClick={() => say("Example calendar event details are not connected to a live calendar.")}><CalendarDays size={14} />Calendar details</button>
                </div>
                <details className="qa-briefing">
                  <summary><span><BookOpen size={14} style={{ verticalAlign: "-3px", marginRight: 7 }} />Open your briefing</span><span className="qa-overline">Prepared from your goal &amp; conversation</span></summary>
                  <div className="qa-briefing-content">
                    {call.briefing.split("\n\n").map((paragraph) => <p key={paragraph}>{paragraph}</p>)}
                    <span className="qa-source">Source record: {call.sources.join(", ")} · example fixture only, not verified research</span>
                  </div>
                </details>
              </section>
            ) : (
              <section className="qa-call"><div className="qa-kicker">Your next conversation</div><h2 className="qa-call-title">A new conversation will appear here.</h2><p>When an introduction is confirmed, your briefing will be ready here too.</p></section>
            )}

            <section className="qa-goals qa-card" aria-labelledby="qa-goals-title">
              <div className="qa-sectionhead">
                <div><div className="qa-overline">The reasons behind the introductions</div><h2 id="qa-goals-title">Your goals</h2></div>
                <span className="qa-overline">6 people in progress</span>
              </div>
              {exampleWorkspace.campaigns.map((goal) => {
                const count = exampleWorkspace.contacts.filter((person) => person.campaignId === goal.id && !person.excluded).length;
                const percent = Math.min(100, count / goal.targetCount * 100);
                return (
                  <details className="qa-goal" key={goal.id}>
                    <summary>
                      <span className="qa-goal-title">{goal.title}</span>
                      <span className="qa-progress" aria-label={`${Math.round(percent)}% progress`}><span style={{ width: `${percent}%` }} /></span>
                      <span className="qa-goal-count">{count} / {goal.targetCount}</span>
                    </summary>
                    <div className="qa-goal-content">{goal.goal}<div className="qa-goal-status">{goal.status} · strategy approved · {goal.outcome}</div></div>
                  </details>
                );
              })}
            </section>
          </div>

          <aside className="qa-side" aria-label="What needs your attention">
            <section className="qa-card" aria-labelledby="qa-exception-title">
              <div className="qa-sectionhead">
                <div><div className="qa-overline">One exception</div><h2 id="qa-exception-title">Your knowledge matters here</h2></div>
                <CircleHelp size={17} color="#8a5a2e" />
              </div>
              <div className="qa-exception">
                <div className="qa-ex-mark"><Hand size={14} /></div>
                <div>
                  <h3>Nia Brooks asked for more context</h3>
                  <p>“Could you share a little more about the project first?” Your agent won’t guess at the personal details.</p>
                  <details>
                    <summary>{mode === "auto" ? "Add your context" : "Review and edit the reply"}</summary>
                    <textarea aria-label="Draft reply to Nia" value={draft} onChange={(event) => { setDraft(event.target.value); setSaved(false); }} />
                    <button className="qa-small-button" type="button" onClick={() => { setSaved(true); say("Draft saved in this local prototype only."); }}>{mode === "auto" ? "Save context" : "Save edited draft"}</button>
                    <div className="qa-confirm" aria-live="polite">{saved ? "Saved locally for this example. Nothing was sent." : mode === "auto" ? "Once you add this detail, routine follow-up can continue." : "Manual mode pauses here until you choose what happens next."}</div>
                  </details>
                </div>
              </div>
              <div className="qa-overline" style={{ marginTop: 12 }}>No routine outreach is waiting for approval</div>
            </section>

            <section className="qa-card" aria-labelledby="qa-notifications-title">
              <div className="qa-sectionhead"><div><div className="qa-overline">A small note from your agent</div><h2 id="qa-notifications-title">Updates</h2></div><Bell size={16} color="#57877b" /></div>
              {exampleJourney.notifications.map((item) => (
                <details className="qa-notice" key={item.id}>
                  <summary>{item.title}</summary>
                  <div className="qa-notice-copy">
                    <p>{item.body}</p>
                    <div className="qa-notice-time">{new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit" }).format(new Date(item.createdAt))} · example notification</div>
                    {item.joinUrl && <button type="button" className="qa-small-button" onClick={() => say("Example join details only — no meeting was launched.")}>Inspect join details</button>}
                  </div>
                </details>
              ))}
            </section>

            <section className="qa-card qa-activity" aria-labelledby="qa-activity-title">
              <div className="qa-sectionhead"><div><div className="qa-overline">A little movement, not a to-do list</div><h2 id="qa-activity-title">Recent activity</h2></div><Activity size={17} color="#57877b" /></div>
              <ol className="qa-activity-list">
                {exampleWorkspace.activity.map((item) => (
                  <li className="qa-activity-item" key={item.id}>
                    <details>
                      <summary>{item.title}</summary>
                      <p>{item.detail}</p>
                      <div className="qa-activity-time">{new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit" }).format(new Date(item.createdAt))} · example activity</div>
                    </details>
                  </li>
                ))}
              </ol>
            </section>

            <section className="qa-card qa-control">
              <details>
                <summary><span><Gauge size={15} style={{ verticalAlign: "-3px", marginRight: 7 }} />Quietly keeping things in bounds</span></summary>
                <div className="qa-control-body">
                  {[["Daily AI budget", Math.max(exampleJourney.usage.actualTokens, exampleJourney.usage.reservedTokens), exampleJourney.usage.tokenLimit], ["Tool use today", exampleJourney.usage.toolCalls, exampleJourney.usage.toolLimit]].map(([label, value, limit]) => (
                    <div className="qa-usage-row" key={label}>
                      <div className="qa-usage-head"><span>{label}</span><span>{Number(value).toLocaleString()} / {Number(limit).toLocaleString()}</span></div>
                      <div className="qa-usage-track"><span style={{ width: `${Math.min(100, Number(value) / Number(limit) * 100)}%` }} /></div>
                    </div>
                  ))}
                  <div className="qa-control-note">{exampleJourney.usage.model} · {exampleJourney.usage.failedOperations} failed operations. {exampleJourney.usage.note}</div>
                  <div className="qa-control-note">{exampleJourney.blockers.length ? exampleJourney.blockers.join(" · ") : "No other blockers. Your agent stays within approved goals and preferences."}</div>
                </div>
              </details>
            </section>
          </aside>
        </div>

        <footer className="qa-disclosure"><Sparkles size={12} style={{ verticalAlign: "-2px", marginRight: 5 }} />Interactive prototype · All names, messages, meetings, usage and activity shown are fictional example data. Controls demonstrate local interface states only; nothing is connected, sent, saved remotely or launched.</footer>
      </main>
      {toast && <div className="qa-toast" role="status">{toast}</div>}
    </div>
  );
}
