import "./_group.css";
import { Shell } from "./_shell";
import { Link } from "./_stubs";
import { ArrowUpRight, Target, CheckSquare, Inbox, Plug, Activity as ActivityIcon } from "lucide-react";
import { Button } from "./_button";
import { PageHeader, PageSkeleton, ErrorPanel, Panel, StatusPill, EmptyState } from "./_bits";
import { useWorkspace, useJourney, ago, PURPOSE_LABEL } from "./_stubs";
import { Skeleton } from "@/components/ui/skeleton";
import { UpcomingCalls, NotificationsPanel, UsageAndBlockers } from "./_journey";

function Dashboard() {
  const { data, isLoading, error, refetch } = useWorkspace();
  const journey = useJourney();
  if (isLoading) return <PageSkeleton />;
  if (error || !data) return <ErrorPanel error={error} onRetry={() => refetch()} />;
  const { profile, stats, campaigns, activity, actions } = data;
  const pending = actions.filter((a) => a.status === "pending").length;
  const first = profile.name.split(" ")[0];

  const next: { href: string; label: string; icon: typeof Target }[] = [];
  if (campaigns.length === 0) next.push({ href: "/campaigns?new=1", label: "Set your first goal", icon: Target });
  if (campaigns.some((c) => !c.strategyApproved)) next.push({ href: "/campaigns", label: "Review a strategy waiting on you", icon: Target });
  if (pending) next.push({ href: "/approvals", label: `${pending} draft${pending > 1 ? "s" : ""} to approve`, icon: CheckSquare });
  if (!profile.liveEnabled) next.push({ href: "/connections", label: "Connect Gmail or the LinkedIn companion", icon: Plug });

  return (
    <div>
      <PageHeader eyebrow={PURPOSE_LABEL[profile.purpose] ?? "Overview"} title={<>Good to see you{first ? `, ${first}` : ""}.</>} description={profile.headline || "Here's where your goals stand."}
        actions={<Button asChild><Link href="/campaigns?new=1" data-testid="button-new-goal">New goal</Link></Button>} />

      <div className="rise mb-8 grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-border bg-border md:grid-cols-6">
        {([["Goals", stats.campaigns], ["People", stats.contacts], ["Awaiting you", stats.pending], ["Sent", stats.sent], ["Replies", stats.replies], ["Meetings", stats.meetings]] as const).map(([l, n]) => (
          <div key={l} className="bg-card p-5" data-testid={`stat-${l.toLowerCase().replace(/\s/g, "-")}`}>
            <div className="font-display text-5xl leading-none">{n}</div>
            <div className="mt-2 text-xs text-muted-foreground">{l}</div>
          </div>
        ))}
      </div>

      {next.length > 0 && (
        <div className="mb-8 grid gap-2 md:grid-cols-2">
          {next.map((n) => (
            <Link key={n.label} href={n.href} className="group flex items-center gap-3 rounded-xl border border-border bg-card px-4 py-3.5 transition hover:border-comet">
              <n.icon className="h-4 w-4 text-comet" /><span className="flex-1 text-sm">{n.label}</span>
              <ArrowUpRight className="h-4 w-4 text-muted-foreground transition group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-comet" />
            </Link>
          ))}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-[1.2fr_1fr]">
        <Panel title="Goals" action={<Link href="/campaigns" className="text-sm text-muted-foreground hover:text-foreground">All goals</Link>}>
          {campaigns.length === 0 ? (
            <EmptyState icon={Target} title="No goals yet" body="A goal tells Orbit who to find and why. Everything else follows from it." action={<Button asChild><Link href="/campaigns?new=1">Create a goal</Link></Button>} />
          ) : (
            <div className="divide-y divide-border">
              {campaigns.slice(0, 6).map((c) => {
                const n = data.contacts.filter((p) => p.campaignId === c.id && !p.excluded).length;
                return (
                  <Link key={c.id} href={`/campaigns/${c.id}`} className="block py-3.5 first:pt-0" data-testid={`link-campaign-${c.id}`}>
                    <div className="flex items-center justify-between gap-3"><span className="font-medium">{c.title}</span><StatusPill status={c.status} /></div>
                    <div className="mt-2 h-1 overflow-hidden rounded-full bg-secondary"><div className="h-full rounded-full bg-comet transition-all" style={{ width: `${Math.min(100, (n / Math.max(1, c.targetCount)) * 100)}%` }} /></div>
                    <div className="mt-1 text-xs text-muted-foreground">{n} of {c.targetCount} people · {c.strategyApproved ? "strategy approved" : "strategy not approved"}</div>
                  </Link>
                );
              })}
            </div>
          )}
        </Panel>
        <Panel title="Activity">
          {activity.length === 0 ? (
            <div className="py-10 text-center text-sm text-muted-foreground"><ActivityIcon className="mx-auto mb-2 h-5 w-5" />Quiet so far. Activity appears as Orbit plans, drafts and hears back.</div>
          ) : (
            <ol className="relative space-y-5 border-l border-border pl-5">
              {activity.slice(0, 12).map((a) => (
                <li key={a.id} className="relative" data-testid={`activity-${a.id}`}>
                  <span className="absolute -left-[25px] top-1.5 h-2 w-2 rounded-full bg-comet ring-4 ring-card" />
                  <div className="text-sm font-medium">{a.title}</div>
                  {a.detail && <div className="text-sm text-muted-foreground">{a.detail}</div>}
                  <div className="mt-0.5 font-mono text-[10px] uppercase tracking-wider text-muted-foreground">{ago(a.createdAt)}</div>
                </li>
              ))}
            </ol>
          )}
        </Panel>
      </div>
      {journey.enabled && (
        <div className="mt-6">
          {journey.isLoading ? (
            <div className="grid gap-6 lg:grid-cols-2"><Skeleton className="h-56" /><Skeleton className="h-56" /></div>
          ) : journey.error || !journey.data ? (
            <ErrorPanel title="Calls and notifications didn't load" error={journey.error} onRetry={() => journey.refetch()} />
          ) : (
            <div className="grid gap-6 lg:grid-cols-[1.3fr_1fr]">
              <UpcomingCalls calls={journey.data.calls} />
              <div className="space-y-6">
                <NotificationsPanel items={journey.data.notifications} />
                <UsageAndBlockers usage={journey.data.usage} blockers={journey.data.blockers} />
              </div>
            </div>
          )}
        </div>
      )}
      {data.replies.length > 0 && (
        <Link href="/inbox" className="mt-6 flex items-center gap-3 rounded-2xl bg-primary p-5 text-primary-foreground">
          <Inbox className="h-5 w-5" /><span className="flex-1">{data.replies.length} repl{data.replies.length === 1 ? "y" : "ies"} in your inbox</span><ArrowUpRight className="h-4 w-4" />
        </Link>
      )}
    </div>
  );
}

export function Current(){return <><Shell><Dashboard /></Shell><div style={{position:"fixed",bottom:8,right:12,zIndex:100,background:"#fff9ed",border:"1px solid #b6a98b",padding:"6px 12px",borderRadius:8,fontSize:12,color:"#3b3934"}}>Read-only design reference · example data</div></>;}
