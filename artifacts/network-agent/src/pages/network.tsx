import { useMemo, useState } from "react";
import { Link } from "wouter";
import { AlertTriangle, ArrowUpRight, Check, Clock3, ExternalLink, Loader2, Network, Search, ShieldCheck, Trash2, Users, X } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { getGetNetworkQueryKey, getGetWorkspaceQueryKey, useCancelNetworkRead, useClearNetwork, useDeleteNetworkPerson, useGetNetwork, useRequestNetworkRead, type NetworkPerson, type NetworkRelationshipDegree } from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { PageHeader, PageSkeleton, ErrorPanel, EmptyState, Avatar } from "@/components/bits";
import { useToast } from "@/hooks/use-toast";
import { errMsg, useWorkspace } from "@/lib/orbit";
import { RelationshipSummary } from "@/components/network-relationship";

const degreeOptions: { value: NetworkRelationshipDegree | "all"; label: string }[] = [
  { value: "all", label: "Every degree" },
  { value: "first", label: "1st degree" },
  { value: "second", label: "2nd degree" },
  { value: "third_plus", label: "3rd degree+" },
  { value: "unknown", label: "Unknown degree" },
];

const activeStatuses = new Set(["pending"]);
const terminalStatuses = new Set(["complete", "failed", "expired", "revoked"]);

