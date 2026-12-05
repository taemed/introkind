import { useState } from "react";
import { Loader2 } from "lucide-react";
import type { CampaignInput } from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

export const emptyCampaign: CampaignInput = { title: "", goal: "", audience: "", outcome: "", channel: "linkedin", mode: "manual", targetCount: 20 };

export function CampaignForm({ initial, onSubmit, busy, submitLabel, lockChannel }: {
  initial: CampaignInput; onSubmit: (v: CampaignInput) => void; busy: boolean; submitLabel: string; lockChannel?: boolean;
}) {
  const [v, setV] = useState<CampaignInput>(initial);
  const set = <K extends keyof CampaignInput>(k: K, val: CampaignInput[K]) => setV((p) => ({ ...p, [k]: val }));
  const invalid = !v.title.trim() || v.goal.trim().length < 5 || v.audience.trim().length < 3 || v.outcome.trim().length < 3 || v.targetCount < 1 || v.targetCount > 100;

  return (
    <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); if (!invalid) onSubmit({ ...v, targetCount: Number(v.targetCount) }); }}>
      <div className="space-y-1.5">
        <Label>Name this goal</Label>
        <Input value={v.title} maxLength={160} onChange={(e) => set("title", e.target.value)} placeholder="Summer product internships" data-testid="input-campaign-title" />
      </div>
      <div className="space-y-1.5">
        <Label>What are you trying to make happen?</Label>
        <Textarea rows={3} value={v.goal} maxLength={3000} onChange={(e) => set("goal", e.target.value)} placeholder="Get five conversations with PMs at climate-tech startups before recruiting season closes." data-testid="input-campaign-goal" />
      </div>
      <div className="space-y-1.5">
        <Label>Who should Introkind look for?</Label>
        <Textarea rows={2} value={v.audience} maxLength={2000} onChange={(e) => set("audience", e.target.value)} placeholder="Product managers and APM alumni at Series A to C climate companies in the Bay Area." data-testid="input-campaign-audience" />
      </div>
      <div className="space-y-1.5">
        <Label>A good outcome looks like</Label>
        <Input value={v.outcome} maxLength={500} onChange={(e) => set("outcome", e.target.value)} placeholder="20-minute call" data-testid="input-campaign-outcome" />
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="space-y-1.5">
          <Label>Channel</Label>
          <Seg disabled={lockChannel} value={v.channel} options={[["linkedin", "LinkedIn"], ["email", "Email"], ["instagram", "Instagram"]]} onChange={(x) => set("channel", x as CampaignInput["channel"])} />
          {v.channel === "instagram" && <p className="text-xs text-muted-foreground">Experimental browser-based DMs, not a Meta-approved API. Requires optional Instagram site access, channel permission and separate first-send approval. Replies must be recorded manually in Inbox.</p>}
        </div>
        <div className="space-y-1.5">
          <Label>Mode</Label>
          <Seg value={v.mode} options={[["manual", "Manual"], ["auto", "Auto"]]} onChange={(x) => set("mode", x as CampaignInput["mode"])} />
        </div>
        <div className="space-y-1.5">
          <Label>People to reach</Label>
          <Input type="number" min={1} max={100} value={v.targetCount} onChange={(e) => set("targetCount", Number(e.target.value))} data-testid="input-campaign-target" />
        </div>
      </div>
      <p className="text-xs text-muted-foreground">
        {v.mode === "auto" ? "Auto queues approved messages within your daily limit once the strategy is approved and the goal is active." : "Manual means every message waits for your approval."}
      </p>
      <div className="flex justify-end pt-2">
        <Button type="submit" disabled={invalid || busy} data-testid="button-submit-campaign">
          {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}{submitLabel}
        </Button>
      </div>
    </form>
  );
}

export function Seg({ value, options, onChange, disabled }: { value: string; options: [string, string][]; onChange: (v: string) => void; disabled?: boolean }) {
  return (
    <div className={cn("flex rounded-lg border border-input bg-secondary/50 p-0.5", disabled && "opacity-60")}>
      {options.map(([k, l]) => (
        <button key={k} type="button" disabled={disabled} onClick={() => onChange(k)} data-testid={`seg-${k}`}
          className={cn("flex-1 rounded-md px-3 py-1.5 text-sm transition-all", value === k ? "bg-card font-medium shadow-sm" : "text-muted-foreground hover:text-foreground")}>
          {l}
        </button>
      ))}
    </div>
  );
}
