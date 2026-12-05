import type { ReactNode } from "react";
import { useEffect, useRef, useState } from "react";
import { Loader2, OctagonPause, Radio } from "lucide-react";
import { useSaveProfile, usePauseWorkspace, type ProfileInput } from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { PageHeader, PageSkeleton, ErrorPanel, Panel } from "@/components/bits";
import { Seg } from "@/components/campaign-form";
import { DocumentUpload } from "@/components/document-upload";
import { mergeDocumentProfile, type AutofilledProfile } from "@/lib/document-profile";
import { useToast } from "@/hooks/use-toast";
import { errMsg, useRefresh, useWorkspace, useJourney, PURPOSE_LABEL, DEFAULT_DELEGATION } from "@/lib/orbit";
import { DelegationSettings } from "@/components/delegation-settings";
import { FREE_PLAN } from "@/lib/free-plan";

const TZS: string[] = (() => { try { return (Intl as unknown as { supportedValuesOf: (k: string) => string[] }).supportedValuesOf("timeZone"); } catch { return ["UTC"]; } })();

export default function Settings() {
  const { data, isLoading, error, refetch } = useWorkspace();
  const [p, setP] = useState<ProfileInput | null>(null);
  const profileRef = useRef<ProfileInput | null>(null);
  const autofillRef = useRef<AutofilledProfile>({});
  profileRef.current = p;
  const [liveOpen, setLiveOpen] = useState(false);
  const [ack, setAck] = useState(false);
  const [typed, setTyped] = useState("");
  const [pauseOpen, setPauseOpen] = useState(false);
  const init = useRef(false);
  const save = useSaveProfile();
  const pause = usePauseWorkspace();
  const refresh = useRefresh();
  const journey = useJourney();
  const { toast } = useToast();

  useEffect(() => {
    if (data && !init.current) { init.current = true; const { id: _id, ...rest } = data.profile; void _id; setP({ ...rest, objectives: rest.objectives ?? "", delegation: rest.delegation ?? DEFAULT_DELEGATION }); }
  }, [data]);

  if (isLoading) return <PageSkeleton />;
  if (error || !data || !p) return <ErrorPanel error={error} onRetry={() => refetch()} />;
  const set = <K extends keyof ProfileInput>(k: K, v: ProfileInput[K]) => setP((x) => (x ? { ...x, [k]: v } : x));
  const persist = (next: ProfileInput, msg: string) => save.mutate({ data: next }, { onSuccess: () => { refresh(); toast({ title: msg }); }, onError: (e) => toast({ title: "Couldn't save", description: errMsg(e), variant: "destructive" }) });

  return (
    <div>
      <PageHeader eyebrow="Settings" title="Your rules" description="How Introkind introduces you, how much it does alone, and when it's allowed to actually send."
        actions={<Button onClick={() => persist(p, "Settings saved")} disabled={save.isPending} data-testid="button-save-settings">{save.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Save changes</Button>} />

      <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <div className="space-y-6">
          <Panel title="Your plan · Free">
            <div className="space-y-3 text-sm" data-testid="panel-free-plan">
              <p>Free early access. No card required.</p>
              <p className="text-muted-foreground">{data.campaigns.length}/{FREE_PLAN.goals} saved goals · up to {FREE_PLAN.dailyLiveActions} live actions per day across all goals and channels.</p>
              <p className="text-xs text-muted-foreground">Live actions include messages, follow-ups and calendar invitations, including uncertain attempts. Free plan allowances reset at midnight UTC. Your own lower sending limit also applies in your workspace timezone. AI and tool usage have separate daily limits below.</p>
              <div className="rounded-xl border border-border bg-secondary/40 p-3">
                <p className="font-medium">Paid plans coming soon</p>
                <p className="mt-1 text-xs text-muted-foreground">Higher limits are on the way. There is no checkout, subscription or automatic charge during free early access.</p>
              </div>
            </div>
          </Panel>
          <Panel title="Profile">
            <div className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <F l="Name"><Input value={p.name} maxLength={120} onChange={(e) => set("name", e.target.value)} data-testid="input-name" /></F>
                <F l="Headline"><Input value={p.headline} maxLength={240} onChange={(e) => set("headline", e.target.value)} data-testid="input-headline" /></F>
              </div>
              <F l="Bio"><Textarea rows={6} value={p.bio} maxLength={15000} onChange={(e) => set("bio", e.target.value)} data-testid="input-bio" /><p className="text-xs text-muted-foreground">Introkind only claims what's written here.</p></F>
              <div className="grid gap-4 sm:grid-cols-2">
                <F l="Purpose"><Select value={p.purpose} onValueChange={(v) => set("purpose", v as ProfileInput["purpose"])}><SelectTrigger data-testid="select-purpose"><SelectValue /></SelectTrigger><SelectContent>{Object.entries(PURPOSE_LABEL).map(([k, l]) => <SelectItem key={k} value={k}>{l}</SelectItem>)}</SelectContent></Select></F>
                <F l="Stage"><Input value={p.stage} maxLength={500} onChange={(e) => set("stage", e.target.value)} data-testid="input-stage" /></F>
                <F l="Target roles"><Input value={p.targetRoles} maxLength={2000} onChange={(e) => set("targetRoles", e.target.value)} data-testid="input-target-roles" /></F>
                <F l="Industries"><Input value={p.industries} maxLength={1000} onChange={(e) => set("industries", e.target.value)} data-testid="input-industries" /></F>
                <F l="Geography"><Input value={p.geography} maxLength={500} onChange={(e) => set("geography", e.target.value)} data-testid="input-geography" /></F>
                <F l="Tone"><Seg value={p.tone} options={[["warm", "Warm"], ["concise", "Concise"], ["professional", "Formal"]]} onChange={(v) => set("tone", v as ProfileInput["tone"])} /></F>
              </div>
              <F l="Life objectives, one per line"><Textarea rows={4} value={p.objectives ?? ""} maxLength={4000} onChange={(e) => set("objectives", e.target.value)} placeholder={"Move into a climate product role by spring\nMeet three founders building grid software"} data-testid="input-objectives" /></F>
              <F l="Never contact"><Textarea rows={2} value={p.exclusions} maxLength={3000} onChange={(e) => set("exclusions", e.target.value)} data-testid="input-exclusions" /></F>
            </div>
          </Panel>
          <Panel title="Documents">
            <DocumentUpload documents={data.documents} onPrefill={(suggestion) => {
              const latest = profileRef.current;
              if (!latest) return;
              const result = mergeDocumentProfile(latest, suggestion, autofillRef.current);
              autofillRef.current = result.autofilled;
              profileRef.current = result.profile;
              setP(result.profile);
              toast({ title: result.updated.length ? "Your profile is ready to review" : "Your existing profile was kept", description: result.updated.length ? "Document details filled the available fields. Review and edit, then save changes." : "Your handwritten details were not overwritten." });
            }} />
          </Panel>
        </div>

        <div className="space-y-6">
          <Panel title="Autonomy">
            <div className="space-y-5">
              <F l="Workspace mode"><Seg value={p.mode} options={[["manual", "Manual"], ["auto", "Auto"]]} onChange={(v) => set("mode", v as ProfileInput["mode"])} />
                <p className="text-xs text-muted-foreground">{p.mode === "auto" ? "Queues messages only in goals with an approved strategy that you've activated." : "Every message waits for your approval."}</p></F>
              <F l={`Daily limit: ${p.dailyLimit} live actions`}><Input type="number" min={1} max={FREE_PLAN.dailyLiveActions} value={p.dailyLimit} onChange={(e) => set("dailyLimit", Math.min(FREE_PLAN.dailyLiveActions, Math.max(1, Number(e.target.value) || 1)))} data-testid="input-daily-limit" /></F>
              <F l="Follow-ups per person"><Seg value={String(p.maxFollowups)} options={[["0", "None"], ["1", "1"], ["2", "2"], ["3", "3"]]} onChange={(v) => set("maxFollowups", Number(v))} /></F>
              <F l="Timezone"><Select value={p.timezone || "UTC"} onValueChange={(v) => set("timezone", v)}><SelectTrigger data-testid="select-timezone"><SelectValue /></SelectTrigger><SelectContent className="max-h-72">{(TZS.includes(p.timezone) || !p.timezone ? TZS : [p.timezone, ...TZS]).map((t) => <SelectItem key={t} value={t}>{t}</SelectItem>)}</SelectContent></Select></F>
            </div>
          </Panel>

          <Panel title="Delegation">
            <DelegationSettings value={p.delegation ?? DEFAULT_DELEGATION} onChange={(d) => set("delegation", d)} timezone={p.timezone} blockers={journey.data?.blockers ?? []} />
            <p className="mt-4 text-xs text-muted-foreground">Save changes at the top to apply.</p>
          </Panel>

          <section className={`rounded-2xl border-2 p-6 transition-colors ${p.liveEnabled ? "border-sage/50 bg-sage/5" : "border-border bg-card"}`}>
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="flex items-center gap-2 font-display text-2xl"><Radio className="h-5 w-5 text-comet" />Live sending</h2>
                <p className="mt-1 text-sm text-muted-foreground">{p.liveEnabled ? "On. Gmail and permitted LinkedIn/Instagram companion work may run. Instagram still requires its separate exact first-send approval." : "Off. Approved messages wait in the queue and nothing reaches anyone."}</p>
              </div>
              <Switch checked={p.liveEnabled} data-testid="switch-live"
                onCheckedChange={(on) => { if (on) { setAck(false); setTyped(""); setLiveOpen(true); } else persist({ ...p, liveEnabled: false }, "Live sending off"); if (!on) set("liveEnabled", false); }} />
            </div>
          </section>

          <section className="rounded-2xl border border-destructive/30 bg-destructive/5 p-6">
            <h2 className="font-display text-2xl">Stop everything</h2>
            <p className="mt-1 text-sm text-muted-foreground">Pauses every active goal and turns off live sending. Queued messages stay queued.</p>
            <Button variant="outline" className="mt-4 border-destructive/40 text-destructive hover:bg-destructive/10" onClick={() => setPauseOpen(true)} data-testid="button-pause-all"><OctagonPause className="mr-2 h-4 w-4" />Pause all</Button>
          </section>
        </div>
      </div>

      <Dialog open={liveOpen} onOpenChange={setLiveOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle className="font-display text-3xl font-normal">Turn on live sending?</DialogTitle>
            <DialogDescription>Real people may receive messages from your Gmail, LinkedIn and separately permitted Instagram accounts. Instagram browser sending is experimental, not Meta-approved.</DialogDescription></DialogHeader>
          <ul className="space-y-1.5 text-sm text-muted-foreground">
            <li>Only messages you approved, or that Auto queued inside approved goals, are sent.</li>
            <li>At most {p.dailyLimit} per day, with {p.maxFollowups} follow-up{p.maxFollowups === 1 ? "" : "s"} per person.</li>
            <li>You can switch it off or pause everything at any time.</li>
          </ul>
          <p className="text-sm text-muted-foreground">First approve the exact test recipient and message in Approvals. Only that test can run until its delivery is confirmed. Afterward, Auto mode can continue within your approved goals and limits.</p>
          <label className="flex items-start gap-2 text-sm"><Checkbox checked={ack} onCheckedChange={(v) => setAck(v === true)} data-testid="checkbox-live-ack" /><span>I've approved my first test, reviewed my connections, and want Introkind to send on my behalf.</span></label>
          <div className="space-y-1.5"><Label>Type <span className="font-mono">SEND</span> to confirm</Label><Input value={typed} onChange={(e) => setTyped(e.target.value)} data-testid="input-live-confirm" /></div>
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setLiveOpen(false)}>Not yet</Button>
            <Button disabled={!ack || typed.trim() !== "SEND" || save.isPending} data-testid="button-confirm-live"
              onClick={() => { const next = { ...p, liveEnabled: true }; setP(next); persist(next, "Live sending on"); setLiveOpen(false); }}>Turn on</Button>
          </div>
        </DialogContent>
      </Dialog>

      <AlertDialog open={pauseOpen} onOpenChange={setPauseOpen}>
        <AlertDialogContent>
          <AlertDialogHeader><AlertDialogTitle>Pause everything?</AlertDialogTitle><AlertDialogDescription>Active goals pause and live sending turns off. You can resume each goal later.</AlertDialogDescription></AlertDialogHeader>
          <AlertDialogFooter><AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction className="bg-destructive text-destructive-foreground hover:bg-destructive/90" data-testid="button-confirm-pause-all"
              onClick={() => pause.mutate(undefined, { onSuccess: (r) => { set("liveEnabled", false); refresh(); toast({ title: "Paused", description: r.message }); }, onError: (e) => toast({ title: "Couldn't pause", description: errMsg(e), variant: "destructive" }) })}>Pause all</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function F({ l, children }: { l: string; children: ReactNode }) {
  return <div className="space-y-1.5"><Label>{l}</Label>{children}</div>;
}
