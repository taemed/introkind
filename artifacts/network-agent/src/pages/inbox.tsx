import { useState } from "react";
import { Link } from "wouter";
import { Inbox as InboxIcon, RefreshCw, Plus, PenLine, CalendarPlus, Loader2 } from "lucide-react";
import { useRecordReply, useSyncInbox, useProposeMeeting, useGetCalendarSlots, getGetCalendarSlotsQueryKey, type Reply, type CalendarSlot } from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { PageHeader, PageSkeleton, ErrorPanel, EmptyState, Avatar } from "@/components/bits";
import { DraftDialog } from "@/components/draft-dialog";
import { useToast } from "@/hooks/use-toast";
import { errMsg, errStatus, useRefresh, useWorkspace, ago, when } from "@/lib/orbit";
import { cn } from "@/lib/utils";

export default function InboxPage() {
  const { data, isLoading, error, refetch } = useWorkspace();
  const [recordOpen, setRecordOpen] = useState(false);
  const [draftFor, setDraftFor] = useState<Reply | null>(null);
  const [meetFor, setMeetFor] = useState<Reply | null>(null);
  const sync = useSyncInbox();
  const refresh = useRefresh();
  const { toast } = useToast();
  if (isLoading) return <PageSkeleton />;
  if (error || !data) return <ErrorPanel error={error} onRetry={() => refetch()} />;

  return (
    <div>
      <PageHeader eyebrow="Inbox" title="People who wrote back" description="Gmail replies sync in. LinkedIn replies you record yourself, so Orbit never reads your LinkedIn inbox."
        actions={<>
          <Button variant="outline" onClick={() => setRecordOpen(true)} disabled={data.contacts.length === 0} data-testid="button-record-reply"><Plus className="mr-2 h-4 w-4" />Record LinkedIn reply</Button>
          <Button onClick={() => sync.mutate(undefined, { onSuccess: (r) => { refresh(); toast({ title: "Gmail checked", description: r.message }); }, onError: (e) => toast({ title: "Sync failed", description: errMsg(e), variant: "destructive" }) })} disabled={sync.isPending} data-testid="button-sync-gmail">
            <RefreshCw className={cn("mr-2 h-4 w-4", sync.isPending && "animate-spin")} />Sync Gmail</Button>
        </>} />

      {data.replies.length === 0 ? (
        <EmptyState icon={InboxIcon} title="No replies yet" body={<>Replies show up here once people respond. If Gmail isn't connected, <Link href="/connections" className="underline">connect it</Link> so Orbit can see email replies.</>} />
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
                    <Button size="sm" variant="outline" onClick={() => setMeetFor(r)} data-testid={`button-propose-meeting-${r.id}`}><CalendarPlus className="mr-1.5 h-3.5 w-3.5" />Propose a time</Button>
                  </div>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      {recordOpen && <RecordDialog contacts={data.contacts.map((c) => ({ id: c.id, name: c.name, company: c.company }))} onClose={() => setRecordOpen(false)} />}
      {draftFor && <DraftDialog open contactId={draftFor.contactId} contactName={draftFor.contactName} defaultKind="reply" kinds={["reply", "followup", "email", "linkedin_message"]} onOpenChange={(o) => !o && setDraftFor(null)} />}
      {meetFor && <MeetingDialog reply={meetFor} onClose={() => setMeetFor(null)} />}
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
        <DialogHeader><DialogTitle className="font-display text-3xl font-normal">Record a LinkedIn reply</DialogTitle><DialogDescription>Paste what they wrote so Orbit can help you respond.</DialogDescription></DialogHeader>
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

function MeetingDialog({ reply, onClose }: { reply: Reply; onClose: () => void }) {
  const slots = useGetCalendarSlots({ query: { queryKey: getGetCalendarSlotsQueryKey(), retry: false } });
  const [slot, setSlot] = useState<CalendarSlot | null>(null);
  const [title, setTitle] = useState(`Intro call with ${reply.contactName}`);
  const propose = useProposeMeeting();
  const refresh = useRefresh();
  const { toast } = useToast();
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-lg">
        <DialogHeader><DialogTitle className="font-display text-3xl font-normal">Propose a time</DialogTitle><DialogDescription>Open slots from your Google Calendar. Orbit drafts the proposal for your approval; nothing is sent yet.</DialogDescription></DialogHeader>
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
                  <div className="font-medium">{s.label || when(s.start, "EEE MMM d")}</div><div className="text-xs text-muted-foreground">{when(s.start, "h:mm a")} to {when(s.end, "h:mm a")}</div>
                </button>
              ))}
            </div>
            <div className="space-y-1.5"><Label>Title</Label><Input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={200} data-testid="input-meeting-title" /></div>
            <div className="flex justify-end"><Button disabled={!slot || !title.trim() || propose.isPending} data-testid="button-send-proposal"
              onClick={() => slot && propose.mutate({ data: { contactId: reply.contactId, start: slot.start, end: slot.end, title } }, { onSuccess: () => { refresh(); onClose(); toast({ title: "Proposal drafted", description: "Review it in Approvals." }); }, onError: (e) => toast({ title: "Couldn't propose", description: errMsg(e), variant: "destructive" }) })}>
              {propose.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Draft proposal</Button></div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
