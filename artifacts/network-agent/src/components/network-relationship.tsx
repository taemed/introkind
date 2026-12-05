import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Link } from "wouter";
import { ArrowUpRight, Check, Clock3, Link2, Loader2, Network, ShieldAlert, UserRoundSearch } from "lucide-react";
import { getGetNetworkQueryKey, getGetWorkspaceQueryKey, useRequestNetworkRead, type NetworkRelationship } from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import { errMsg } from "@/lib/orbit";

type Props = {
  relationship?: NetworkRelationship | null;
  contactId: string;
  name: string;
  linkedinUrl?: string | null;
  demo?: boolean;
  compact?: boolean;
  paired?: boolean;
  accountVerified?: boolean;
  pendingRead?: boolean;
};

const degreeLabels: Record<NetworkRelationship["degree"], string> = {
  first: "1st-degree connection",
  second: "2nd-degree connection",
  third_plus: "3rd degree or beyond",
  unknown: "Degree unknown",
};

function validLinkedInUrl(value?: string | null) {
  try {
    const url = new URL(value || "");
    return url.origin === "https://www.linkedin.com" && !url.username && !url.password &&
      /^\/in\/[^/?#]+\/?$/.test(url.pathname) && !url.search && !url.hash;
  } catch {
    return false;
  }
}

export function RelationshipSummary({ relationship }: { relationship?: NetworkRelationship | null }) {
  if (!relationship || !relationship.observedAt) {
    return (
      <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground" data-testid="status-relationship-never-checked">
        <UserRoundSearch className="h-3.5 w-3.5" />
        <span>Not checked against your network</span>
      </div>
    );
  }

  const unknown = relationship.degree === "unknown";
  return (
    <div className="space-y-1.5" data-testid="status-relationship-observed">
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <span className={`inline-flex items-center gap-1 rounded-full px-2 py-1 ${unknown ? "bg-muted text-muted-foreground" : "bg-[hsl(var(--comet)/0.10)] text-comet"}`}>
          {unknown ? <ShieldAlert className="h-3 w-3" /> : <Network className="h-3 w-3" />}
          {degreeLabels[relationship.degree]}
        </span>
        {relationship.stale && <span className="inline-flex items-center gap-1 rounded-full bg-[hsl(var(--gold)/0.14)] px-2 py-1 text-[hsl(36_62%_31%)]"><Clock3 className="h-3 w-3" />May be out of date</span>}
      </div>
      <div className="text-[11px] text-muted-foreground">
        Checked {relationship.observedAt ? new Date(relationship.observedAt).toLocaleDateString() : "date unavailable"}
        {relationship.mutuals.length > 0 && (
          <span> · LinkedIn reported {relationship.mutuals.length} mutual {relationship.mutuals.length === 1 ? "connection" : "connections"}</span>
        )}
      </div>
      {relationship.mutuals.length > 0 && (
        <ul className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-foreground" aria-label="LinkedIn-reported mutual connections">
          {relationship.mutuals.map((mutual) => (
            <li key={`${mutual.linkedinUrl}-${mutual.name}`}>
              <a href={mutual.linkedinUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 underline decoration-border underline-offset-2 hover:text-comet">
                {mutual.name}<ArrowUpRight className="h-3 w-3" />
              </a>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function NetworkRelationship({ relationship, contactId, name, linkedinUrl, demo = false, compact = false, paired = false, accountVerified = false, pendingRead = false }: Props) {
  const [open, setOpen] = useState(false);
  const queryClient = useQueryClient();
  const request = useRequestNetworkRead();
  const { toast } = useToast();
  const canonical = validLinkedInUrl(linkedinUrl);
  const canRequest = paired && accountVerified && !demo && !pendingRead;

  const submit = () => {
    request.mutate(
      { data: { consent: true, kind: "prospect", contactId } },
      {
        onSuccess: async () => {
          await Promise.all([
            queryClient.invalidateQueries({ queryKey: getGetNetworkQueryKey() }),
            queryClient.invalidateQueries({ queryKey: getGetWorkspaceQueryKey() }),
          ]);
          setOpen(false);
          toast({ title: "Relationship check requested", description: "Open the exact LinkedIn profile and approve the read in the companion popup." });
        },
        onError: (error) => toast({ title: "Couldn't request a check", description: errMsg(error), variant: "destructive" }),
      },
    );
  };

  return (
    <div className="mt-2 rounded-xl border border-border/80 bg-background/65 p-3">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0 flex-1">
          {demo ? (
            <div className="flex items-center gap-2 text-xs text-muted-foreground" data-testid="status-relationship-demo">
              <UserRoundSearch className="h-3.5 w-3.5" />
              <span>Relationship details are not shown in demo data</span>
            </div>
          ) : <RelationshipSummary relationship={relationship} />}
          {!demo && relationship?.sourceUrl && (
            <a href={relationship.sourceUrl} target="_blank" rel="noreferrer" className="mt-1 inline-flex items-center gap-1 text-[11px] text-muted-foreground hover:text-comet">
              Observation source <ArrowUpRight className="h-3 w-3" />
            </a>
          )}
        </div>
        <Button
          size="sm"
          variant="outline"
          className={compact ? "h-7 shrink-0 px-2 text-[11px]" : "shrink-0"}
          disabled={!canRequest || !canonical || request.isPending}
          title={demo ? "Network checks are not available in demo data" : !paired ? "Pair the companion first" : !accountVerified ? "Verify your own LinkedIn account first" : pendingRead ? "A network read is already pending; finish or cancel it first" : !canonical ? "Add a canonical LinkedIn profile URL first" : "Request a read-only relationship check"}
          onClick={() => setOpen(true)}
          data-testid={`button-check-relationship-${contactId}`}
        >
          {request.isPending ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Link2 className="mr-1.5 h-3.5 w-3.5" />}
          Check relationship
        </Button>
      </div>
      {!canonical && <p className="mt-2 text-[11px] text-muted-foreground">Add this person’s exact LinkedIn profile URL to enable a check.</p>}
      {!demo && !paired && <p className="mt-2 text-[11px] text-muted-foreground">Pair the companion before requesting a read.</p>}
      {!demo && paired && !accountVerified && <p className="mt-2 text-[11px] text-muted-foreground">Verify your own LinkedIn profile in the <Link href="/onboarding" className="text-comet underline underline-offset-2">Background step</Link> first.</p>}
      {!demo && pendingRead && <p className="mt-2 text-[11px] text-muted-foreground">A read is already pending. It will not be replaced; manage it on the <Link href="/network" className="text-comet underline underline-offset-2">Network page</Link>.</p>}
      <p className="mt-2 text-[11px] leading-relaxed text-muted-foreground">
        A check reads visible LinkedIn relationship details only. It does not guarantee an introduction or enable outreach.
      </p>

      <Dialog open={open} onOpenChange={(value) => !request.isPending && setOpen(value)}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle className="font-display text-3xl font-normal">Check {name}&apos;s relationship</DialogTitle>
            <DialogDescription className="text-left leading-relaxed">
              This asks the paired companion to read the exact profile below after you open it in LinkedIn. Nothing is sent to {name}.
            </DialogDescription>
          </DialogHeader>
          <div className="rounded-xl border border-border bg-muted/45 p-3">
            <div className="text-xs font-medium text-muted-foreground">Exact target profile</div>
            {canonical && <a href={linkedinUrl!} target="_blank" rel="noreferrer" className="mt-1 break-all text-sm text-comet underline underline-offset-2">{linkedinUrl}<ArrowUpRight className="ml-1 inline h-3.5 w-3.5" /></a>}
          </div>
          <ol className="space-y-2 text-sm text-muted-foreground">
            <li><span className="mr-2 font-mono text-comet">01</span>Install or reload companion version 0.5.3.</li>
            <li><span className="mr-2 font-mono text-comet">02</span>Request the check here, then open the exact target profile in LinkedIn.</li>
            <li><span className="mr-2 font-mono text-comet">03</span>Pause the outreach companion, open LinkedIn’s <strong className="text-foreground">Me</strong> menu so View profile stays visible, then choose <strong className="text-foreground">Read approved network page</strong> in the extension.</li>
          </ol>
          <p className="text-xs leading-relaxed text-muted-foreground">The request remains available for 10 minutes. If another read is already pending, it will not be replaced; cancel that read first on the Network page.</p>
          <DialogFooter className="gap-2 sm:gap-0">
            <Button variant="outline" onClick={() => setOpen(false)} disabled={request.isPending}>Not now</Button>
            <Button onClick={submit} disabled={request.isPending || !canonical || !canRequest} data-testid={`button-confirm-check-relationship-${contactId}`}>
              {request.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              <Check className="mr-2 h-4 w-4" />Request read-only check
            </Button>
          </DialogFooter>
          <div className="text-center text-xs text-muted-foreground">
            Manage active reads in <Link href="/network" className="text-comet underline underline-offset-2">your observed network</Link>.
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
