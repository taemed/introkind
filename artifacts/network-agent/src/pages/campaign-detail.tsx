import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useParams } from "wouter";
import { ArrowLeft, Sparkles, Loader2, Check, Pencil, Trash2, Play, Pause, Flag, Search, UserX, UserCheck, ExternalLink, PenLine, Users, ShieldCheck, ShieldAlert } from "lucide-react";
import { getGetNetworkQueryKey, useGetNetwork, usePlanCampaign, useUpdateCampaign, useDeleteCampaign, useResearchContacts, useUpdateContact, type CampaignUpdate, type Contact } from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { PageSkeleton, ErrorPanel, StatusPill, Panel, EmptyState, Avatar } from "@/components/bits";
import { CampaignForm, Seg } from "@/components/campaign-form";
import { DraftDialog } from "@/components/draft-dialog";
import { VerifyDialog, useVerifiedIds, validPublicSource } from "@/components/verify-dialog";
import { NetworkRelationship } from "@/components/network-relationship";
import { useToast } from "@/hooks/use-toast";
import { errMsg, useRefresh, useWorkspace } from "@/lib/orbit";

function useElapsed(on: boolean) {
  const [s, setS] = useState(0);
  useEffect(() => { if (!on) { setS(0); return; } const t = setInterval(() => setS((x) => x + 1), 1000); return () => clearInterval(t); }, [on]);
  return s;
}

