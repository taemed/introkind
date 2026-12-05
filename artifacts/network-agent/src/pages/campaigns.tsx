import { useState } from "react";
import { Link, useLocation, useSearch } from "wouter";
import { Plus, Target, Linkedin, Instagram, Mail } from "lucide-react";
import { useCreateCampaign } from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { PageHeader, PageSkeleton, ErrorPanel, StatusPill, EmptyState } from "@/components/bits";
import { GoalBuilder } from "@/components/goal-builder";
import { useToast } from "@/hooks/use-toast";
import { errMsg, useRefresh, useWorkspace, ago } from "@/lib/orbit";

export default function Campaigns() {
  const search = useSearch();
  const [, setLocation] = useLocation();
  const [open, setOpen] = useState(search.includes("new=1"));
  const { data, isLoading, error, refetch } = useWorkspace();
  const create = useCreateCampaign();
  const refresh = useRefresh();
  const { toast } = useToast();

  if (isLoading) return <PageSkeleton />;
  if (error || !data) return <ErrorPanel error={error} onRetry={() => refetch()} />;

  return (
    <div>
      <PageHeader eyebrow="Goals" title="What you're working toward" description="Each goal gets its own strategy, people and drafts. Introkind doesn't act on a goal until you approve its strategy."
        actions={<Button onClick={() => setOpen(true)} data-testid="button-create-campaign"><Plus className="mr-2 h-4 w-4" />New goal</Button>} />

      {data.campaigns.length === 0 ? (
        <EmptyState icon={Target} title="Start with one goal" body="Be specific: who, why, and what a good outcome looks like. Introkind plans from there." action={<Button onClick={() => setOpen(true)}>Create a goal</Button>} />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {data.campaigns.map((c, i) => {
            const people = data.contacts.filter((p) => p.campaignId === c.id && !p.excluded).length;
            const pending = data.actions.filter((a) => a.campaignId === c.id && a.status === "pending").length;
            return (
              <Link key={c.id} href={`/campaigns/${c.id}`} style={{ animationDelay: `${i * 50}ms` }} data-testid={`card-campaign-${c.id}`}
                className="rise group relative overflow-hidden rounded-2xl border border-card-border bg-card p-6 transition hover:-translate-y-0.5 hover:border-comet/50">
                <div className="absolute -right-10 -top-10 h-32 w-32 rounded-full border border-border transition group-hover:border-comet/40" />
                <div className="relative flex items-start justify-between gap-3">
                  <h3 className="font-display text-3xl leading-tight">{c.title}</h3>
                  <StatusPill status={c.status} />
                </div>
                <p className="relative mt-2 line-clamp-2 text-sm text-muted-foreground">{c.goal}</p>
                <div className="relative mt-5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                  <span className="flex items-center gap-1">{c.channel === "email" ? <Mail className="h-3.5 w-3.5" /> : c.channel === "instagram" ? <Instagram className="h-3.5 w-3.5" /> : <Linkedin className="h-3.5 w-3.5" />}{c.channel}{c.channel === "instagram" && " · experimental"}</span>
                  <span className="capitalize">{c.mode}</span>
                  <span>{people}/{c.targetCount} people</span>
                  {pending > 0 && <span className="text-comet">{pending} awaiting approval</span>}
                  <span className={c.strategyApproved ? "text-sage" : ""}>{c.strategyApproved ? "Strategy approved" : c.strategy ? "Strategy to review" : "No strategy yet"}</span>
                  <span className="ml-auto">{ago(c.createdAt)}</span>
                </div>
              </Link>
            );
          })}
        </div>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90dvh] max-w-xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="font-display text-3xl font-normal">New goal</DialogTitle>
            <DialogDescription>Start from one of your objectives. You'll review Introkind's strategy and a sample of people before anyone is contacted.</DialogDescription>
          </DialogHeader>
          <GoalBuilder profile={data.profile} busy={create.isPending}
            onSubmit={(v) => create.mutate({ data: v }, {
              onSuccess: (c) => { refresh(); setOpen(false); setLocation(`/campaigns/${c.id}`); },
              onError: (e) => toast({ title: "Couldn't create goal", description: errMsg(e), variant: "destructive" }),
            })} />
        </DialogContent>
      </Dialog>
    </div>
  );
}
