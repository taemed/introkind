import { useState } from "react";
import { CalendarDays, ExternalLink, ShieldCheck, Video } from "lucide-react";
import type { CallRecord, Contact } from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { StatusPill } from "@/components/bits";

/** Provider details and sourced briefing only; never infer a callable meeting from an event URL. */
export function NextConversation({ call, contact }: { call: CallRecord; contact?: Contact }) {
  const [open, setOpen] = useState(false);
  const time = new Intl.DateTimeFormat("en-GB", { timeZone: call.timezone, dateStyle: "full", timeStyle: "short" }).format(new Date(call.start));
  const duration = Math.round((Date.parse(call.end) - Date.parse(call.start)) / 60000);
  return <>
    <section className="concierge-feature" aria-labelledby="featured-call" data-testid={`card-call-${call.id}`}>
      <div className="concierge-feature-copy">
        <div className="concierge-call-label"><span className="dot" />Next meaningful conversation</div>
        <h2 id="featured-call">{call.contactName}</h2>
        <div className="concierge-role">{[contact?.role, contact?.company].filter(Boolean).join(" · ") || call.attendee}<span className="ml-2 inline-block"><StatusPill status={call.status} /></span></div>
        <p className="concierge-reason">{contact?.rationale || "A little context before you meet. Review the briefing and its sources before relying on the details."}</p>
        <div className="concierge-time"><CalendarDays aria-hidden="true" /><span>{time} · {call.timezone}<span className="concierge-chip">{duration} minutes</span></span></div>
        <div className="concierge-actions">
          <Button onClick={() => setOpen(true)} data-testid={`button-briefing-${call.id}`}>{call.briefing ? "Open your briefing" : "See conversation details"}</Button>
          {call.status === "confirmed" && call.joinUrl && <Button variant="outline" asChild><a href={call.joinUrl} target="_blank" rel="noreferrer" data-testid={`link-join-${call.id}`}><Video className="mr-2 h-4 w-4" />Join conversation</a></Button>}
          {call.eventUrl && <Button variant="outline" asChild><a href={call.eventUrl} target="_blank" rel="noreferrer" data-testid={`link-event-${call.id}`}><ExternalLink className="mr-2 h-4 w-4" />Calendar event</a></Button>}
        </div>
      </div>
      <div className="concierge-feature-side">
        <div className="concierge-prepared-head"><strong>A little preparation</strong><span className="concierge-ready">{call.briefing ? "Briefing available" : "Details available"}</span></div>
        <p className="mt-5 whitespace-pre-wrap text-sm leading-relaxed text-muted-foreground">{call.briefing ? `${call.briefing.slice(0, 340)}${call.briefing.length > 340 ? "…" : ""}` : "There isn't a briefing yet. Open the conversation details for the information available so far."}</p>
        <div className="mt-5 flex gap-2 text-xs leading-relaxed text-muted-foreground"><ShieldCheck className="h-4 w-4 shrink-0" /><span>{call.sources.length ? `${call.sources.length} source${call.sources.length === 1 ? "" : "s"} to review. Independently verify context before your call.` : "No source links available. Treat the context as unverified."}</span></div>
        {call.status === "conference_pending" && <p className="mt-4 text-sm font-medium text-[hsl(36_70%_32%)]">The event exists, but the video link isn't ready yet. This is not yet a callable confirmation.</p>}
      </div>
    </section>
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="max-h-[85dvh] overflow-y-auto sm:max-w-xl">
        <DialogHeader><div className="concierge-kicker">Prepared conversation</div><DialogTitle className="font-display text-3xl">A little context for {call.contactName}</DialogTitle><DialogDescription>{time} · {call.timezone} · {duration} minutes</DialogDescription></DialogHeader>
        <StatusPill status={call.status} />
        <p className="text-sm text-muted-foreground">{call.attendee}</p>
        <p className="whitespace-pre-wrap text-sm leading-relaxed">{call.briefing || "No briefing available yet."}</p>
        {call.sources.length > 0 && <div><h3 className="mb-2 font-medium">Sources to review</h3><ul className="space-y-2">{call.sources.map(s => <li key={s}><a href={s} target="_blank" rel="noreferrer" className="break-all text-sm text-primary underline">{s}</a></li>)}</ul></div>}
        {call.providerId && <p className="break-all text-xs text-muted-foreground">Calendar event ID: {call.providerId}</p>}
        <Button variant="outline" onClick={() => setOpen(false)} data-testid="button-close-briefing">Close briefing</Button>
      </DialogContent>
    </Dialog>
  </>;
}
