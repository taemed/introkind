import { AlertTriangle, Bell, CalendarCheck, Check, ExternalLink, Gauge, Video } from "lucide-react";
import { useReadNotification, type CallRecord, type OrbitNotification, type OrbitUsage } from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Panel, StatusPill } from "@/components/bits";
import { useToast } from "@/hooks/use-toast";
import { ago, errMsg, useRefresh } from "@/lib/orbit";
import { cn } from "@/lib/utils";

export function UpcomingCalls({ calls }: { calls: CallRecord[] }) {
  const upcoming = [...calls].filter(c=>Date.parse(c.end)>Date.now()).sort((a, b) => a.start.localeCompare(b.start));
  return (
    <Panel title="Upcoming calls" action={<span className="font-mono text-[11px] text-muted-foreground">{upcoming.length}</span>}>
      {upcoming.length === 0 ? (
        <div className="py-8 text-center text-sm text-muted-foreground"><CalendarCheck className="mx-auto mb-2 h-5 w-5" />No calls yet. Confirmed calls show up here with a briefing.</div>
      ) : (
        <div className="space-y-3">
          {upcoming.map((c) => {
            const confirmed = c.status === "confirmed";
            return (
              <article key={c.id} className="rise rounded-xl border border-border p-4" data-testid={`card-call-${c.id}`}>
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="font-medium">{c.contactName}</div>
                    <div className="text-xs text-muted-foreground">{new Intl.DateTimeFormat("en-GB",{timeZone:c.timezone,dateStyle:"medium",timeStyle:"short"}).format(new Date(c.start))} to {new Intl.DateTimeFormat("en-GB",{timeZone:c.timezone,timeStyle:"short"}).format(new Date(c.end))} · {c.timezone}</div>
                    {c.attendee && <div className="text-xs text-muted-foreground">{c.attendee}</div>}
                  </div>
                  <StatusPill status={c.status} className={cn(confirmed && "border-sage/30 bg-sage/10 text-sage", c.status === "conference_pending" && "border-gold/40 bg-gold/15")} />
                </div>
                {c.status === "conference_pending" && <p className="mt-2 text-xs text-[hsl(36_70%_32%)]">The event exists, but the video link isn't ready yet. Check back or open the event.</p>}
                <div className="mt-3 flex flex-wrap gap-2">
                  {c.joinUrl && <Button size="sm" asChild><a href={c.joinUrl} target="_blank" rel="noreferrer" data-testid={`link-join-${c.id}`}><Video className="mr-1.5 h-3.5 w-3.5" />Join</a></Button>}
                  {c.eventUrl && <Button size="sm" variant="outline" asChild><a href={c.eventUrl} target="_blank" rel="noreferrer" data-testid={`link-event-${c.id}`}><ExternalLink className="mr-1.5 h-3.5 w-3.5" />Calendar event</a></Button>}
                </div>
                {c.providerId && <div className="mt-2 font-mono text-[10px] text-muted-foreground">Event ID {c.providerId}</div>}
                {c.briefing && (
                  <details className="mt-3 rounded-lg bg-secondary/50 p-3 text-sm">
                    <summary className="cursor-pointer text-xs font-medium">Briefing</summary>
                    <p className="mt-2 whitespace-pre-wrap leading-relaxed text-muted-foreground">{c.briefing}</p>
                    {c.sources.length > 0 && <ul className="mt-2 space-y-0.5">{c.sources.map((s) => <li key={s}><a href={s} target="_blank" rel="noreferrer" className="break-all text-[11px] text-comet hover:underline">{s}</a></li>)}</ul>}
                  </details>
                )}
              </article>
            );
          })}
        </div>
      )}
    </Panel>
  );
}

export function NotificationsPanel({ items }: { items: OrbitNotification[] }) {
  const read = useReadNotification();
  const refresh = useRefresh();
  const { toast } = useToast();
  const sorted = [...items].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const unread = sorted.filter((n) => !n.read).length;
  return (
    <Panel title="Notifications" action={<span className="font-mono text-[11px] text-comet">{unread} unread</span>}>
      {sorted.length === 0 ? (
        <div className="py-8 text-center text-sm text-muted-foreground"><Bell className="mx-auto mb-2 h-5 w-5" />Nothing to report.</div>
      ) : (
        <ul className="divide-y divide-border">
          {sorted.slice(0, 12).map((n) => (
            <li key={n.id} className={cn("flex gap-3 py-3 transition-opacity", n.read && "opacity-60")} data-testid={`notification-${n.id}`}>
              <span className={cn("mt-1.5 h-2 w-2 shrink-0 rounded-full", n.read ? "bg-border" : "bg-comet")} />
              <div className="min-w-0 flex-1">
                <div className="text-sm font-medium">{n.title}</div>
                {n.body && <div className="text-sm text-muted-foreground">{n.body}</div>}
                <div className="mt-1 flex flex-wrap items-center gap-3 font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                  {ago(n.createdAt)}
                  <span>{n.status.replaceAll("_"," ")}</span>
                  {n.joinUrl && <a href={n.joinUrl} target="_blank" rel="noreferrer" className="normal-case tracking-normal text-comet hover:underline">Join link</a>}
                </div>
              </div>
              {!n.read && (
                <Button size="sm" variant="ghost" className="h-7 px-2 text-xs" disabled={read.isPending && read.variables?.id === n.id} data-testid={`button-read-${n.id}`}
                  onClick={() => read.mutate({ id: n.id }, { onSuccess: () => refresh(), onError: (e) => toast({ title: "Couldn't mark read", description: errMsg(e), variant: "destructive" }) })}>
                  <Check className="mr-1 h-3 w-3" />Read</Button>
              )}
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

export function UsageAndBlockers({ usage, blockers }: { usage: OrbitUsage; blockers: string[] }) {
  const tokenUsed = Math.max(usage.actualTokens, usage.reservedTokens);
  const bars: [string, number, number][] = [["AI tokens", tokenUsed, usage.tokenLimit], ["Tool calls", usage.toolCalls, usage.toolLimit]];
  return (
    <Panel title="Today's budget" action={<Gauge className="h-4 w-4 text-muted-foreground" />}>
      <div className="space-y-4">
        {bars.map(([l, n, max]) => {
          const pct = max ? Math.min(100, (n / max) * 100) : 0;
          return (
            <div key={l} data-testid={`usage-${l.replace(/\s/g, "-").toLowerCase()}`}>
              <div className="mb-1 flex justify-between text-xs"><span>{l}</span><span className="font-mono text-muted-foreground">{n.toLocaleString()} / {max.toLocaleString()}</span></div>
              <div className="h-1.5 overflow-hidden rounded-full bg-secondary"><div className={cn("h-full origin-left rounded-full transition-transform duration-700", pct > 85 ? "bg-destructive" : "bg-comet")} style={{ width: "100%", transform: `scaleX(${pct / 100})` }} /></div>
            </div>
          );
        })}
        <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
          {usage.model && <span className="font-mono">{usage.model}</span>}
          {usage.failedOperations > 0 && <span className="text-destructive">{usage.failedOperations} failed operation{usage.failedOperations === 1 ? "" : "s"}</span>}
          <span>{usage.day}</span>
        </div>
        {usage.note && <p className="text-xs text-muted-foreground">{usage.note}</p>}
        {blockers.length > 0 && (
          <div className="rounded-xl border border-gold/40 bg-gold/10 p-3" data-testid="list-blockers">
            <div className="mb-1 flex items-center gap-1.5 text-sm font-medium"><AlertTriangle className="h-4 w-4 text-[hsl(36_70%_32%)]" />What's holding Orbit back</div>
            <ul className="list-disc space-y-0.5 pl-5 text-xs text-muted-foreground">{blockers.map((b) => <li key={b}>{b}</li>)}</ul>
          </div>
        )}
      </div>
    </Panel>
  );
}