export default function NetworkPage() {
  const workspace = useWorkspace();
  const queryClient = useQueryClient();
  const network = useGetNetwork({ query: { queryKey: getGetNetworkQueryKey(), refetchInterval: (query) => query.state.data?.read?.status === "pending" ? 2500 : false } });
  const request = useRequestNetworkRead();
  const cancel = useCancelNetworkRead();
  const clear = useClearNetwork();
  const remove = useDeleteNetworkPerson();
  const { toast } = useToast();
  const [query, setQuery] = useState("");
  const [degree, setDegree] = useState<NetworkRelationshipDegree | "all">("all");
  const [source, setSource] = useState<"all" | "connections_list" | "profile">("all");
  const [deletePerson, setDeletePerson] = useState<NetworkPerson | null>(null);
  const [clearOpen, setClearOpen] = useState(false);
  const [requestKind, setRequestKind] = useState<"connections" | "prospect" | null>(null);

  const directory = network.data;
  const isDemo = workspace.data?.isDemo ?? false;
  const privatePeople = isDemo ? [] : directory?.people ?? [];
  const people = useMemo(() => {
    const search = query.trim().toLocaleLowerCase();
    return privatePeople.filter((person) => {
      const matchesSearch = !search || [person.name, person.headline, person.linkedinUrl].some((value) => value.toLocaleLowerCase().includes(search));
      const matchesDegree = degree === "all" || person.degree === degree;
      const matchesSource = source === "all" || person.sourceType === source;
      return matchesSearch && matchesDegree && matchesSource;
    });
  }, [privatePeople, query, degree, source]);

  const refresh = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: getGetNetworkQueryKey() }),
      queryClient.invalidateQueries({ queryKey: getGetWorkspaceQueryKey() }),
    ]);
  };
  const failed = (title: string) => (error: unknown) => toast({ title, description: errMsg(error), variant: "destructive" });
  const read = directory?.read;
  const pending = read?.status === "pending" && activeStatuses.has(read.status);
  const canRequest = !!directory?.paired && !!directory.accountVerified && !isDemo;

  const submitRead = () => {
    const kind = requestKind;
    if (!kind) return;
    request.mutate(
      { data: { consent: true, kind, ...(kind === "prospect" && read?.contactId ? { contactId: read.contactId } : {}) } },
      {
        onSuccess: async () => {
          setRequestKind(null);
          await refresh();
          toast({ title: kind === "prospect" ? "Relationship check requested" : "Network read requested", description: kind === "prospect" ? "Open the exact target profile, then approve the read in the companion popup." : "Open LinkedIn, load the connections page, then approve the read in the companion popup." });
        },
        onError: failed("Couldn't request a network read"),
      },
    );
  };

  if (workspace.isLoading || network.isLoading) return <PageSkeleton />;
  if (network.error || !directory) return <ErrorPanel error={network.error} onRetry={() => { void network.refetch(); void workspace.refetch(); }} />;

  const emptyDescription = query || degree !== "all" || source !== "all"
    ? "Try another search or filter. The directory only contains records you explicitly chose to observe."
    : "No observed relationships yet. Request a read-only connection import to begin; only visible, loaded LinkedIn records are included.";

  return (
    <div className="space-y-7">
      <PageHeader
        eyebrow="Observed network"
        title="Know where you stand."
        description="A private, partial record of relationships LinkedIn has shown you. It is separate from people researched for your goals."
        actions={
          <Button onClick={() => setRequestKind("connections")} disabled={!canRequest || pending || request.isPending} title={!canRequest ? "Pair the companion and verify your own LinkedIn profile first" : pending ? "A read is already in progress" : undefined} data-testid="button-request-network-read">
            {request.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Network className="mr-2 h-4 w-4" />}
            Read connections
          </Button>
        }
      />

      {isDemo && (
        <section className="rounded-2xl border border-[hsl(var(--gold)/0.38)] bg-[hsl(var(--gold)/0.09)] p-4" role="note">
          <div className="flex gap-3"><AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-[hsl(36_62%_31%)]" /><div><h2 className="font-medium">Demo workspace</h2><p className="mt-1 text-sm text-muted-foreground">Observed network records and prospect relationship checks are private account data, so they are not shown in the fictional demo.</p></div></div>
        </section>
      )}

      <section className="grid gap-4 md:grid-cols-[1fr_auto]">
        <div className="rounded-2xl border border-border bg-card p-5">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-widest text-muted-foreground"><span className={`h-2 w-2 rounded-full ${directory.paired ? "bg-sage" : "bg-muted-foreground"}`} />Companion</div>
              <h2 className="mt-2 font-display text-2xl">{directory.paired ? "Ready for an approved read" : "Pair the companion first"}</h2>
              <p className="mt-1 max-w-2xl text-sm leading-relaxed text-muted-foreground">Install or reload companion 0.5.3. Pause its outreach worker before reading; reads never need Start or enable outreach. Your agent can use these observed facts for relevant research and drafts.</p>
            </div>
            <div className={`rounded-xl px-3 py-2 text-xs ${directory.accountVerified ? "bg-[hsl(var(--comet)/0.10)] text-comet" : "bg-muted text-muted-foreground"}`}>
              {directory.accountVerified ? <><ShieldCheck className="mr-1.5 inline h-4 w-4" />LinkedIn account verified</> : <><AlertTriangle className="mr-1.5 inline h-4 w-4" />Account not verified</>}
            </div>
          </div>
          {!directory.accountVerified && (
            <div className="mt-4 rounded-xl border border-border bg-background/65 p-4">
              <p className="text-sm leading-relaxed">Verify your own LinkedIn account through profile import before reading connections. In LinkedIn, open the <strong>Me</strong> menu so your own-profile link is visible to the companion.</p>
              <Button asChild variant="outline" size="sm" className="mt-3"><Link href="/onboarding">Go to Background step <ArrowUpRight className="ml-2 h-3.5 w-3.5" /></Link></Button>
            </div>
          )}
          {directory.paired && directory.accountVerified && directory.accountUrl && (
            <a href={directory.accountUrl} target="_blank" rel="noreferrer" className="mt-3 inline-flex items-center gap-1 text-xs text-comet underline underline-offset-2">Verified account profile <ExternalLink className="h-3 w-3" /></a>
          )}
        </div>
        <div className="flex min-w-44 flex-col justify-center rounded-2xl border border-border bg-card px-5 py-4">
          <span className="font-mono text-[11px] uppercase tracking-widest text-muted-foreground">Saved records</span>
              <span className="mt-1 font-display text-4xl">{isDemo ? "—" : directory.storedCount}<span className="ml-1 text-xl text-muted-foreground">/ {directory.maxRecords}</span></span>
          <span className="mt-1 text-xs text-muted-foreground">Across all LinkedIn accounts</span>
        </div>
      </section>

      {read && !isDemo && (
        <section className={`rounded-2xl border p-4 ${pending ? "border-[hsl(var(--comet)/0.28)] bg-[hsl(var(--comet)/0.045)]" : "border-border bg-card"}`} aria-live="polite" data-testid="status-network-read">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div className="flex gap-3">
              <div className="mt-0.5 rounded-lg bg-background p-2">{pending ? <Loader2 className="h-4 w-4 animate-spin text-comet" /> : read.status === "complete" ? <Check className="h-4 w-4 text-sage" /> : <Clock3 className="h-4 w-4 text-muted-foreground" />}</div>
              <div>
                <div className="font-medium">{pending ? "Waiting for your companion" : read.status === "complete" ? "Read complete" : `Read ${read.status}`}{read.kind === "prospect" && read.targetName ? ` · ${read.targetName}` : ""}</div>
                <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{pending ? "Open the exact LinkedIn page below, then choose Read approved network page in the companion popup." : read.detail || "Read status updated."}</p>
                {read.targetUrl && <a href={read.targetUrl} target="_blank" rel="noreferrer" className="mt-2 inline-flex max-w-full items-center gap-1 break-all text-xs text-comet underline underline-offset-2">{read.targetUrl}<ExternalLink className="h-3 w-3 shrink-0" /></a>}
                {pending && <p className="mt-2 text-xs text-muted-foreground">Expires {new Date(read.expiresAt).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}. For a connections read, scroll/load more before requesting another read; only up to 100 visible/loaded records are read each time.</p>}
              </div>
            </div>
            <div className="flex shrink-0 gap-2">
              {pending ? (
                <Button variant="outline" size="sm" disabled={cancel.isPending} onClick={() => cancel.mutate(undefined, { onSuccess: refresh, onError: failed("Couldn't cancel the read") })} data-testid="button-cancel-network-read">
                  {cancel.isPending ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <X className="mr-1.5 h-4 w-4" />}Cancel read
                </Button>
              ) : terminalStatuses.has(read.status) ? (
                <Button variant="outline" size="sm" onClick={() => setRequestKind(read.kind)} disabled={!canRequest} data-testid="button-new-network-read">New read</Button>
              ) : null}
            </div>
          </div>
        </section>
      )}

      <section>
        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <div className="font-mono text-[11px] uppercase tracking-widest text-muted-foreground">Your observed records</div>
            <h2 className="mt-1 font-display text-3xl">Connections, not assumptions</h2>
          </div>
          {(privatePeople.length > 0 || (!isDemo && directory.storedCount > 0)) && (
            <Button variant="outline" size="sm" className="self-start text-destructive hover:text-destructive sm:self-auto" onClick={() => setClearOpen(true)} disabled={clear.isPending} data-testid="button-clear-network">
              <Trash2 className="mr-2 h-4 w-4" />Clear all network data
            </Button>
          )}
        </div>
        <div className="mb-4 grid gap-2 sm:grid-cols-[1fr_190px_190px]">
          <div className="relative"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" /><Input className="pl-9" placeholder="Search names, headlines, profile URLs" value={query} onChange={(event) => setQuery(event.target.value)} aria-label="Search observed connections" data-testid="input-search-network" /></div>
          <Select value={degree} onValueChange={(value) => setDegree(value as NetworkRelationshipDegree | "all")}><SelectTrigger aria-label="Filter by relationship degree" data-testid="select-network-degree"><SelectValue /></SelectTrigger><SelectContent>{degreeOptions.map((option) => <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>)}</SelectContent></Select>
          <Select value={source} onValueChange={(value) => setSource(value as typeof source)}><SelectTrigger aria-label="Filter by record source" data-testid="select-network-source"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">Every source</SelectItem><SelectItem value="connections_list">Connections list</SelectItem><SelectItem value="profile">Profile check</SelectItem></SelectContent></Select>
        </div>

        {directory.notice && <p className="mb-3 text-xs leading-relaxed text-muted-foreground">{directory.notice}</p>}
        {privatePeople.length === 0 ? (
          <EmptyState icon={Users} title={isDemo ? "Private network data" : "A network built from what you can see"} body={isDemo ? "Observed network records are private account data and are not displayed in the fictional demo." : directory.notice || emptyDescription} action={!isDemo && !pending && canRequest ? <Button onClick={() => setRequestKind("connections")} disabled={request.isPending}><Network className="mr-2 h-4 w-4" />Request a read-only import</Button> : undefined} />
        ) : people.length === 0 ? (
          <EmptyState icon={Search} title="No records match" body="Change the search or clear a filter to see more of your observed directory." />
        ) : (
          <div className="overflow-hidden rounded-2xl border border-card-border bg-card">
            {people.map((person) => (
              <div key={person.id} className="group flex flex-col gap-3 border-b border-border px-4 py-4 last:border-0 sm:flex-row sm:items-start sm:px-5" data-testid={`row-network-person-${person.id}`}>
                <div className="flex min-w-0 flex-1 items-start gap-3">
                  <Avatar name={person.name} />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2"><span className="font-medium">{person.name}</span><span className="rounded-full bg-muted px-2 py-0.5 text-[10px] text-muted-foreground">{person.sourceType === "connections_list" ? "Connections list" : "Profile check"}</span></div>
                    <p className="mt-0.5 truncate text-sm text-muted-foreground">{person.headline || "Headline not available"}</p>
                    <a href={person.linkedinUrl} target="_blank" rel="noreferrer" className="mt-1 inline-flex items-center gap-1 text-xs text-comet hover:underline">Open LinkedIn profile <ArrowUpRight className="h-3 w-3" /></a>
                    <div className="mt-2"><RelationshipSummary relationship={person} /></div>
                  </div>
                </div>
                <Button variant="ghost" size="sm" className="self-start text-muted-foreground hover:text-destructive" onClick={() => setDeletePerson(person)} data-testid={`button-delete-network-person-${person.id}`}><Trash2 className="mr-1.5 h-3.5 w-3.5" />Remove record</Button>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="rounded-2xl border border-border bg-card p-5 sm:p-6">
        <div className="flex items-start gap-3"><div className="rounded-lg bg-muted p-2"><AlertTriangle className="h-4 w-4 text-comet" /></div><div>
          <h2 className="font-display text-2xl">A useful map, not a complete one</h2>
          <p className="mt-2 max-w-3xl text-sm leading-relaxed text-muted-foreground">Each request lasts 10 minutes and reads up to 100 visible or loaded records. The saved directory is partial and capped at {directory.maxRecords} records across accounts. To include more of your connections, scroll or load more in LinkedIn, then request another read. Names, degrees and mutuals LinkedIn does not show remain unknown. Named mutuals are LinkedIn-reported, not guaranteed introductions.</p>
          <div className="mt-4 grid gap-2 text-sm text-muted-foreground sm:grid-cols-2">
            <p><span className="font-medium text-foreground">Never checked</span> means there is no observed relationship record.</p>
            <p><span className="font-medium text-foreground">Unknown degree</span> means a read occurred, but LinkedIn did not expose the degree.</p>
            <p><span className="font-medium text-foreground">May be out of date</span> marks a stale observation; check again before relying on it.</p>
            <p><span className="font-medium text-foreground">No guessed paths</span> are shown when LinkedIn has not reported a mutual.</p>
          </div>
        </div></div>
      </section>

      <AlertDialog open={!!deletePerson} onOpenChange={(open) => !open && setDeletePerson(null)}>
        <AlertDialogContent>
          <AlertDialogHeader><AlertDialogTitle>Remove {deletePerson?.name} from your observed network?</AlertDialogTitle><AlertDialogDescription>This permanently removes this saved network record and cancels any pending network read so it cannot restore the record. It does not remove a person from your goals or change any LinkedIn connection.</AlertDialogDescription></AlertDialogHeader>
          <AlertDialogFooter><AlertDialogCancel>Keep record</AlertDialogCancel><AlertDialogAction className="bg-destructive text-destructive-foreground hover:bg-destructive/90" disabled={remove.isPending} onClick={() => deletePerson && remove.mutate({ id: deletePerson.id }, { onSuccess: async () => { setDeletePerson(null); await refresh(); }, onError: failed("Couldn't remove the record") })}>{remove.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Remove record</AlertDialogAction></AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={clearOpen} onOpenChange={setClearOpen}>
        <AlertDialogContent>
          <AlertDialogHeader><AlertDialogTitle>Clear all observed network data?</AlertDialogTitle><AlertDialogDescription>This permanently deletes all saved network records and observations, including records from prior LinkedIn accounts, and cancels any pending read. This cannot be undone. It does not affect people in your goals.</AlertDialogDescription></AlertDialogHeader>
          <AlertDialogFooter><AlertDialogCancel>Keep network data</AlertDialogCancel><AlertDialogAction className="bg-destructive text-destructive-foreground hover:bg-destructive/90" disabled={clear.isPending} onClick={() => clear.mutate(undefined, { onSuccess: async () => { setClearOpen(false); await refresh(); }, onError: failed("Couldn't clear network data") })}>{clear.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Clear all data</AlertDialogAction></AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={requestKind !== null} onOpenChange={(open) => !request.isPending && !open && setRequestKind(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{requestKind === "prospect" ? `Check ${read?.targetName || "this profile"}'s relationship` : "Request a read-only connections import"}</AlertDialogTitle>
            <AlertDialogDescription>{requestKind === "prospect" ? "This reads visible relationship details from the exact target profile. It does not send anything or guarantee an introduction." : "This does not send messages, invitations, or start outreach. It reads only the LinkedIn page you open and approve."}</AlertDialogDescription>
          </AlertDialogHeader>
          <div className="space-y-3 text-sm leading-relaxed">
            {requestKind === "prospect" && read?.targetUrl && <a href={read.targetUrl} target="_blank" rel="noreferrer" className="inline-flex max-w-full items-center gap-1 break-all text-xs text-comet underline underline-offset-2">{read.targetUrl}<ExternalLink className="h-3 w-3 shrink-0" /></a>}
            <ol className="space-y-2 text-muted-foreground">
              <li><span className="mr-2 font-mono text-comet">01</span>Install or reload companion version 0.5.3.</li>
              <li><span className="mr-2 font-mono text-comet">02</span>Request the read here, then open {requestKind === "prospect" ? "the exact target profile" : "your LinkedIn connections page"}{requestKind === "connections" ? ". Load more rows first if you want them included." : "."}</li>
              <li><span className="mr-2 font-mono text-comet">03</span>Pause the outreach companion and open LinkedIn’s <strong className="text-foreground">Me</strong> menu so your own-profile link is visible for account verification.</li>
              <li><span className="mr-2 font-mono text-comet">04</span>Choose <strong className="text-foreground">Read approved network page</strong> in the extension popup.</li>
            </ol>
            {requestKind === "connections" && <p className="text-xs text-muted-foreground">Each request lasts 10 minutes and reads up to 100 visible/loaded records. The directory is partial and saves at most 500 records across accounts. Request again after scrolling/loading more. Missing names, degrees and mutuals remain unknown.</p>}
            {requestKind === "connections" && !directory.paired && <p role="alert" className="text-xs text-destructive">Pair the companion before requesting a read.</p>}
            {!directory.accountVerified && <p role="alert" className="text-xs text-destructive">Verify your own profile through the Background step before requesting a read.</p>}
          </div>
          <AlertDialogFooter><AlertDialogCancel disabled={request.isPending}>Not now</AlertDialogCancel><Button onClick={submitRead} disabled={!canRequest || pending || request.isPending || (requestKind === "prospect" && !read?.contactId)} data-testid="button-confirm-network-read">{request.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}{requestKind === "prospect" ? "Request relationship check" : "Request read"}</Button></AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
