import { AlertTriangle, ShieldCheck, Mail, Linkedin, Instagram, CalendarClock } from "lucide-react";
import type { Delegation, DelegationDurationMinutes } from "@workspace/api-client-react";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Seg } from "@/components/campaign-form";
import { cn } from "@/lib/utils";
import { FREE_PLAN } from "@/lib/free-plan";

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, Number.isFinite(n) ? n : lo));

export function DelegationSettings({ value, onChange, timezone, blockers = [] }: {
  value: Delegation; onChange: (d: Delegation) => void; timezone: string; blockers?: string[];
}) {
  const d = value;
  const set = <K extends keyof Delegation>(k: K, v: Delegation[K]) => {
    // Any change to the boundaries requires a fresh explicit approval.
    onChange({ ...d, [k]: v, approved: k === "approved" ? (v as boolean) : false });
  };
  const toggleDay = (i: number) => {
    const next = d.workdays.includes(i) ? d.workdays.filter((x) => x !== i) : [...d.workdays, i].sort();
    if (next.length) set("workdays", next);
  };
  const hoursInvalid = d.endHour <= d.startHour;

  return (
    <div className="space-y-6" data-testid="panel-delegation">
      <div className="grid gap-3 rounded-xl border border-border bg-secondary/40 p-4 text-xs leading-relaxed text-muted-foreground sm:grid-cols-3">
        <div><div className="mb-1 font-mono text-[10px] uppercase tracking-widest text-comet">1 · Authorization</div>The channels and boundaries below. What Introkind may ever do for you.</div>
        <div><div className="mb-1 font-mono text-[10px] uppercase tracking-widest text-comet">2 · Readiness</div>Whether a channel actually works right now: Google connected, LinkedIn companion online.</div>
        <div><div className="mb-1 font-mono text-[10px] uppercase tracking-widest text-comet">3 · First send</div>You still approve the exact first message and recipient before anything leaves.</div>
      </div>

      <div>
        <div className="mb-2 text-sm font-medium">Channels Introkind may use</div>
        <div className="space-y-2">
          {([["email", Mail, "Email through Gmail", "Drafts and, once live, sends from your connected Gmail."], ["linkedin", Linkedin, "LinkedIn", "Requires the companion running in your browser while online."], ["instagram", Instagram, "Instagram · experimental", "Optional companion site access and a separate exact first-send approval. Not approved by Meta; replies are imported manually."], ["scheduling", CalendarClock, "Scheduling", "Reads free/busy and drafts calendar invitations for approval."]] as const).map(([k, Icon, l, sub]) => (
            <label key={k} className="flex cursor-pointer items-start gap-3 rounded-xl border border-border bg-card px-4 py-3 transition hover:border-foreground/25">
              <Icon className="mt-0.5 h-4 w-4 text-comet" />
              <div className="flex-1"><div className="text-sm font-medium">{l}</div><div className="text-xs text-muted-foreground">{sub}</div></div>
              <Switch checked={Boolean(d[k])} onCheckedChange={(v) => set(k, v)} data-testid={`switch-delegation-${k}`} />
            </label>
          ))}
        </div>
      </div>

      <div className="space-y-3">
        <div className="text-sm font-medium">Call hours <span className="font-normal text-muted-foreground">in {timezone || "UTC"}</span></div>
        <div className="flex flex-wrap gap-1.5">
          {DAYS.map((l, i) => (
            <button key={l} type="button" onClick={() => toggleDay(i)} data-testid={`day-${i}`}
              className={cn("w-12 rounded-lg border py-1.5 text-xs transition active:scale-95", d.workdays.includes(i) ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card text-muted-foreground hover:border-foreground/30")}>{l}</button>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-3">
          <N l="From (hour)" v={d.startHour} min={0} max={22} on={(n) => set("startHour", n)} id="start-hour" />
          <N l="Until (hour)" v={d.endHour} min={1} max={23} on={(n) => set("endHour", n)} id="end-hour" />
        </div>
        {hoursInvalid && <p className="text-xs text-destructive">End hour must be after start hour.</p>}
        <div className="space-y-1.5"><Label>Call length</Label>
          <Seg value={String(d.durationMinutes)} options={[["15", "15m"], ["30", "30m"], ["45", "45m"], ["60", "60m"]]} onChange={(v) => set("durationMinutes", Number(v) as DelegationDurationMinutes)} /></div>
        <div className="grid grid-cols-2 gap-3">
          <N l="Minimum notice (hours)" v={d.noticeHours} min={1} max={168} on={(n) => set("noticeHours", n)} id="notice" />
          <N l="Buffer between (min)" v={d.bufferMinutes} min={0} max={120} on={(n) => set("bufferMinutes", n)} id="buffer" />
        </div>
      </div>

      <div className="space-y-3">
        <div className="text-sm font-medium">Daily budget</div>
        <div className="grid grid-cols-2 gap-3">
          <N l="AI tokens" v={d.dailyAiTokens} min={20000} max={FREE_PLAN.dailyAiTokens} step={5000} on={(n) => set("dailyAiTokens", clamp(n, 20000, FREE_PLAN.dailyAiTokens))} id="tokens" />
          <N l="Tool calls" v={d.dailyToolCalls} min={10} max={FREE_PLAN.dailyToolCalls} on={(n) => set("dailyToolCalls", clamp(n, 10, FREE_PLAN.dailyToolCalls))} id="tools" />
        </div>
        <p className="text-xs text-muted-foreground">Free account: up to 80,000 reserved AI tokens and 100 tool calls per day, shared across your goals. AI and tool budgets reset at midnight UTC. Reservations can exceed actual model usage; research and reply checks also use this allowance. You can set a lower budget. Paid plans are coming soon.</p>
      </div>

      {blockers.length > 0 && (
        <div className="rounded-xl border border-gold/40 bg-gold/10 p-4" data-testid="list-blockers">
          <div className="mb-1.5 flex items-center gap-2 text-sm font-medium"><AlertTriangle className="h-4 w-4 text-[hsl(36_70%_32%)]" />Not ready yet</div>
          <ul className="list-disc space-y-1 pl-5 text-xs text-muted-foreground">{blockers.map((b) => <li key={b}>{b}</li>)}</ul>
        </div>
      )}

      <label className={cn("flex items-start gap-3 rounded-xl border-2 p-4 transition-colors", d.approved ? "border-sage/50 bg-sage/5" : "border-border")}>
        <Checkbox checked={d.approved} disabled={hoursInvalid} onCheckedChange={(v) => set("approved", v === true)} data-testid="checkbox-delegation-approved" className="mt-0.5" />
        <div className="text-sm">
          <div className="flex items-center gap-1.5 font-medium">{d.approved && <ShieldCheck className="h-4 w-4 text-sage" />}I approve these operating boundaries</div>
          <div className="mt-0.5 text-xs text-muted-foreground">Introkind stays inside them. Changing any boundary clears this approval. This does not turn on live sending and does not approve any specific message.</div>
        </div>
      </label>
    </div>
  );
}

function N({ l, v, min, max, step = 1, on, id }: { l: string; v: number; min: number; max: number; step?: number; on: (n: number) => void; id: string }) {
  return (
    <div className="space-y-1.5"><Label className="text-xs">{l}</Label>
      <Input type="number" min={min} max={max} step={step} value={v} onChange={(e) => on(Number(e.target.value))} onBlur={(e) => on(clamp(Number(e.target.value), min, max))} data-testid={`input-${id}`} /></div>
  );
}
