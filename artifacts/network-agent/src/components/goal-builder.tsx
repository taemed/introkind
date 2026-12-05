import { useState } from "react";
import { ArrowLeft, Compass } from "lucide-react";
import type { CampaignInput, Profile } from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { CampaignForm } from "@/components/campaign-form";
import { PURPOSE_LABEL, tokens } from "@/lib/orbit";
import { cn } from "@/lib/utils";

const OUTCOME: Record<string, string> = {
  job: "20-minute call about the team and open roles",
  funding: "30-minute intro call about the round",
  customers: "Discovery call about their current workflow",
  collaborators: "Call to explore working together",
  other: "20-minute intro call",
};

export function objectivesOf(p: Profile) {
  return (p.objectives ?? "").split(/\n+/).map((s) => s.replace(/^[-*\d.)\s]+/, "").trim()).filter((s) => s.length >= 5);
}

export function draftFromObjective(p: Profile, objective: string): CampaignInput {
  const roles = tokens(p.targetRoles).join(", ") || "people";
  const where = [tokens(p.industries).join(", "), p.geography].filter(Boolean);
  const audience = `${roles}${where.length ? ` in ${where.join(", ")}` : ""}`.slice(0, 2000);
  const title = objective.length > 60 ? `${objective.slice(0, 57).trim()}...` : objective;
  return {
    title: title || PURPOSE_LABEL[p.purpose] || "New goal",
    goal: (objective || `${PURPOSE_LABEL[p.purpose] ?? "Meet the right people"}${p.stage ? ` (${p.stage})` : ""}`).slice(0, 3000),
    audience: audience.length >= 3 ? audience : "",
    outcome: (OUTCOME[p.purpose] ?? OUTCOME.other).replace(/\d+-minute/,`${p.delegation?.durationMinutes ?? 30}-minute`),
    channel: "email",
    mode: p.mode === "auto" ? "auto" : "manual",
    targetCount: Math.min(100, Math.max(1, (p.dailyLimit || 10) * 2)),
  };
}

/** Objective-first goal creation: pick or write an objective, then edit the prefilled draft. */
export function GoalBuilder({ profile, busy, onSubmit }: { profile: Profile; busy: boolean; onSubmit: (v: CampaignInput) => void }) {
  const objectives = objectivesOf(profile);
  const [picked, setPicked] = useState<string | null>(null);
  const [custom, setCustom] = useState("");

  if (picked !== null) {
    return (
      <div className="rise space-y-3">
        <button className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground" onClick={() => setPicked(null)} data-testid="button-goal-back"><ArrowLeft className="h-3 w-3" />Pick another objective</button>
        <p className="rounded-lg bg-secondary/50 p-3 text-xs text-muted-foreground">Prefilled from your objective, roles and industries. Edit anything before creating.</p>
        <CampaignForm key={picked} initial={draftFromObjective(profile, picked)} busy={busy} submitLabel="Create goal" onSubmit={onSubmit} />
      </div>
    );
  }
  return (
    <div className="rise space-y-4">
      <div className="text-sm font-medium">Which objective is this for?</div>
      {objectives.length > 0 ? (
        <div className="grid gap-2">
          {objectives.map((o, i) => (
            <button key={o} onClick={() => setPicked(o)} data-testid={`choice-objective-${i}`}
              className="flex items-start gap-3 rounded-xl border border-border bg-card px-4 py-3 text-left text-sm transition hover:border-comet active:scale-[0.99]">
              <Compass className="mt-0.5 h-4 w-4 shrink-0 text-comet" />{o}</button>
          ))}
        </div>
      ) : (
        <p className="text-xs text-muted-foreground">No objectives saved yet. Add them in Settings, or write one below.</p>
      )}
      <div className="space-y-2">
        <Textarea rows={2} maxLength={3000} value={custom} onChange={(e) => setCustom(e.target.value)} placeholder="Or describe a new objective in a sentence" data-testid="input-custom-objective" />
        <div className="flex justify-between gap-2">
          <Button variant="ghost" size="sm" onClick={() => setPicked("")} data-testid="button-goal-blank">Start from profile only</Button>
          <Button size="sm" disabled={custom.trim().length < 5} className={cn(custom.trim().length < 5 && "opacity-60")} onClick={() => setPicked(custom.trim())} data-testid="button-goal-custom">Use this objective</Button>
        </div>
      </div>
    </div>
  );
}
