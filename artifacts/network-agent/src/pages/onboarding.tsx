import type { ReactNode } from "react";
import { useEffect, useRef, useState } from "react";
import { useLocation } from "wouter";
import { ArrowLeft, ArrowRight, Check, Loader2 } from "lucide-react";
import { useSaveProfile, getGetWorkspaceQueryKey, type ProfileInput, type ProfileSuggestion, type Workspace } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { PageSkeleton, ErrorPanel } from "@/components/bits";
import { BrandLogo } from "@/components/brand-logo";
import { DocumentUpload } from "@/components/document-upload";
import { Seg } from "@/components/campaign-form";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import { errMsg, useRefresh, useWorkspace, PURPOSE_LABEL, DEFAULT_DELEGATION } from "@/lib/orbit";
import { DelegationSettings } from "@/components/delegation-settings";
import { mergeDocumentProfile, type AutofilledProfile } from "@/lib/document-profile";
import { LinkedInProfileImport } from "@/components/linkedin-profile-import";
import { OnboardingTargeting } from "@/components/onboarding-targeting";
import { CITIES, INDUSTRIES } from "@/lib/onboarding-targeting";

type Purpose = ProfileInput["purpose"];
const BRANCH: Record<Purpose, { stageQ: string; stages: string[]; rolesQ: string; roles: string[] }> = {
  job: { stageQ: "Where are you in your career?", stages: ["Student", "New grad", "Early career", "Career switcher", "Experienced"], rolesQ: "Who do you want to talk to?", roles: ["Hiring managers", "Recruiters", "Alumni", "Engineers on the team", "Founders", "Talent acquisition leads", "Team leads", "Department heads", "Career mentors", "Internship coordinators", "People operations leaders", "Industry professionals", "Product managers", "Design leaders"] },
  funding: { stageQ: "What round are you raising?", stages: ["Pre-seed", "Seed", "Series A", "Series B+", "Bridge"], rolesQ: "Which investors?", roles: ["Angels", "Operator angels", "Seed funds", "Partners at multi-stage funds", "Syndicate leads", "Pre-seed funds", "Growth investors", "Family offices", "Corporate venture capital", "Impact investors", "Accelerators", "Micro VCs", "University venture funds", "Sector-focused investors"] },
  customers: { stageQ: "Where is the product?", stages: ["Pre-launch", "First customers", "Finding repeatability", "Scaling"], rolesQ: "Who buys or champions it?", roles: ["Founders", "Heads of operations", "Engineering leads", "Procurement", "Marketing leads", "CEOs", "CTOs", "CFOs", "Sales leaders", "Product leaders", "HR leaders", "IT directors", "Security leaders", "Customer success leaders", "Small business owners", "Enterprise buyers", "Agency owners", "Partnership leaders"] },
  collaborators: { stageQ: "What stage is your project?", stages: ["Exploring", "Building", "Launched", "Established"], rolesQ: "Who would you collaborate with?", roles: ["Researchers", "Designers", "Engineers", "Writers", "Community builders", "Potential co-founders", "Product managers", "Data scientists", "Creators", "Academic collaborators", "Open-source maintainers", "Growth specialists", "Operators", "Nonprofit leaders"] },
  other: { stageQ: "Where are you starting from?", stages: ["Just starting", "In progress", "Established"], rolesQ: "Who do you want to meet?", roles: ["Mentors", "Peers", "Experts", "Decision-makers", "Founders", "Investors", "Advisors", "Community leaders", "Researchers", "Creators", "Potential partners", "Industry leaders", "Event organizers", "Journalists"] },
};
const STEPS = ["Purpose", "Situation", "Focus", "Background", "You", "Autonomy", "Review"];

