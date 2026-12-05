import { useMemo, useState } from "react";
import { Link, useSearch } from "wouter";
import { Plus, Search, Users, Pencil, Trash2, UserX, UserCheck, PenLine, ExternalLink, Loader2, ShieldCheck, ShieldAlert } from "lucide-react";
import { getGetNetworkQueryKey, useCreateContact, useGetNetwork, useUpdateContact, useDeleteContact, type Contact, type ContactInput } from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { PageHeader, PageSkeleton, ErrorPanel, EmptyState, Avatar, StatusPill } from "@/components/bits";
import { DraftDialog } from "@/components/draft-dialog";
import { VerifyDialog, useVerifiedIds, validPublicSource } from "@/components/verify-dialog";
import { NetworkRelationship } from "@/components/network-relationship";
import { useToast } from "@/hooks/use-toast";
import { errMsg, useRefresh, useWorkspace } from "@/lib/orbit";
import { cn } from "@/lib/utils";

export default function People() {
  const search = useSearch();
  const initialCampaign = new URLSearchParams(search).get("campaign") ?? "all";
  const { data, isLoading, error, refetch } = useWorkspace();
  const network = useGetNetwork({ query: { queryKey: getGetNetworkQueryKey(), enabled: !!data && !data.isDemo, refetchInterval: (current) => current.state.data?.read?.status === "pending" ? 2500 : false } });
  const [q, setQ] = useState("");
  const [campaign, setCampaign] = useState(initialCampaign);
  const [showExcluded, setShowExcluded] = useState(false);
  const [editing, setEditing] = useState<Contact | "new" | null>(null);
  const [verifyFor, setVerifyFor] = useState<Contact | null>(null);
  const verifiedIds = useVerifiedIds();
  const [deleting, setDeleting] = useState<Contact | null>(null);
  const [drafting, setDrafting] = useState<Contact | null>(null);
  const update = useUpdateContact();
  const del = useDeleteContact();
  const refresh = useRefresh();
  const { toast } = useToast();

  const list = useMemo(() => {
    const t = q.toLowerCase();
    return (data?.contacts ?? []).filter((c) =>
      (campaign === "all" || c.campaignId === campaign) && (showExcluded || !c.excluded) &&
      (!t || [c.name, c.role, c.company, c.email, c.instagramUrl || "", c.instagramHandle || ""].some((x) => x.toLowerCase().includes(t))));
  }, [data, q, campaign, showExcluded]);

  if (isLoading) return <PageSkeleton />;
  if (error || !data) return <ErrorPanel error={error} onRetry={() => refetch()} />;
  const cName = (id: string) => data.campaigns.find((c) => c.id === id)?.title ?? "";

  return (
    <div>
      <PageHeader eyebrow="People" title="Relationships worth building" description="Everyone here was added by you or found for one of your goals. Exclude anyone you'd rather not contact."
        actions={<Button onClick={() => setEditing("new")} disabled={data.campaigns.length === 0} data-testid="button-add-contact"><Plus className="mr-2 h-4 w-4" />Add person</Button>} />

      {data.campaigns.length === 0 ? (
        <EmptyState icon={Users} title="People belong to goals" body="Create a goal first. Then add people yourself or let Introkind discover them." action={<Button asChild><Link href="/campaigns?new=1">Create a goal</Link></Button>} />
      ) : (
        <>
          <div className="mb-5 flex flex-col gap-2 md:flex-row">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input className="pl-9" placeholder="Search name, role, company" value={q} onChange={(e) => setQ(e.target.value)} data-testid="input-search-people" />
            </div>
            <Select value={campaign} onValueChange={setCampaign}>
              <SelectTrigger className="md:w-64" data-testid="select-campaign-filter"><SelectValue /></SelectTrigger>
              <SelectContent><SelectItem value="all">All goals</SelectItem>{data.campaigns.map((c) => <SelectItem key={c.id} value={c.id}>{c.title}</SelectItem>)}</SelectContent>
            </Select>
            <Button variant={showExcluded ? "default" : "outline"} onClick={() => setShowExcluded((s) => !s)} data-testid="button-toggle-excluded">{showExcluded ? "Hiding none" : "Show excluded"}</Button>
          </div>

          {list.length === 0 ? (
            <EmptyState icon={Search} title={data.contacts.length ? "No one matches" : "No people yet"} body={data.contacts.length ? "Try a different search or filter." : "Open a goal and choose Discover people, or add someone you already know."} />
          ) : (
            <div className="overflow-hidden rounded-2xl border border-card-border bg-card">
              {list.map((c) => (
                <div key={c.id} className={cn("group flex flex-col gap-3 border-b border-border px-5 py-4 last:border-0 md:flex-row md:items-center", c.excluded && "opacity-55")} data-testid={`row-contact-${c.id}`}>
                  <div className="flex min-w-0 flex-1 items-center gap-3">
                    <Avatar name={c.name} />
                    <div className="min-w-0">
                      <div className="flex items-center gap-2"><span className="font-medium">{c.name}</span>{c.linkedinUrl && <a href={c.linkedinUrl} target="_blank" rel="noreferrer" className="text-muted-foreground hover:text-comet"><ExternalLink className="h-3.5 w-3.5" /></a>}</div>
                      <div className="truncate text-sm text-muted-foreground">{[c.role, c.company].filter(Boolean).join(" · ")}</div>
                      {c.instagramUrl && <a href={c.instagramUrl} target="_blank" rel="noreferrer" className="text-xs text-muted-foreground underline" aria-label={`Open ${c.name}'s Instagram profile`}>@{c.instagramHandle || c.instagramUrl.split("/")[3]}</a>}
                      {c.rationale && <div className="mt-0.5 line-clamp-1 text-xs text-muted-foreground">{c.rationale}</div>}
                      <NetworkRelationship relationship={c.relationship} contactId={c.id} name={c.name} linkedinUrl={c.linkedinUrl} demo={data.isDemo} compact paired={network.data?.paired} accountVerified={network.data?.accountVerified} pendingRead={network.data?.read?.status === "pending"} />
                    </div>
                  </div>
                  <div className="hidden w-44 truncate text-xs text-muted-foreground lg:block">{cName(c.campaignId)}</div>
                  <StatusPill status={c.excluded ? "excluded" : c.status} />
                  {verifiedIds.has(c.id)
                    ? <span className="inline-flex items-center gap-1 whitespace-nowrap text-[11px] text-sage" data-testid={`status-verified-${c.id}`}><ShieldCheck className="h-3.5 w-3.5" />Verified</span>
                    : <Button size="sm" variant="outline" className="h-7 px-2 text-[11px]" onClick={() => setVerifyFor(c)} disabled={c.excluded} title={validPublicSource(c.sourceUrl) ? "Verify evidence" : "Add a public https source first"} data-testid={`button-verify-${c.id}`}><ShieldAlert className="mr-1 h-3.5 w-3.5 text-[hsl(36_70%_32%)]" />Verify</Button>}
                  <div className="flex gap-1 md:opacity-60 md:transition md:group-hover:opacity-100">
                    <Button size="sm" variant="ghost" onClick={() => setDrafting(c)} disabled={c.excluded} data-testid={`button-draft-${c.id}`}><PenLine className="mr-1.5 h-3.5 w-3.5" />Draft</Button>
                    <Button size="icon" variant="ghost" className="h-8 w-8" onClick={() => setEditing(c)} data-testid={`button-edit-contact-${c.id}`}><Pencil className="h-3.5 w-3.5" /></Button>
                    <Button size="icon" variant="ghost" className="h-8 w-8" title={c.excluded ? "Include" : "Exclude"} data-testid={`button-exclude-contact-${c.id}`}
                      onClick={() => update.mutate({ id: c.id, data: { excluded: !c.excluded } }, { onSuccess: () => refresh(), onError: (e) => toast({ title: "Update failed", description: errMsg(e), variant: "destructive" }) })}>
                      {c.excluded ? <UserCheck className="h-3.5 w-3.5" /> : <UserX className="h-3.5 w-3.5" />}
                    </Button>
                    <Button size="icon" variant="ghost" className="h-8 w-8" onClick={() => setDeleting(c)} data-testid={`button-delete-contact-${c.id}`}><Trash2 className="h-3.5 w-3.5" /></Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </>
      )}

      {editing && <ContactDialog contact={editing === "new" ? null : editing} campaigns={data.campaigns.map((c) => ({ id: c.id, title: c.title }))} defaultCampaign={campaign !== "all" ? campaign : data.campaigns[0]?.id ?? ""} onClose={() => setEditing(null)} />}
      {verifyFor && <VerifyDialog contact={verifyFor} channel={data.campaigns.find((x) => x.id === verifyFor.campaignId)?.channel} onClose={() => setVerifyFor(null)} />}
      {drafting && <DraftDialog open contactId={drafting.id} contactName={drafting.name} channel={data.campaigns.find(c => c.id === drafting.campaignId)?.channel} onOpenChange={(o) => !o && setDrafting(null)} />}
      <AlertDialog open={!!deleting} onOpenChange={(o) => !o && setDeleting(null)}>
        <AlertDialogContent>
          <AlertDialogHeader><AlertDialogTitle>Remove {deleting?.name}?</AlertDialogTitle><AlertDialogDescription>Their unsent drafts go too. If you only want Introkind to skip them, exclude instead.</AlertDialogDescription></AlertDialogHeader>
          <AlertDialogFooter><AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction className="bg-destructive text-destructive-foreground hover:bg-destructive/90" data-testid="button-confirm-delete-contact"
              onClick={() => deleting && del.mutate({ id: deleting.id }, { onSuccess: () => { refresh(); setDeleting(null); }, onError: (e) => toast({ title: "Couldn't delete", description: errMsg(e), variant: "destructive" }) })}>Delete</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function ContactDialog({ contact, campaigns, defaultCampaign, onClose }: { contact: Contact | null; campaigns: { id: string; title: string }[]; defaultCampaign: string; onClose: () => void }) {
  const [v, setV] = useState<ContactInput>(contact ? { campaignId: contact.campaignId, name: contact.name, role: contact.role, company: contact.company, email: contact.email, linkedinUrl: contact.linkedinUrl, instagramUrl: contact.instagramUrl ?? "", rationale: contact.rationale, sourceUrl: contact.sourceUrl } : { campaignId: defaultCampaign, name: "", role: "", company: "", email: "", linkedinUrl: "", instagramUrl: "", rationale: "", sourceUrl: "" });
  const create = useCreateContact();
  const update = useUpdateContact();
  const refresh = useRefresh();
  const { toast } = useToast();
  const busy = create.isPending || update.isPending;
  const set = (k: keyof ContactInput) => (e: { target: { value: string } }) => setV((p) => ({ ...p, [k]: e.target.value }));
  const opts = { onSuccess: () => { refresh(); onClose(); }, onError: (e: unknown) => toast({ title: "Couldn't save", description: errMsg(e), variant: "destructive" }) };
  const submit = () => {
    if (contact) { const { campaignId: _c, ...rest } = v; void _c; const patch = rest; update.mutate({ id: contact.id, data: patch }, opts); }
    else create.mutate({ data: v }, opts);
  };
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90dvh] max-w-lg overflow-y-auto">
        <DialogHeader><DialogTitle className="font-display text-3xl font-normal">{contact ? "Edit person" : "Add a person"}</DialogTitle></DialogHeader>
        <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); if (v.name.trim() && v.campaignId) submit(); }}>
          {!contact && (
            <div className="space-y-1.5"><Label>Goal</Label>
              <Select value={v.campaignId} onValueChange={(x) => setV((p) => ({ ...p, campaignId: x }))}><SelectTrigger data-testid="select-contact-campaign"><SelectValue placeholder="Choose a goal" /></SelectTrigger>
                <SelectContent>{campaigns.map((c) => <SelectItem key={c.id} value={c.id}>{c.title}</SelectItem>)}</SelectContent></Select></div>
          )}
          <div className="space-y-1.5"><Label>Name</Label><Input value={v.name} onChange={set("name")} maxLength={150} data-testid="input-contact-name" /></div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5"><Label>Role</Label><Input value={v.role} onChange={set("role")} maxLength={300} data-testid="input-contact-role" /></div>
            <div className="space-y-1.5"><Label>Company</Label><Input value={v.company} onChange={set("company")} maxLength={200} data-testid="input-contact-company" /></div>
          </div>
          <div className="space-y-1.5"><Label>Email</Label><Input type="email" value={v.email} onChange={set("email")} maxLength={320} data-testid="input-contact-email" /></div>
          <div className="space-y-1.5"><Label>LinkedIn URL</Label><Input value={v.linkedinUrl} onChange={set("linkedinUrl")} maxLength={600} placeholder="https://www.linkedin.com/in/..." data-testid="input-contact-linkedin" /></div>
          <div className="space-y-1.5"><Label htmlFor="instagram-profile">Exact Instagram profile URL</Label><Input id="instagram-profile" value={v.instagramUrl ?? ""} onChange={set("instagramUrl")} maxLength={600} placeholder="https://www.instagram.com/exact_handle/" data-testid="input-contact-instagram" /><p className="text-xs text-muted-foreground">Use the published profile URL, not a guessed handle or direct-thread link. The handle is saved from this URL; contact edits invalidate verification and queued drafts.</p></div>
          <div className="space-y-1.5"><Label>Public source</Label><Input value={v.sourceUrl} onChange={set("sourceUrl")} maxLength={2000} placeholder="https://... page where you found them" data-testid="input-contact-source" />
            {v.sourceUrl.trim() && !validPublicSource(v.sourceUrl) && <p className="text-xs text-destructive">Use a public https page. Local, private and credentialed links can't be used as evidence.</p>}</div>
          <div className="space-y-1.5"><Label>Why them?</Label><Textarea rows={3} value={v.rationale} onChange={set("rationale")} maxLength={3000} data-testid="input-contact-rationale" /></div>
          <div className="flex justify-end pt-2"><Button type="submit" disabled={busy || !v.name.trim() || !v.campaignId} data-testid="button-save-contact">{busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}{contact ? "Save" : "Add person"}</Button></div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
