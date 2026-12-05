import { Link } from "wouter";
import { ArrowUpRight, Target, CheckSquare, MessageCircle, Plug, CalendarDays } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PageSkeleton, ErrorPanel, StatusPill, EmptyState } from "@/components/bits";
import { useWorkspace, useJourney, ago } from "@/lib/orbit";
import { Skeleton } from "@/components/ui/skeleton";
import { UpcomingCalls, NotificationsPanel, UsageAndBlockers } from "@/components/journey-panels";
import { NextConversation } from "@/components/next-conversation";
import "@/concierge.css";

export default function Dashboard() {
  const { data, isLoading, error, refetch } = useWorkspace();
  const journey = useJourney();
  if (isLoading) return <PageSkeleton />;
  if (error || !data) return <ErrorPanel error={error} onRetry={() => refetch()} />;
  return <DashboardContent data={data} journey={journey} />;
}

/** Presentation boundary also allows offline rendering without changing authentication. */
export function DashboardContent({ data, journey }: {
  data: NonNullable<ReturnType<typeof useWorkspace>["data"]>;
  journey: Pick<ReturnType<typeof useJourney>, "data" | "enabled" | "isLoading" | "error" | "refetch">;
}) {
  const { profile, stats, campaigns, activity, actions } = data;
  const pending = actions.filter(a => a.status === "pending").length;
  const first = profile.name.trim().split(/\s+/)[0];
  const calls = [...(journey.data?.calls ?? [])].filter(c => Date.parse(c.end) > Date.now()).sort((a, b) => a.start.localeCompare(b.start));
  const featured = calls[0];
  const next = [
    ...(!campaigns.length ? [{ href: "/campaigns?new=1", label: "Set your first goal", icon: Target }] : []),
    ...(campaigns.some(c => !c.strategyApproved) ? [{ href: "/campaigns", label: "Review a strategy waiting on you", icon: Target }] : []),
    ...(pending ? [{ href: "/approvals", label: `${pending} draft${pending === 1 ? "" : "s"} to review`, icon: CheckSquare }] : []),
    ...(!profile.liveEnabled ? [{ href: "/connections", label: "Review your connections", icon: Plug }] : []),
  ];

  return (
    <div className="concierge-dashboard">
      <div className="concierge-welcome">
        <div>
          <div className="concierge-kicker">A good day to make a connection</div>
          <h1>Good to see you{first ? `, ${first}` : ""}.</h1>
          <p>{profile.headline || "Your relationships, thoughtfully tended."} One conversation at a time.</p>
        </div>
        <div className="concierge-date">{new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: profile.timezone || "UTC" }).format(new Date())}</div>
      </div>

      {journey.enabled && (journey.isLoading ? <Skeleton className="mb-7 h-72" /> : journey.error || !journey.data ?
        <ErrorPanel title="Your conversations didn't load" error={journey.error} onRetry={() => journey.refetch()} /> :
        featured ? <NextConversation call={featured} contact={data.contacts.find(c => c.id === featured.contactId)} /> :
        <section className="concierge-feature concierge-no-call" aria-label="Next conversation">
          <div className="concierge-feature-copy">
            <div className="concierge-call-label"><CalendarDays size={16} />Your next meaningful conversation</div>
            <h2>Good connections take a little care.</h2>
            <p className="concierge-reason">No upcoming calls yet. When a call is booked, its real meeting details and briefing will be waiting here.</p>
            <Button asChild><Link href={campaigns.length ? "/inbox" : "/campaigns?new=1"} data-testid="link-next-conversation">{campaigns.length ? "Open conversations" : "Set your first goal"}<ArrowUpRight className="ml-2 h-4 w-4" /></Link></Button>
          </div>
          <div className="concierge-feature-side">
            <h3 className="font-display text-2xl">At your pace, within your rules.</h3>
            <p className="mt-3 text-sm leading-relaxed text-muted-foreground">Manual keeps messages for your approval and hands replies to you. Auto handles routine coordination within approved boundaries; personal questions still come to you.</p>
            <p className="mt-4 text-sm font-medium">{profile.liveEnabled ? "Live sending is on." : "Live sending is off. Nothing reaches anyone."}</p>
          </div>
        </section>)}

      <div className="concierge-section-heading"><h2>People and possibilities</h2><Button asChild size="sm" variant="outline"><Link href="/campaigns?new=1" data-testid="button-new-goal">New goal</Link></Button></div>
      <div className="concierge-lower">
        <section className="concierge-card" aria-label="Your goals">
          {calls.length > 1 && <UpcomingCalls calls={calls.slice(1)} />}
          {!campaigns.length ? <EmptyState icon={Target} title="Start with one intention" body="A goal tells Introkind who to find and why. Everything else follows from it." action={<Button asChild><Link href="/campaigns?new=1">Create a goal</Link></Button>} /> :
            campaigns.slice(0, 4).map(c => {
              const n = data.contacts.filter(p => p.campaignId === c.id && !p.excluded).length;
              return <div className="concierge-goal" key={c.id}>
                <div className="concierge-goal-top"><Link href={`/campaigns/${c.id}`} data-testid={`link-campaign-${c.id}`}><strong>{c.title}</strong></Link><StatusPill status={c.status} /></div>
                <p className="concierge-goal-meta">{c.goal}</p>
                <div className="concierge-progress" aria-hidden="true"><span style={{ width: `${Math.min(100, n / Math.max(1, c.targetCount) * 100)}%` }} /></div>
                <div className="flex flex-wrap justify-between gap-2 text-xs text-muted-foreground"><span>{n} of {c.targetCount} people · {c.strategyApproved ? "strategy approved" : "strategy not approved"}</span><Link className="concierge-inline" href={`/campaigns/${c.id}`}>See what this could become</Link></div>
              </div>;
            })}
          <Link href="/campaigns" className="concierge-inline mt-4 inline-block">All goals <ArrowUpRight className="inline h-3 w-3" /></Link>
        </section>
        <div className="space-y-5">
          <section className="concierge-card" aria-label="Your attention and controls">
            <div className="concierge-nudge">
              <MessageCircle className="h-6 w-6 shrink-0 text-primary" />
              <div><h3 className="font-display text-2xl">{data.replies.length ? "A conversation to continue" : "A little space for the personal"}</h3><p className="mt-2 text-sm text-muted-foreground">{data.replies.length ? `${data.replies.length} repl${data.replies.length === 1 ? "y" : "ies"} in your inbox. Review the conversation and add the context only you know.` : "When someone replies, their conversation and any details that need your knowledge will be here."}</p><Link href="/inbox" data-testid="link-personal-replies" className="concierge-inline mt-3 inline-block">Open your inbox</Link></div>
            </div>
            <div className="concierge-control-row"><span>How much would you like handled?</span><Link href="/settings" className="concierge-mode-link" data-testid="link-coordination-mode">{profile.mode === "auto" ? "Auto" : "Manual"} · Change</Link></div>
            <p className="mt-2 text-xs leading-relaxed text-muted-foreground">{profile.mode === "auto" ? "Routine outreach and scheduling stay inside your approved goals and delegation. Exceptions need your review." : "Every message waits for approval. When someone replies, the conversation is yours."} Changing workspace mode also updates goal modes in Settings.</p>
            <p className="mt-3 text-xs font-medium" data-testid="text-dashboard-live">{profile.liveEnabled ? "Live sending on" : "Live sending off"}</p>
            {next.length > 0 && <nav className="mt-4 grid gap-2" aria-label="Suggested next steps">{next.map(n => <Link key={n.label} href={n.href} className="flex items-center gap-2 rounded-lg border border-border p-3 text-sm"><n.icon className="h-4 w-4 shrink-0 text-primary" /><span className="flex-1">{n.label}</span><ArrowUpRight className="h-4 w-4" /></Link>)}</nav>}
          </section>
          {journey.data && <NotificationsPanel items={journey.data.notifications} />}
        </div>
      </div>
      <section className="concierge-activity" aria-label="Recent activity">
        <div className="concierge-section-heading"><h2>Quiet progress</h2><span>Recent moments, not a to-do list</span></div>
        {!activity.length ? <p className="text-sm text-muted-foreground">Quiet so far. Activity appears as Introkind plans, drafts and hears back.</p> :
          <ol>{activity.slice(0, 4).map(a => <li key={a.id} data-testid={`activity-${a.id}`}><div className="text-sm font-medium">{a.title}</div>{a.detail && <p className="mt-2 text-xs leading-relaxed text-muted-foreground">{a.detail}</p>}<time dateTime={a.createdAt}>{ago(a.createdAt)}</time></li>)}</ol>}
      </section>
      <details className="concierge-details" data-testid="details-agent-controls">
        <summary>Behind the scenes · activity, usage &amp; controls</summary>
        <div className="mt-5 grid gap-5 lg:grid-cols-2">
          <div className="concierge-card">
            <h3 className="font-display text-2xl">Your workspace</h3>
            <dl className="my-5 grid grid-cols-3 gap-4">{([["Goals", stats.campaigns], ["People", stats.contacts], ["Awaiting you", stats.pending], ["Sent", stats.sent], ["Replies", stats.replies], ["Meetings", stats.meetings]] as const).map(([label, value]) => <div key={label}><dt className="text-xs text-muted-foreground">{label}</dt><dd className="font-display text-3xl" data-testid={`stat-${label.toLowerCase().replace(/\s/g, "-")}`}>{value}</dd></div>)}</dl>
            <ol className="space-y-3">{activity.slice(4, 12).map(a => <li key={a.id} className="text-sm"><strong>{a.title}</strong><p className="text-muted-foreground">{a.detail}</p><span className="text-xs text-muted-foreground">{ago(a.createdAt)}</span></li>)}</ol>
            <Link href="/settings" className="concierge-inline mt-4 inline-block" data-testid="link-boundaries">Review boundaries, limits &amp; pause controls</Link>
          </div>
          {journey.data && <UsageAndBlockers usage={journey.data.usage} blockers={journey.data.blockers} />}
        </div>
      </details>
    </div>
  );
}