export default function Onboarding() {
  const { data, isLoading, error, refetch } = useWorkspace();
  const [, setLocation] = useLocation();
  const [step, setStep] = useState(0);
  const [p, setP] = useState<ProfileInput | null>(null);
  const [documentBusy, setDocumentBusy] = useState(false);
  const [profilePrefilled, setProfilePrefilled] = useState(false);
  const [profileSource, setProfileSource] = useState("your document");
  const [linkedinAppliedId, setLinkedinAppliedId] = useState("");
  const profileRef = useRef<ProfileInput | null>(null);
  const autofillRef = useRef<AutofilledProfile>({});
  profileRef.current = p;
  const init = useRef(false);
  const save = useSaveProfile();
  const queryClient = useQueryClient();
  const refresh = useRefresh();
  const { toast } = useToast();
  const prefillProfile = async (suggestion: ProfileSuggestion, source = "your document") => {
    const latest = profileRef.current;
    if (!latest) return;
    const result = mergeDocumentProfile(latest, suggestion, autofillRef.current);
    autofillRef.current = result.autofilled;
    profileRef.current = result.profile;
    setP(result.profile);
    setProfilePrefilled(true);
    setProfileSource(source);
    try {
      await save.mutateAsync({ data: result.profile });
      refresh();
    } catch (e) {
      toast({ title: "Your profile is filled, but couldn't be saved yet", description: `Your edits are still here. ${errMsg(e)} Finish onboarding to retry.`, variant: "destructive" });
    }
    setStep(4);
    toast({ title: "Your profile is ready to review", description: "We filled the details we could find and kept your existing edits. Everything is editable." });
  };

  useEffect(() => {
    if (data && !init.current) {
      init.current = true;
      const { id: _id, ...rest } = data.profile;
      void _id;
      setP({ ...rest, timezone: rest.timezone || Intl.DateTimeFormat().resolvedOptions().timeZone, dailyLimit: rest.dailyLimit || 3, objectives: rest.objectives ?? "", delegation: rest.delegation ?? DEFAULT_DELEGATION });
    }
  }, [data]);

  if (isLoading) return <div className="mx-auto max-w-2xl p-10"><PageSkeleton /></div>;
  if (error || !data || !p) return <div className="mx-auto max-w-2xl p-10"><ErrorPanel error={error} onRetry={() => refetch()} /></div>;

  const set = <K extends keyof ProfileInput>(k: K, v: ProfileInput[K]) => setP((x) => (x ? { ...x, [k]: v } : x));
  const b = BRANCH[p.purpose] ?? BRANCH.other;
  const canNext = [true, !!p.stage.trim(), !!p.targetRoles.trim(), true, !!p.name.trim(), true, true][step];

  const finish = (goCreate: boolean) =>
    save.mutate({ data: { ...p, onboardingComplete: true } }, {
      onSuccess: async (profile) => {
        // Cancel older poll results and update the route guard's cached profile
        // before navigating, rather than waiting for a background refetch.
        await queryClient.cancelQueries({ queryKey: getGetWorkspaceQueryKey() });
        queryClient.setQueryData<Workspace>(getGetWorkspaceQueryKey(), current => current ? { ...current, profile } : current);
        setLocation(goCreate ? "/campaigns?new=1" : "/dashboard");
        refresh();
      },
      onError: (e) => toast({ title: "Couldn't save your profile", description: errMsg(e), variant: "destructive" }),
    });

  return (
    <div className="min-h-[100dvh] bg-background">
      <div className="mx-auto max-w-2xl px-5 py-8">
        <div className="mb-10 flex items-center justify-between">
          <div className="-ml-3"><BrandLogo /></div>
          <div className="font-mono text-xs text-muted-foreground">{step + 1} / {STEPS.length} · {STEPS[step]}</div>
        </div>
        <div className="mb-10 flex gap-1">{STEPS.map((s, i) => <div key={s} className={cn("h-1 flex-1 rounded-full transition-colors duration-500", i <= step ? "bg-comet" : "bg-secondary")} />)}</div>

        <div key={step} className="rise min-h-[380px]">
          {step === 0 && (
            <Q title="What should Introkind help you make happen?">
              <div className="grid gap-2">
                {(Object.keys(PURPOSE_LABEL) as Purpose[]).map((k) => (
                  <Choice key={k} active={p.purpose === k} onClick={() => { set("purpose", k); setStep(1); }} testid={`choice-purpose-${k}`}>{PURPOSE_LABEL[k]}</Choice>
                ))}
              </div>
            </Q>
          )}
          {step === 1 && (
            <Q title={b.stageQ}>
              <div className="grid gap-2 sm:grid-cols-2">{b.stages.map((s) => <Choice key={s} active={p.stage === s} onClick={() => set("stage", s)} testid={`choice-stage-${s}`}>{s}</Choice>)}</div>
              <Input className="mt-4" placeholder="Or describe it in your words" value={b.stages.includes(p.stage) ? "" : p.stage} onChange={(e) => set("stage", e.target.value)} data-testid="input-stage" />
            </Q>
          )}
          {step === 2 && (
            <Q title={b.rolesQ}>
              <OnboardingTargeting id="icps" title="People / ideal customer profiles (ICPs)" options={b.roles} broadOption="Anyone relevant" value={p.targetRoles} onChange={v => set("targetRoles", v)} maxLength={2000} placeholder="Example: CTOs at early-stage climate startups" />
              <Label className="mt-8 block">What do you want to make happen? One objective per line</Label>
              <Textarea className="mt-2" rows={3} maxLength={4000} value={p.objectives ?? ""} onChange={(e) => set("objectives", e.target.value)} placeholder={"Land a product role at a climate startup by June\nGet feedback from five grid operators"} data-testid="input-objectives" />
              <p className="mt-1 text-xs text-muted-foreground">Introkind turns each objective into a goal you can edit.</p>
              <div className="mt-8"><OnboardingTargeting id="industries" title="Industries" options={INDUSTRIES} broadOption="Any industry" value={p.industries} onChange={v => set("industries", v)} maxLength={1000} placeholder="Example: Space technology, marine conservation" /></div>
              <div className="mt-8"><OnboardingTargeting id="cities" title="Cities and regions" options={CITIES} broadOption="Worldwide" value={p.geography} onChange={v => set("geography", v)} maxLength={500} placeholder="Example: Edinburgh, Middle East, Latin America" /></div>
            </Q>
          )}
          {step === 3 && (
            <Q title="Start with your LinkedIn profile" sub="Connect your own profile to fill in your background, upload a document, or continue and enter your details yourself. Everything stays editable.">
              <LinkedInProfileImport key={data.profile.id} ownerId={data.profile.id} appliedRequestId={linkedinAppliedId} onPrefill={async (suggestion, requestId) => {
                setLinkedinAppliedId(requestId);
                await prefillProfile(suggestion, "your LinkedIn profile");
              }} />
              <h2 className="mb-3 mt-8 font-display text-2xl">Or upload a resume or deck</h2>
              <DocumentUpload documents={data.documents} onPrefill={suggestion => prefillProfile(suggestion)} onBusyChange={setDocumentBusy} />
            </Q>
          )}
          {step === 4 && (
            <Q title={profilePrefilled ? "Review your profile" : "How should Introkind introduce you?"} sub={profilePrefilled ? `These details were prepared from ${profileSource}. Edit anything, and fill any details we couldn't identify.` : "Only what's true. Connect LinkedIn or upload a document in the previous step to fill these fields automatically."}>
              <div className="space-y-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <F label="Name"><Input value={p.name} maxLength={120} onChange={(e) => set("name", e.target.value)} data-testid="input-name" /></F>
                  <F label="Headline"><Input value={p.headline} maxLength={240} onChange={(e) => set("headline", e.target.value)} placeholder="CS junior at Michigan, building in climate" data-testid="input-headline" /></F>
                </div>
                <F label="Bio"><Textarea rows={6} value={p.bio} maxLength={15000} onChange={(e) => set("bio", e.target.value)} placeholder="A few honest sentences about what you've done and what you're looking for." data-testid="input-bio" /></F>
                <F label="Tone"><Seg value={p.tone} options={[["warm", "Warm"], ["concise", "Concise"], ["professional", "Professional"]]} onChange={(v) => set("tone", v as ProfileInput["tone"])} /></F>
                <F label="Never contact"><Textarea rows={2} value={p.exclusions} maxLength={3000} onChange={(e) => set("exclusions", e.target.value)} placeholder="Current employer, specific people or companies" data-testid="input-exclusions" /></F>
              </div>
            </Q>
          )}
          {step === 5 && (
            <Q title="How much should Introkind do on its own?">
              <div className="grid gap-3">
                <Choice active={p.mode === "manual"} onClick={() => set("mode", "manual")} testid="choice-mode-manual">
                  <div className="font-medium">Manual</div><div className="text-sm text-muted-foreground">Every message waits for your approval. Recommended to start.</div>
                </Choice>
                <Choice active={p.mode === "auto"} onClick={() => set("mode", "auto")} testid="choice-mode-auto">
                  <div className="font-medium">Auto</div><div className="text-sm text-muted-foreground">Queues messages on its own, only inside goals whose strategy you approved and activated, within your daily limit.</div>
                </Choice>
              </div>
              <p className="mt-4 text-xs text-muted-foreground">Either way, live sending stays off until you turn it on in Settings.</p>
              <div className="mt-8 rounded-2xl border border-border bg-card p-5">
                <div className="mb-4 font-display text-2xl">Operating boundaries</div>
                <DelegationSettings value={p.delegation ?? DEFAULT_DELEGATION} onChange={(d) => set("delegation", d)} timezone={p.timezone} blockers={["Google (Gmail and Calendar) isn't connected until you connect it in Connections.", "LinkedIn only works while the companion is running in your browser and you're online."]} />
              </div>
            </Q>
          )}
          {step === 6 && (
            <Q title="Look right?" sub="You can change any of this later in Settings.">
              <dl className="divide-y divide-border rounded-xl border border-border bg-card">
                {([["Purpose", PURPOSE_LABEL[p.purpose], 0], ["Situation", p.stage, 1], ["Talking to", p.targetRoles, 2], ["Industries", p.industries || "Any", 2], ["Geography", p.geography || "Anywhere", 2], ["Name", p.name, 4], ["Headline", p.headline || "None", 4], ["Bio", p.bio ? `${p.bio.slice(0, 140)}${p.bio.length > 140 ? "..." : ""}` : "None", 4], ["Tone", p.tone, 4], ["Mode", p.mode, 5], ["Objectives", p.objectives?.trim() ? p.objectives.split("\n").filter(Boolean).length + " saved" : "None", 2], ["Boundaries", p.delegation?.approved ? "Approved" : "Not approved yet", 5]] as const).map(([k, v, s]) => (
                  <div key={k} className="flex gap-4 px-4 py-3 text-sm">
                    <dt className="w-24 shrink-0 text-muted-foreground">{k}</dt><dd className="flex-1 capitalize-first">{v}</dd>
                    <button className="text-xs text-comet hover:underline" onClick={() => setStep(s)}>Edit</button>
                  </div>
                ))}
              </dl>
            </Q>
          )}
        </div>

        <div className="mt-10 flex items-center justify-between">
          <Button variant="ghost" onClick={() => setStep((s) => Math.max(0, s - 1))} disabled={step === 0 || documentBusy} data-testid="button-back"><ArrowLeft className="mr-2 h-4 w-4" />Back</Button>
          {step < 6 ? (
            <Button onClick={() => setStep((s) => s + 1)} disabled={!canNext || documentBusy} data-testid="button-next">{documentBusy ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" />Preparing your profile</> : step === 3 ? "Continue" : "Next"}<ArrowRight className="ml-2 h-4 w-4" /></Button>
          ) : (
            <div className="flex gap-2">
              <Button variant="outline" onClick={() => finish(false)} disabled={save.isPending} data-testid="button-finish-dashboard">Go to overview</Button>
              <Button onClick={() => finish(true)} disabled={save.isPending} data-testid="button-finish-goal">{save.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Check className="mr-2 h-4 w-4" />}Save and set a goal</Button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function Q({ title, sub, children }: { title: string; sub?: string; children: ReactNode }) {
  return <div><h1 className="font-display text-4xl leading-tight md:text-5xl">{title}</h1>{sub && <p className="mt-2 text-muted-foreground">{sub}</p>}<div className="mt-8">{children}</div></div>;
}
function F({ label, children }: { label: string; children: ReactNode }) {
  return <div className="space-y-1.5"><Label>{label}</Label>{children}</div>;
}
function Choice({ active, onClick, children, testid }: { active: boolean; onClick: () => void; children: ReactNode; testid: string }) {
  return (
    <button type="button" onClick={onClick} data-testid={testid}
      className={cn("flex w-full items-center gap-3 rounded-xl border px-4 py-3.5 text-left transition-all active:scale-[0.99]", active ? "border-comet bg-comet/5 shadow-[0_0_0_3px_hsl(var(--comet)/0.12)]" : "border-border bg-card hover:border-foreground/30")}>
      <span className={cn("flex h-4 w-4 shrink-0 items-center justify-center rounded-full border transition", active ? "border-comet bg-comet" : "border-input")}>{active && <span className="h-1.5 w-1.5 rounded-full bg-white" />}</span>
      <div className="flex-1">{children}</div>
    </button>
  );
}
