import { useMemo, useState } from "react";
import { ExternalLink, Loader2, ShieldCheck } from "lucide-react";
import { useVerifyTarget, type Contact } from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import { errMsg, useJourney, useRefresh } from "@/lib/orbit";

function privateV4(h: string) {
  const m = h.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (!m) return false;
  const [a, b] = [Number(m[1]), Number(m[2])];
  return a === 0 || a === 10 || a === 127 || a >= 224 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127);
}
/** Public https URL only: no credentials, localhost, .local/.internal, private or raw IPv6 hosts. */
export function validPublicSource(url: string) {
  try {
    const u = new URL(url.trim());
    if (u.protocol !== "https:" || u.username || u.password) return false;
    const h = u.hostname.toLowerCase().replace(/\.$/, "");
    if (!h || h === "localhost" || h.endsWith(".localhost") || h.endsWith(".local") || h.endsWith(".internal") || h.endsWith(".lan")) return false;
    if (h.startsWith("[") || h.includes(":")) return false; // IPv6 literals (incl. ::1, fc00::/7, fe80::/10)
    if (privateV4(h)) return false;
    if (/^\d+$/.test(h) || /^0x/i.test(h)) return false; // numeric/hex host shorthands
    return h.includes(".");
  } catch { return false; }
}

/** Evidence verification lives on the journey conversations, not Contact.status. */
export function useVerifiedIds() {
  const j = useJourney();
  const convs = j.data?.conversations;
  return useMemo(() => new Set((convs ?? []).filter((c) => c.evidenceStatus === "verified_by_owner").map((c) => c.contactId)), [convs]);
}

const has = (hay: string, needle: string) => !!needle.trim() && hay.toLowerCase().includes(needle.trim().toLowerCase());

export function VerifyDialog({ contact, channel, onClose }: { contact: Contact; channel?: string; onClose: () => void }) {
  const [identityQuote, setIdentity] = useState("");
  const [roleQuote, setRole] = useState("");
  const [contactQuote, setContactQ] = useState("");
  const [fitReason, setFit] = useState(contact.rationale.slice(0, 2000));
  const [attested, setAttested] = useState(false);
  const verify = useVerifyTarget();
  const refresh = useRefresh();
  const { toast } = useToast();
  const sourceOk = validPublicSource(contact.sourceUrl);

  const checks = [
    { ok: identityQuote.trim().length >= 5 && has(identityQuote, contact.name), label: `Identity quote contains "${contact.name}"` },
    { ok: roleQuote.trim().length >= 5 && !!contact.role && !!contact.company && has(roleQuote, contact.role) && has(roleQuote, contact.company), label: `Role quote contains "${contact.role || "role"}" and "${contact.company || "company"}"` },
    channel === "email"
      ? { ok: contactQuote.trim().length >= 5 && has(contactQuote, contact.email), label: `Contact quote contains their email${contact.email ? ` "${contact.email}"` : ""}` }
      : channel === "instagram"
        ? { ok: contactQuote.trim().length >= 5 && has(contactQuote, contact.instagramUrl || ""), label: "Contact quote contains their exact Instagram profile URL" }
      : channel === "linkedin"
        ? { ok: contactQuote.trim().length >= 5 && has(contactQuote, contact.linkedinUrl), label: "Contact quote contains their LinkedIn URL" }
        : { ok: contactQuote.trim().length >= 5 && (has(contactQuote, contact.email) || has(contactQuote, contact.linkedinUrl) || has(contactQuote, contact.instagramUrl || "")), label: "Contact quote contains their exact email or profile URL" },
    { ok: fitReason.trim().length >= 10, label: "Fit reason, at least 10 characters" },
    { ok: attested, label: "You checked the source yourself" },
  ];
  const ready = sourceOk && checks.every((c) => c.ok);

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[92dvh] max-w-xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="font-display text-3xl font-normal">Verify {contact.name}</DialogTitle>
          <DialogDescription>Paste exact text from the public source. Introkind won't contact anyone whose identity, current role and contact route aren't backed by evidence you checked.</DialogDescription>
        </DialogHeader>
        {sourceOk ? (
          <a href={contact.sourceUrl} target="_blank" rel="noreferrer" className="flex items-center gap-2 truncate rounded-lg border border-border bg-secondary/40 px-3 py-2 text-xs text-comet hover:underline" data-testid="link-verify-source">
            <ExternalLink className="h-3.5 w-3.5 shrink-0" /><span className="truncate">{contact.sourceUrl}</span></a>
        ) : (
          <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-xs text-destructive">This person has no valid public https source. Edit them in People and add the public page where you found them before verifying.</div>
        )}
        {(!contact.role || !contact.company || (!contact.email && !contact.linkedinUrl && !contact.instagramUrl)) && (
          <p className="text-xs text-[hsl(36_70%_32%)]">Missing {[!contact.role && "role", !contact.company && "company", !contact.email && !contact.linkedinUrl && !contact.instagramUrl && "email or exact profile URL"].filter(Boolean).join(", ")}. Add it in People first.</p>
        )}
        <div className="space-y-3">
          <Q l="Identity quote" v={identityQuote} on={setIdentity} id="identity" ph={`Text showing "${contact.name}"`} />
          <Q l="Role quote" v={roleQuote} on={setRole} id="role" ph={`e.g. "${contact.role || "Head of Product"} at ${contact.company || "Company"}"`} />
          <Q l="Contact quote" v={contactQuote} on={setContactQ} id="contact" ph={(channel === "instagram" ? contact.instagramUrl : channel === "email" ? contact.email : channel === "linkedin" ? contact.linkedinUrl : contact.email || contact.linkedinUrl || contact.instagramUrl) || "Their contact as shown on the source"} />
          <Q l="Why they fit this goal" v={fitReason} on={setFit} id="fit" ph="One or two sentences" />
          <label className="flex items-start gap-2 text-sm"><Checkbox checked={attested} onCheckedChange={(v) => setAttested(v === true)} className="mt-0.5" data-testid="checkbox-attest" />
            <span>I personally opened the public source and confirmed their current role, contact route, and fit.</span></label>
        </div>
        <ul className="space-y-1 rounded-xl border border-border p-3 text-xs">
          {checks.map((c) => <li key={c.label} className={c.ok ? "text-sage" : "text-muted-foreground"}>{c.ok ? "Done" : "Needed"} · {c.label}</li>)}
        </ul>
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button disabled={!ready || verify.isPending} data-testid="button-submit-verify"
            onClick={() => verify.mutate({ id: contact.id, data: { identityQuote, roleQuote, contactQuote, fitReason, attested } }, {
              onSuccess: (r) => { refresh(); toast({ title: "Evidence saved", description: r.message }); onClose(); },
              onError: (e) => toast({ title: "Couldn't verify", description: errMsg(e), variant: "destructive" }),
            })}>
            {verify.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <ShieldCheck className="mr-2 h-4 w-4" />}Save verification</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function Q({ l, v, on, id, ph }: { l: string; v: string; on: (s: string) => void; id: string; ph: string }) {
  return <div className="space-y-1.5"><Label>{l}</Label><Textarea rows={2} maxLength={2000} value={v} placeholder={ph} onChange={(e) => on(e.target.value)} data-testid={`input-verify-${id}`} /></div>;
}