export default function CampaignDetail() {
  const { id } = useParams<{ id: string }>();
  const [, setLocation] = useLocation();
  const { data, isLoading, error, refetch } = useWorkspace();
  const network = useGetNetwork({ query: { queryKey: getGetNetworkQueryKey(), enabled: !!data && !data.isDemo, refetchInterval: (current) => current.state.data?.read?.status === "pending" ? 2500 : false } });
  const plan = usePlanCampaign();
  const update = useUpdateCampaign();
  const del = useDeleteCampaign();
  const research = useResearchContacts();
  const updateContact = useUpdateContact();
  const refresh = useRefresh();
  const { toast } = useToast();
  const [editOpen, setEditOpen] = useState(false);
  const [delOpen, setDelOpen] = useState(false);
  const [strategy, setStrategy] = useState("");
  const [draftFor, setDraftFor] = useState<Contact | null>(null);
  const [verifyFor, setVerifyFor] = useState<Contact | null>(null);
  const verifiedIds = useVerifiedIds();
  const initFor = useRef<string | null>(null);
  const planSecs = useElapsed(plan.isPending);
  const researchSecs = useElapsed(research.isPending);

  const campaign = data?.campaigns.find((c) => c.id === id);
  useEffect(() => {
    if (campaign && initFor.current !== campaign.id + campaign.strategy) { initFor.current = campaign.id + campaign.strategy; setStrategy(campaign.strategy); }
  }, [campaign]);

  if (isLoading) return <PageSkeleton />;
  if (error || !data) return <ErrorPanel error={error} onRetry={() => refetch()} />;
  if (!campaign) return <EmptyState icon={Flag} title="Goal not found" body="It may have been deleted." action={<Button asChild><Link href="/campaigns">Back to goals</Link></Button>} />;

  const contacts = data.contacts.filter((c) => c.campaignId === campaign.id);
  const sample = contacts.filter((c) => !c.excluded).slice(0, 5);
  const dirty = strategy !== campaign.strategy;
  const fail = (title: string) => (e: unknown) => toast({ title, description: errMsg(e), variant: "destructive" });
  const patch = (d: CampaignUpdate, msg?: string) => update.mutate({ id: campaign.id, data: d }, { onSuccess: () => { refresh(); if (msg) toast({ title: msg }); }, onError: fail("Update failed") });

  return (
    <div>
      <Link href="/campaigns" className="mb-6 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="h-4 w-4" />Goals</Link>
      <div className="rise mb-8 flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
        <div className="max-w-2xl">
          <div className="mb-3 flex items-center gap-2"><StatusPill status={campaign.status} /><span className="font-mono text-[11px] uppercase tracking-widest text-muted-foreground">{campaign.channel} · {campaign.targetCount} people</span></div>
          <h1 className="font-display text-5xl leading-none" data-testid="text-campaign-title">{campaign.title}</h1>
          <p className="mt-3 text-muted-foreground">{campaign.goal}</p>
          <div className="mt-3 text-sm"><span className="text-muted-foreground">Audience:</span> {campaign.audience} <span className="ml-3 text-muted-foreground">Outcome:</span> {campaign.outcome}</div>
        </div>
        <div className="flex flex-wrap gap-2">
          {campaign.status !== "active" && campaign.status !== "completed" && (
            <Button onClick={() => patch({ status: "active" }, "Goal activated")} disabled={!campaign.strategyApproved || update.isPending} title={!campaign.strategyApproved ? "Approve the strategy first" : ""} data-testid="button-activate"><Play className="mr-2 h-4 w-4" />Activate</Button>
          )}
          {campaign.status === "active" && <Button variant="outline" onClick={() => patch({ status: "paused" }, "Goal paused")} disabled={update.isPending} data-testid="button-pause"><Pause className="mr-2 h-4 w-4" />Pause</Button>}
          {campaign.status !== "completed" && <Button variant="outline" onClick={() => patch({ status: "completed" }, "Marked complete")} disabled={update.isPending} data-testid="button-complete"><Flag className="mr-2 h-4 w-4" />Complete</Button>}
          <Button variant="ghost" size="icon" onClick={() => setEditOpen(true)} data-testid="button-edit-campaign"><Pencil className="h-4 w-4" /></Button>
          <Button variant="ghost" size="icon" onClick={() => setDelOpen(true)} data-testid="button-delete-campaign"><Trash2 className="h-4 w-4" /></Button>
        </div>
      </div>
      {!campaign.strategyApproved && campaign.status !== "completed" && <p className="-mt-4 mb-6 text-sm text-muted-foreground">Activation unlocks once you approve a strategy.</p>}

      <div className="grid gap-6 lg:grid-cols-[1.3fr_1fr]">
        <Panel title="Strategy" action={campaign.strategyApproved ? <StatusPill status="active" className="normal-case" /> : null}>
          {plan.isPending ? (
            <PlanningState label="Introkind is researching and planning" secs={planSecs} />
          ) : !campaign.strategy && !strategy ? (
            <div className="py-6 text-center">
              <p className="mb-4 text-sm text-muted-foreground">Introkind reads your profile and this goal, then proposes who to approach, in what order, and what to say. Takes 30 to 60 seconds.</p>
              <Button onClick={() => plan.mutate({ id: campaign.id }, { onSuccess: () => refresh(), onError: fail("Planning failed") })} data-testid="button-plan"><Sparkles className="mr-2 h-4 w-4" />Draft a strategy</Button>
            </div>
          ) : (
            <div className="space-y-3">
              <Textarea rows={12} value={strategy} maxLength={15000} onChange={(e) => setStrategy(e.target.value)} className="font-mono text-[13px] leading-relaxed" data-testid="input-strategy" />
              {dirty && campaign.strategyApproved && <p className="text-xs text-comet">Saving edits will require approving the strategy again.</p>}
              <div className="flex flex-wrap justify-between gap-2">
                <Button variant="ghost" size="sm" onClick={() => plan.mutate({ id: campaign.id }, { onSuccess: () => refresh(), onError: fail("Planning failed") })} data-testid="button-replan"><Sparkles className="mr-1.5 h-3.5 w-3.5" />Regenerate</Button>
                <div className="flex gap-2">
                  {dirty && <Button size="sm" variant="outline" onClick={() => patch({ strategy, strategyApproved: false }, "Strategy saved")} disabled={update.isPending} data-testid="button-save-strategy">Save edits</Button>}
                  {!campaign.strategyApproved && <Button size="sm" onClick={() => patch(dirty ? { strategy, strategyApproved: true } : { strategyApproved: true }, "Strategy and sample approved")} disabled={update.isPending || !strategy.trim() || sample.length === 0} title={sample.length === 0 ? "Discover or add a sample contact first, then review the strategy and targeting together." : "Approve this strategy and the sample people shown alongside it"} data-testid="button-approve-strategy"><Check className="mr-1.5 h-3.5 w-3.5" />Approve strategy & sample</Button>}
                </div>
              </div>
            </div>
          )}
          <div className="mt-6 border-t border-border pt-4">
            <div className="mb-2 text-sm font-medium">Mode for this goal</div>
            <Seg value={campaign.mode} options={[["manual", "Manual: I approve each message"], ["auto", "Auto: queue within limits"]]} onChange={(m) => patch({ mode: m as "auto" | "manual" })} />
          </div>
        </Panel>

        <Panel title="Sample review" action={<span className="text-xs text-muted-foreground">{contacts.filter((c) => !c.excluded).length} included</span>}>
          {research.isPending ? (
            <PlanningState label="Finding people who fit" secs={researchSecs} />
          ) : contacts.length === 0 ? (
            <div className="py-6 text-center">
              <Users className="mx-auto mb-3 h-6 w-6 text-muted-foreground" />
              <p className="mb-4 text-sm text-muted-foreground">No one yet. Introkind can look for real people matching your audience, each with a reason and a source you can check.</p>
              <Button onClick={() => research.mutate({ id: campaign.id }, { onSuccess: (r) => { refresh(); toast({ title: r.length ? `Found ${r.length} people` : "No matches found", description: r.length ? "Review the sample before activating." : "Try broadening the audience." }); }, onError: fail("Research failed") })} data-testid="button-research"><Search className="mr-2 h-4 w-4" />Discover people</Button>
              <p className="mt-3 text-xs text-muted-foreground">Or <Link href="/people" className="underline">add someone yourself</Link>.</p>
            </div>
          ) : (
            <div>
              <p className="mb-3 text-xs text-muted-foreground">Check the first few. If they're off, exclude them or adjust the audience.</p>
               <div className="space-y-2">{sample.map((c) => <ContactRow key={c.id} c={c} demo={data.isDemo} paired={network.data?.paired} accountVerified={network.data?.accountVerified} pendingRead={network.data?.read?.status === "pending"} onExclude={() => updateContact.mutate({ id: c.id, data: { excluded: true } }, { onSuccess: () => refresh(), onError: fail("Couldn't exclude") })} onDraft={() => setDraftFor(c)} onVerify={() => setVerifyFor(c)} verified={verifiedIds.has(c.id)} />)}</div>
              <div className="mt-4 flex flex-wrap justify-between gap-2">
                <Button variant="ghost" size="sm" onClick={() => research.mutate({ id: campaign.id }, { onSuccess: () => refresh(), onError: fail("Research failed") })} data-testid="button-research-more"><Search className="mr-1.5 h-3.5 w-3.5" />Find more</Button>
                <Button variant="outline" size="sm" asChild><Link href={`/people?campaign=${campaign.id}`}>All {contacts.length} people</Link></Button>
              </div>
              {contacts.some((c) => c.excluded) && (
                <div className="mt-4 border-t border-border pt-3">
                  <div className="mb-2 text-xs text-muted-foreground">Excluded</div>
                  {contacts.filter((c) => c.excluded).map((c) => (
                    <div key={c.id} className="flex items-center justify-between py-1 text-sm text-muted-foreground"><span className="line-through">{c.name}</span>
                      <button className="flex items-center gap-1 text-xs hover:text-foreground" onClick={() => updateContact.mutate({ id: c.id, data: { excluded: false } }, { onSuccess: () => refresh() })}><UserCheck className="h-3.5 w-3.5" />Include</button></div>
                  ))}
                </div>
              )}
            </div>
          )}
        </Panel>
      </div>

      <Dialog open={editOpen} onOpenChange={setEditOpen}>
        <DialogContent className="max-h-[90dvh] max-w-xl overflow-y-auto">
          <DialogHeader><DialogTitle className="font-display text-3xl font-normal">Edit goal</DialogTitle></DialogHeader>
          <p className="text-xs text-muted-foreground">Changing the audience means the strategy needs approval again.</p>
          <CampaignForm lockChannel initial={{ title: campaign.title, goal: campaign.goal, audience: campaign.audience, outcome: campaign.outcome, channel: campaign.channel, mode: campaign.mode, targetCount: campaign.targetCount }} busy={update.isPending} submitLabel="Save changes"
            onSubmit={(v) => update.mutate({ id: campaign.id, data: { title: v.title, goal: v.goal, audience: v.audience, outcome: v.outcome, mode: v.mode, ...(v.audience !== campaign.audience || v.goal !== campaign.goal ? { strategyApproved: false } : {}) } }, { onSuccess: () => { refresh(); setEditOpen(false); }, onError: fail("Couldn't save") })} />
        </DialogContent>
      </Dialog>

      <AlertDialog open={delOpen} onOpenChange={setDelOpen}>
        <AlertDialogContent>
          <AlertDialogHeader><AlertDialogTitle>Delete "{campaign.title}"?</AlertDialogTitle><AlertDialogDescription>This removes the goal and its unsent drafts. Messages already sent can't be unsent.</AlertDialogDescription></AlertDialogHeader>
          <AlertDialogFooter><AlertDialogCancel>Keep it</AlertDialogCancel>
            <AlertDialogAction className="bg-destructive text-destructive-foreground hover:bg-destructive/90" data-testid="button-confirm-delete" onClick={() => del.mutate({ id: campaign.id }, { onSuccess: () => { refresh(); setLocation("/campaigns"); }, onError: fail("Couldn't delete") })}>Delete goal</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {verifyFor && <VerifyDialog contact={verifyFor} channel={campaign.channel} onClose={() => setVerifyFor(null)} />}
      {draftFor && <DraftDialog open contactId={draftFor.id} contactName={draftFor.name} channel={campaign.channel} onOpenChange={(o) => !o && setDraftFor(null)} />}
    </div>
  );
}

