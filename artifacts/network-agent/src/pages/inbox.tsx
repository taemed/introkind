import { useState } from "react";
import { Link } from "wouter";
import { Inbox as InboxIcon, RefreshCw, Plus, PenLine, CalendarPlus, Loader2, Copy, ArrowRight } from "lucide-react";
import { useGetConnections, useRecordReply, useSyncInbox, useProposeMeeting, useGetCalendarSlots, getGetCalendarSlotsQueryKey, type Conversation, type CalendarSlot } from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { PageHeader, PageSkeleton, ErrorPanel, EmptyState, Avatar, StatusPill } from "@/components/bits";
import { DraftDialog } from "@/components/draft-dialog";
import { useToast } from "@/hooks/use-toast";
import { errMsg, errStatus, useRefresh, useWorkspace, useJourney, ago, when } from "@/lib/orbit";
import { cn } from "@/lib/utils";

export default function InboxPage() {
  const { data, isLoading, error, refetch } = useWorkspace();
  const [recordOpen, setRecordOpen] = useState(false);
  const [draftFor, setDraftFor] = useState<Person | null>(null);
  const [meetFor, setMeetFor] = useState<Person | null>(null);
  const journey = useJourney();
  const sync = useSyncInbox();
  const refresh = useRefresh();
  const { toast } = useToast();
  const connections = useGetConnections({ query: { refetchInterval: 10000 } });
  const instagram = connections.data?.find(c => c.id === "instagram");
  if (isLoading) return <PageSkeleton />;
  if (error || !data) return <ErrorPanel error={error} onRetry={() => refetch()} />;

  return (
    <div>
      <PageHeader eyebrow="Inbox" title="People who wrote back" description="Gmail syncs exact conversations. LinkedIn and experimental Instagram reply scanning need your online companion. Import replies it cannot verify."
        actions={<>
          <Button variant="outline" onClick={() => setRecordOpen(true)} disabled={data.contacts.length === 0} data-testid="button-record-reply"><Plus className="mr-2 h-4 w-4" />Record a reply</Button>
          <Button onClick={() => sync.mutate(undefined, { onSuccess: (r) => { refresh(); toast({ title: "Gmail checked", description: r.message }); }, onError: (e) => toast({ title: "Sync failed", description: errMsg(e), variant: "destructive" }) })} disabled={sync.isPending} data-testid="button-sync-gmail">
            <RefreshCw className={cn("mr-2 h-4 w-4", sync.isPending && "animate-spin")} />Sync Gmail</Button>
        </>} />
      <div className="mb-5 rounded-xl border border-border bg-card p-4 text-sm" data-testid="instagram-reply-status">
        <p className="font-medium">Instagram reply checks · experimental</p>
        <p className="mt-1 text-muted-foreground">{instagram?.detail || (connections.error ? "Reply-check status unavailable. No sync is assumed." : "Loading reply-check status…")}</p>
        <Link href="/connections" className="mt-2 inline-block underline">Review companion connection</Link>
      </div>

      {journey.enabled && journey.isLoading ? (
        <div className="space-y-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-36" />)}</div>
      ) : journey.enabled && journey.error ? (
        <ErrorPanel title="Conversations didn't load" error={journey.error} onRetry={() => journey.refetch()} />
      ) : journey.enabled && journey.data ? (
        journey.data.conversations.length === 0 ? (
          <EmptyState icon={InboxIcon} title="No conversations yet" body={<>Threads appear once Introkind drafts or someone replies. If Gmail isn't connected, <Link href="/connections" className="underline">connect it</Link>.</>} />
        ) : (
          <div className="space-y-4">
            {sortConversations(journey.data.conversations).map((c) => (
              <ConversationCard key={`${c.contactId}-${c.campaignId}`} c={c} onDraft={() => setDraftFor({ contactId: c.contactId, contactName: c.contactName })} onMeet={() => setMeetFor({ contactId: c.contactId, contactName: c.contactName })} />
            ))}
          </div>
        )
      ) : data.replies.length === 0 ? (
        <EmptyState icon={InboxIcon} title="No replies yet" body={<>Replies show up here once people respond. If Gmail isn't connected, <Link href="/connections" className="underline">connect it</Link> so Introkind can see email replies.</>} />
      ) : (
        <div className="space-y-3">
          {data.replies.map((r) => (
            <article key={r.id} className="rise rounded-2xl border border-card-border bg-card p-5" data-testid={`card-reply-${r.id}`}>
              <div className="flex items-start gap-3">
                <Avatar name={r.contactName} />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-baseline gap-x-2"><span className="font-medium">{r.contactName}</span><span className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">{r.channel} · {ago(r.createdAt)}</span></div>
                  <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed">{r.body}</p>
                  <div className="mt-4 flex flex-wrap gap-2">
                    <Button size="sm" variant="outline" onClick={() => setDraftFor(r)} data-testid={`button-draft-reply-${r.id}`}><PenLine className="mr-1.5 h-3.5 w-3.5" />Draft reply</Button>
                    <Button size="sm" variant="outline" onClick={() => setMeetFor(r)} data-testid={`button-propose-meeting-${r.id}`}><CalendarPlus className="mr-1.5 h-3.5 w-3.5" />Schedule</Button>
                  </div>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      {recordOpen && <RecordDialog contacts={data.contacts.map((c) => ({ id: c.id, name: c.name, company: [c.company, data.campaigns.find(g => g.id === c.campaignId)?.title].filter(Boolean).join(" · ") }))} onClose={() => setRecordOpen(false)} />}
      {draftFor && <DraftDialog open contactId={draftFor.contactId} contactName={draftFor.contactName} defaultKind="reply" kinds={["reply", "followup", "email", "linkedin_message"]} onOpenChange={(o) => !o && setDraftFor(null)} />}
      {meetFor && <MeetingDialog person={meetFor} onClose={() => setMeetFor(null)} />}
    </div>
  );
}

function RecordDialog({ contacts, onClose }: { contacts: { id: string; name: string; company: string }[]; onClose: () => void }) {
  const [contactId, setContactId] = useState("");
  const [body, setBody] = useState("");
  const rec = useRecordReply();
  const refresh = useRefresh();
  const { toast } = useToast();
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader><DialogTitle className="font-display text-3xl font-normal">Record a reply</DialogTitle><DialogDescription>Explicit manual import: choose the correct person and goal, then paste their actual reply. Use this for Instagram, LinkedIn or email that could not be matched safely. This does not verify automatic sync.</DialogDescription></DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1.5"><Label>From</Label>
            <Select value={contactId} onValueChange={setContactId}><SelectTrigger data-testid="select-reply-contact"><SelectValue placeholder="Choose a person" /></SelectTrigger>
              <SelectContent>{contacts.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}{c.company ? ` · ${c.company}` : ""}</SelectItem>)}</SelectContent></Select></div>
          <div className="space-y-1.5"><Label>Their message</Label><Textarea rows={6} value={body} onChange={(e) => setBody(e.target.value)} maxLength={15000} data-testid="input-reply-body" /></div>
          <div className="flex justify-end"><Button disabled={!contactId || !body.trim() || rec.isPending} data-testid="button-save-reply"
            onClick={() => rec.mutate({ data: { contactId, body } }, { onSuccess: () => { refresh(); onClose(); toast({ title: "Reply recorded" }); }, onError: (e) => toast({ title: "Couldn't save", description: errMsg(e), variant: "destructive" }) })}>
            {rec.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Save reply</Button></div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function MeetingDialog({ person: reply, onClose }: { person: Person; onClose: () => void }) {
  const [intent, setIntent] = useState<"proposal" | "invitation">("proposal");
  const slots = useGetCalendarSlots({ query: { queryKey: getGetCalendarSlotsQueryKey(), retry: false } });
  const [slot, setSlot] = useState<CalendarSlot | null>(null);
  const { data: ws } = useWorkspace();
  const tz = ws?.profile.timezone || "UTC";
  const [title, setTitle] = useState(`Intro call with ${reply.contactName}`);
  const propose = useProposeMeeting();
  const refresh = useRefresh();
  const { toast } = useToast();
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-lg">
        <DialogHeader><DialogTitle className="font-display text-3xl font-normal">Schedule with {reply.contactName}</DialogTitle><DialogDescription>Open slots from your Google Calendar, inside your call hours. Either way Introkind only drafts; nothing is sent or booked until you approve it.</DialogDescription></DialogHeader>
        <div className="grid gap-2 sm:grid-cols-2">
          {([["proposal", "Propose a time", "Drafts a message suggesting this slot. No calendar change."], ["invitation", "Create invitation", "Drafts a calendar invite. Needs your approval before it's created."]] as const).map(([k, l, sub]) => (
            <button key={k} type="button" onClick={() => setIntent(k)} data-testid={`intent-${k}`}
              className={cn("rounded-xl border px-3 py-2.5 text-left transition", intent === k ? "border-comet bg-comet/5" : "border-border hover:border-foreground/30")}>
              <div className="text-sm font-medium">{l}</div><div className="text-xs text-muted-foreground">{sub}</div></button>
          ))}
        </div>
        {slots.isLoading ? (
          <div className="grid grid-cols-2 gap-2">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-14" />)}</div>
        ) : slots.error ? (
          <div className="rounded-xl border border-gold/40 bg-gold/10 p-4 text-sm">
            {errStatus(slots.error) === 409 || errStatus(slots.error) === 400 ? "Connect Google Calendar to see your availability." : errMsg(slots.error)}
            <Button size="sm" variant="outline" className="ml-2 mt-2" asChild><Link href="/connections">Open Connections</Link></Button>
          </div>
        ) : !slots.data?.length ? (
          <p className="py-6 text-center text-sm text-muted-foreground">No open slots found in the coming days.</p>
        ) : (
          <div className="space-y-3">
            <div className="grid max-h-64 grid-cols-2 gap-2 overflow-y-auto">
              {slots.data.map((s) => (
                <button key={s.start} onClick={() => setSlot(s)} data-testid={`slot-${s.start}`}
                  className={cn("rounded-xl border px-3 py-2.5 text-left text-sm transition", slot?.start === s.start ? "border-comet bg-comet/5" : "border-border hover:border-foreground/30")}>
                  <div className="font-medium">{s.label || tzRange(s, tz)}</div><div className="text-xs text-muted-foreground">{tz}</div>
                </button>
              ))}
            </div>
            <div className="space-y-1.5"><Label>Title</Label><Input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={200} data-testid="input-meeting-title" /></div>
            <div className="flex justify-end"><Button disabled={!slot || !title.trim() || propose.isPending} data-testid="button-send-proposal"
              onClick={() => slot && propose.mutate({ data: { intent, contactId: reply.contactId, start: slot.start, end: slot.end, title } }, { onSuccess: () => { refresh(); onClose(); toast({ title: intent === "invitation" ? "Invitation drafted" : "Proposal drafted", description: "Pending in Approvals. Nothing has been sent or booked." }); }, onError: (e) => toast({ title: "Couldn't propose", description: errMsg(e), variant: "destructive" }) })}>
              {propose.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}{intent === "invitation" ? "Draft invitation for approval" : "Draft proposal"}</Button></div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

type Person = { contactId: string; contactName: string };

function lastAt(c: Conversation) { return c.messages.reduce((m, x) => (x.createdAt > m ? x.createdAt : m), ""); }
function sortConversations(cs: Conversation[]) { return [...cs].sort((a, b) => lastAt(b).localeCompare(lastAt(a))); }

function ConversationCard({ c, onDraft, onMeet }: { c: Conversation; onDraft: () => void; onMeet: () => void }) {
  const { toast } = useToast();
  const msgs = [...c.messages].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  const pending = msgs.filter((m) => m.status === "pending");
  const lastOut = [...msgs].reverse().find((m) => m.direction !== "inbound");
  const handoff = c.mode === "manual" || c.channel === "linkedin";
  return (
    <article className="rise rounded-2xl border border-card-border bg-card p-5" data-testid={`card-conversation-${c.contactId}`}>
      <div className="flex flex-wrap items-start gap-3">
        <Avatar name={c.contactName} />
        <div className="min-w-0 flex-1">
          <div className="font-medium">{c.contactName}</div>
          <div className="truncate text-xs text-muted-foreground">{c.goal}</div>
        </div>
        <div className="flex flex-wrap gap-1.5">
          <span className="rounded-full border border-border px-2.5 py-0.5 font-mono text-[10px] uppercase tracking-wider text-muted-foreground">{c.channel} · {c.mode}</span>
          <StatusPill status={c.status} />
          {c.evidenceStatus && c.evidenceStatus !== "verified" && <StatusPill status={c.evidenceStatus} />}
        </div>
      </div>
      <ol className="mt-4 space-y-2 border-l border-border pl-4">
        {msgs.length === 0 && <li className="text-sm text-muted-foreground">No messages yet.</li>}
        {msgs.map((m) => (
          <li key={m.id} className={cn("rounded-xl p-3 text-sm", m.direction === "inbound" ? "bg-secondary/60" : "border border-border")} data-testid={`message-${m.id}`}>
            <div className="mb-1 flex flex-wrap items-center gap-2 font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
              {m.direction === "inbound" ? c.contactName : "You"} · {when(m.createdAt)}<StatusPill status={m.status} className="normal-case tracking-normal" />
            </div>
            <p className="whitespace-pre-wrap leading-relaxed">{m.body}</p>
          </li>
        ))}
      </ol>
      <div className="mt-4 flex flex-wrap gap-2">
        {pending.length > 0 && <Button size="sm" asChild><Link href="/approvals" data-testid={`link-edit-draft-${c.contactId}`}>Edit {pending.length} draft{pending.length > 1 ? "s" : ""} in Approvals<ArrowRight className="ml-1.5 h-3.5 w-3.5" /></Link></Button>}
        <Button size="sm" variant="outline" onClick={onDraft} data-testid={`button-draft-${c.contactId}`}><PenLine className="mr-1.5 h-3.5 w-3.5" />Draft reply</Button>
        <Button size="sm" variant="outline" onClick={onMeet} data-testid={`button-schedule-${c.contactId}`}><CalendarPlus className="mr-1.5 h-3.5 w-3.5" />Schedule</Button>
        {handoff && lastOut && (
          <Button size="sm" variant="ghost" data-testid={`button-handoff-${c.contactId}`}
            onClick={() => navigator.clipboard.writeText(lastOut.body).then(() => toast({ title: "Copied for manual send", description: "Introkind cannot verify messages sent outside the app. Record subsequent replies in this conversation." }), () => toast({ title: "Couldn't copy", variant: "destructive" }))}>
            <Copy className="mr-1.5 h-3.5 w-3.5" />Hand off: copy to send myself</Button>
        )}
      </div>
    </article>
  );
}

function tzRange(s: CalendarSlot, tz: string) {
  try {
    const d = new Intl.DateTimeFormat(undefined, { timeZone: tz, weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
    const t = new Intl.DateTimeFormat(undefined, { timeZone: tz, hour: "numeric", minute: "2-digit" });
    return `${d.format(new Date(s.start))} to ${t.format(new Date(s.end))}`;
  } catch { return s.start; }
}
