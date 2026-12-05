import { useState } from "react";
import { Link } from "wouter";
import { Check, X, RotateCw, CircleCheck, CheckSquare, Loader2 } from "lucide-react";
import { useDecideAction, type AgentAction, type ActionDecision } from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { PageHeader, PageSkeleton, ErrorPanel, EmptyState, StatusPill, Avatar } from "@/components/bits";
import { useToast } from "@/hooks/use-toast";
import { errMsg, useRefresh, useWorkspace, ago, when, KIND_LABEL } from "@/lib/orbit";
import { cn } from "@/lib/utils";

const TABS = [
  { key: "review", label: "Needs review", match: ["pending"] },
  { key: "attention", label: "Needs attention", match: ["failed", "uncertain"] },
  { key: "outbox", label: "Queued", match: ["queued", "running"] },
  { key: "history", label: "History", match: ["sent", "rejected"] },
] as const;

export default function Approvals() {
  const { data, isLoading, error, refetch } = useWorkspace();
  const [tab, setTab] = useState<(typeof TABS)[number]["key"]>("review");
  if (isLoading) return <PageSkeleton />;
  if (error || !data) return <ErrorPanel error={error} onRetry={() => refetch()} />;
  const cur = TABS.find((t) => t.key === tab)!;
  const list = data.actions.filter((a) => (cur.match as readonly string[]).includes(a.status));

  return (
    <div>
      <PageHeader eyebrow="Approvals" title="Your words, your call" description="Edit anything before approving. Gmail or the browser companion must confirm delivery. Instagram is experimental and needs its own exact first-send approval; LinkedIn approval does not grant it." />
      <div className="mb-6 flex gap-1 overflow-x-auto border-b border-border">
        {TABS.map((t) => {
          const n = data.actions.filter((a) => (t.match as readonly string[]).includes(a.status)).length;
          return (
            <button key={t.key} onClick={() => setTab(t.key)} data-testid={`tab-${t.key}`}
              className={cn("relative whitespace-nowrap px-4 py-2.5 text-sm transition", tab === t.key ? "text-foreground" : "text-muted-foreground hover:text-foreground")}>
              {t.label} <span className="ml-1 font-mono text-xs text-muted-foreground">{n}</span>
              {tab === t.key && <span className="absolute inset-x-3 -bottom-px h-0.5 rounded-full bg-comet" />}
            </button>
          );
        })}
      </div>
      {!data.profile.liveEnabled && (tab === "outbox" || tab === "review") && list.length > 0 && (
        <div className="mb-4 rounded-xl border border-gold/40 bg-gold/10 px-4 py-3 text-sm">Live sending is off, so queued messages will wait. <Link href="/settings" className="underline">Turn it on in Settings</Link> when you're ready.</div>
      )}
      {list.length === 0 ? (
        <EmptyState icon={CheckSquare} title={tab === "review" ? "Nothing waiting on you" : "Nothing here"} body={tab === "review" ? "New drafts land here. Generate one from People, or let an active goal draft for you." : "Messages move here as their status changes."} />
      ) : (
        <div className="space-y-4">{list.map((a) => <ActionCard key={a.id} a={a} instagramConfirmed={Boolean(data.instagramFirstSendConfirmed)} />)}</div>
      )}
    </div>
  );
}