function PlanningState({ label, secs }: { label: string; secs: number }) {
  const lines = ["Reading your profile", "Weighing the audience", "Checking sources", "Writing it up"];
  return (
    <div className="flex flex-col items-center py-10 text-center" data-testid="status-ai-busy">
      <div className="relative mb-5 h-16 w-16">
        <div className="absolute inset-0 rounded-full border border-border" />
        <div className="orbit-spin absolute inset-0" style={{ animationDuration: "2.4s" }}><span className="absolute left-1/2 top-0 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-comet" /></div>
        <Loader2 className="absolute inset-0 m-auto h-5 w-5 animate-spin text-muted-foreground" />
      </div>
      <div className="font-medium">{label}</div>
      <div className="mt-1 text-sm text-muted-foreground">{lines[Math.min(lines.length - 1, Math.floor(secs / 12))]}... {secs}s</div>
      <div className="mt-1 text-xs text-muted-foreground">Usually 30 to 60 seconds. You can leave this page.</div>
    </div>
  );
}

function ContactRow({ c, onExclude, onDraft, onVerify, verified, demo, paired, accountVerified, pendingRead }: { c: Contact; onExclude: () => void; onDraft: () => void; onVerify: () => void; verified: boolean; demo: boolean; paired?: boolean; accountVerified?: boolean; pendingRead?: boolean }) {
  return (
    <div className="group rounded-xl border border-border p-3 transition hover:border-foreground/20" data-testid={`row-sample-${c.id}`}>
      <div className="flex items-center gap-3">
        <Avatar name={c.name} />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 text-sm font-medium">{c.name}{c.score > 0 && <span className="font-mono text-[10px] text-comet">{Math.round(c.score)}</span>}</div>
          <div className="truncate text-xs text-muted-foreground">{[c.role, c.company].filter(Boolean).join(" · ")}</div>
        </div>
        <Button size="icon" variant="ghost" className="h-8 w-8" onClick={onDraft} title="Draft outreach"><PenLine className="h-3.5 w-3.5" /></Button>
        <Button size="icon" variant="ghost" className="h-8 w-8" onClick={onExclude} title="Exclude" data-testid={`button-exclude-${c.id}`}><UserX className="h-3.5 w-3.5" /></Button>
      </div>
      {c.rationale && <p className="mt-2 text-xs leading-relaxed text-muted-foreground">{c.rationale}</p>}
      <NetworkRelationship relationship={c.relationship} contactId={c.id} name={c.name} linkedinUrl={c.linkedinUrl} demo={demo} compact paired={paired} accountVerified={accountVerified} pendingRead={pendingRead} />
      <div className="mt-2 flex flex-wrap items-center gap-2">
        {verified ? <span className="inline-flex items-center gap-1 text-[11px] text-sage"><ShieldCheck className="h-3.5 w-3.5" />Evidence verified</span>
          : <span className="inline-flex items-center gap-1 text-[11px] text-[hsl(36_70%_32%)]" data-testid={`status-unverified-${c.id}`}><ShieldAlert className="h-3.5 w-3.5" />Unverified evidence{!validPublicSource(c.sourceUrl) && " · no public source"}</span>}
        {!verified && <Button size="sm" variant="outline" className="h-6 px-2 text-[11px]" onClick={onVerify} data-testid={`button-verify-${c.id}`}>Verify</Button>}
      </div>
      {c.sourceUrl && <a href={c.sourceUrl} target="_blank" rel="noreferrer" className="mt-1 inline-flex items-center gap-1 text-[11px] text-comet hover:underline">Source<ExternalLink className="h-3 w-3" /></a>}
    </div>
  );
}