export function ActionCard({ a, instagramConfirmed }: { a: AgentAction; instagramConfirmed: boolean }) {
  const [subject, setSubject] = useState(a.subject);
  const [body, setBody] = useState(a.body);
  const [firstAck, setFirstAck] = useState(false);
  const needsInstagramFirst = a.channel === "instagram" && !instagramConfirmed;
  const decide = useDecideAction();
  const refresh = useRefresh();
  const { toast } = useToast();
  const [busy, setBusy] = useState<string | null>(null);
  const editable = a.status === "pending";
  let meetingDetails = "";
  if (a.kind === "calendar_event") {
    try {
      const m = JSON.parse(a.metadata);
      if (!m.timezone || !m.start || !m.end) throw new Error("Missing meeting details");
      const format = (value: string) => new Date(value).toLocaleString("en-GB", { timeZone: m.timezone, dateStyle: "full", timeStyle: "short" });
      meetingDetails = `${format(m.start)} – ${format(m.end)} (${m.timezone})`;
    } catch { meetingDetails = "Meeting details need review. Propose this meeting again before approving."; }
  }
  const go = (decision: ActionDecision["decision"], msg: string) => {
    setBusy(decision);
    decide.mutate({ id: a.id, data: { decision, ...(needsInstagramFirst && firstAck ? { approveInstagramFirstSend: true } : {}), ...(editable ? { subject, body } : {}) } }, {
      onSuccess: () => { refresh(); toast({ title: msg }); },
      onError: (e) => toast({ title: "That didn't go through", description: errMsg(e), variant: "destructive" }),
      onSettled: () => setBusy(null),
    });
  };
  const B = ({ d, icon: I, label, msg, variant = "outline" }: { d: ActionDecision["decision"]; icon: typeof Check; label: string; msg: string; variant?: "outline" | "default" | "ghost" }) => (
    <Button size="sm" variant={variant} disabled={decide.isPending || (needsInstagramFirst && ["approve", "retry"].includes(d) && !firstAck)} onClick={() => go(d, msg)} data-testid={`button-${d}-${a.id}`}>
      {busy === d ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <I className="mr-1.5 h-3.5 w-3.5" />}{label}
    </Button>
  );

  return (
    <article className="rise rounded-2xl border border-card-border bg-card p-5 md:p-6" data-testid={`card-action-${a.id}`}>
      <header className="mb-4 flex flex-wrap items-center gap-3">
        <Avatar name={a.contactName} />
        <div className="min-w-0 flex-1">
          <div className="font-medium">{a.contactName}</div>
          <div className="text-xs text-muted-foreground">{KIND_LABEL[a.kind] ?? a.kind} via {a.channel} · {a.campaignTitle} · {ago(a.createdAt)}</div>
        </div>
        <StatusPill status={a.status} />
      </header>
      {a.channel === "instagram" && <p className="mb-3 break-all rounded-lg bg-secondary/50 p-3 text-sm" data-testid={`instagram-recipient-${a.id}`}>Exact Instagram recipient: {a.recipientUrl || "Missing — generate a new draft"}. Experimental browser sending, not a Meta-approved API.</p>}
      {meetingDetails && <p className="mb-3 rounded-lg bg-secondary/50 p-3 text-sm" data-testid={`meeting-details-${a.id}`}>{meetingDetails}</p>}
      {editable ? (
        <div className="space-y-2">
          {(a.channel === "email" || (a.subject && a.channel !== "instagram")) && <Input value={subject} onChange={(e) => setSubject(e.target.value)} maxLength={500} placeholder="Subject" data-testid={`input-subject-${a.id}`} />}
          <Textarea rows={Math.min(12, Math.max(4, body.split("\n").length + 1))} value={body} onChange={(e) => { setBody(e.target.value); setFirstAck(false); }} maxLength={a.channel === "instagram" ? 1000 : 6000} className="leading-relaxed" data-testid={`input-body-${a.id}`} />
          <div className="text-right font-mono text-[10px] text-muted-foreground">{body.length} chars{a.channel === "instagram" ? " · Prototype limit: 1,000" : a.kind === "connection_request" ? " · LinkedIn notes cap at 200" : ""}</div>
        </div>
      ) : (
        <div className="rounded-xl bg-secondary/50 p-4">
          {a.subject && a.channel !== "instagram" && <div className="mb-1 font-medium">{a.subject}</div>}
          <p className="whitespace-pre-wrap text-sm leading-relaxed">{a.body}</p>
        </div>
      )}
      {a.error && <p className="mt-3 rounded-lg bg-destructive/5 px-3 py-2 text-sm text-destructive">{a.error}</p>}
      {a.status === "uncertain" && <p className="mt-3 text-sm text-muted-foreground">{a.kind === "calendar_event" ? "Check original event performs a read-only Google lookup, at most once hourly. It never sends another invitation. Missing or mismatched events stay unresolved; inspect the original Google calendar. Your goal stays paused even after verification." : `Introkind couldn't confirm delivery. Check the actual ${a.channel} conversation before confirming or explicitly retrying. Uncertain sends are never automatically retried.`}</p>}
      {needsInstagramFirst && ["pending", "failed", "uncertain"].includes(a.status) && <label className="mt-4 flex items-start gap-3 rounded-xl border border-border bg-secondary/40 p-4 text-sm"><Checkbox checked={firstAck} onCheckedChange={(v) => setFirstAck(v === true)} data-testid={`checkbox-instagram-first-${a.id}`} /><span>I approve this exact recipient and message as Instagram's separate controlled first send. Only this action may run until I or Instagram confirm delivery. Before retrying, I have checked the destination for an existing send.</span></label>}
      {(a.status === "queued" || a.status === "running") && <p className="mt-3 text-xs text-muted-foreground">{a.status === "queued" ? "Approved and waiting for the sender. Not sent yet." : "A sender has picked this up."}{a.scheduledAt && ` Scheduled ${when(a.scheduledAt)}.`}</p>}
      <footer className="mt-4 flex flex-wrap justify-end gap-2">
        {a.status === "pending" && <><B d="reject" icon={X} label="Reject" msg="Draft rejected" variant="ghost" /><B d="approve" icon={Check} label="Approve" msg="Approved and queued. Not sent yet." variant="default" /></>}
        {a.status === "failed" && <><B d="reject" icon={X} label="Drop it" msg="Dropped" variant="ghost" /><B d="retry" icon={RotateCw} label="Retry" msg="Queued for another try" /></>}
        {a.status === "uncertain" && (a.kind === "calendar_event" ? <B d="retry" icon={RotateCw} label="Check original event" msg="Booking status refreshed. No invitation sent; unresolved checks are limited to once hourly." /> : <><B d="retry" icon={RotateCw} label="Retry" msg="Queued for another try" /><B d="confirm_sent" icon={CircleCheck} label="I see it was sent" msg="Marked as sent" variant="default" /></>)}
      </footer>
    </article>
  );
}
