import { useState } from "react";
import { Link } from "wouter";
import { Sparkles, Loader2 } from "lucide-react";
import { useDraftOutreach, type AgentAction } from "@workspace/api-client-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { errMsg, KIND_LABEL, useRefresh } from "@/lib/orbit";

type Kind = "connection_request" | "linkedin_message" | "instagram_message" | "email" | "reply" | "followup";

export function DraftDialog({ contactId, contactName, open, onOpenChange, defaultKind, kinds, channel }: {
  contactId: string; contactName: string; open: boolean; onOpenChange: (o: boolean) => void; defaultKind?: Kind; kinds?: Kind[]; channel?: string;
}) {
  const options: Kind[] = kinds ?? (channel === "instagram" ? ["instagram_message", "followup", "reply"] : channel === "email" ? ["email", "followup", "reply"] : ["connection_request", "linkedin_message", "followup", "reply"]);
  const [kind, setKind] = useState<Kind>(defaultKind ?? options[0]);
  const [instructions, setInstructions] = useState("");
  const [result, setResult] = useState<AgentAction | null>(null);
  const draft = useDraftOutreach();
  const refresh = useRefresh();
  const { toast } = useToast();

  const run = () =>
    draft.mutate(
      { id: contactId, data: { kind, instructions: instructions || undefined } },
      {
        onSuccess: (a) => { setResult(a); refresh(); },
        onError: (e) => toast({ title: "Draft failed", description: errMsg(e), variant: "destructive" }),
      },
    );

  return (
    <Dialog open={open} onOpenChange={(o) => { onOpenChange(o); if (!o) { setResult(null); setInstructions(""); } }}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="font-display text-3xl font-normal">Draft for {contactName}</DialogTitle>
          <DialogDescription>Introkind writes a draft from your profile and goal. Nothing is sent from here; it lands in Approvals first.</DialogDescription>
        </DialogHeader>
        {result ? (
          <div className="space-y-4 rise">
            <div className="rounded-xl border border-border bg-secondary/50 p-4">
              <div className="mb-2 font-mono text-[11px] uppercase tracking-widest text-muted-foreground">{KIND_LABEL[result.kind] ?? result.kind}</div>
              {result.subject && <div className="mb-2 font-medium">{result.subject}</div>}
              <p className="whitespace-pre-wrap text-sm leading-relaxed" data-testid="text-draft-body">{result.body}</p>
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setResult(null)}>Draft another</Button>
              <Button asChild><Link href="/approvals" data-testid="link-review-approvals">Review in Approvals</Link></Button>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="space-y-2">
              <Label>Kind of message</Label>
              <Select value={kind} onValueChange={(v) => setKind(v as Kind)}>
                <SelectTrigger data-testid="select-draft-kind"><SelectValue /></SelectTrigger>
                <SelectContent>{options.map((k) => <SelectItem key={k} value={k}>{KIND_LABEL[k]}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Steer the draft <span className="text-muted-foreground">(optional)</span></Label>
              <Textarea rows={3} value={instructions} onChange={(e) => setInstructions(e.target.value)} placeholder="Mention their talk on climate infra. Keep it under 80 words." data-testid="input-draft-instructions" />
            </div>
            <div className="flex justify-end">
              <Button onClick={run} disabled={draft.isPending} data-testid="button-generate-draft">
                {draft.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Sparkles className="mr-2 h-4 w-4" />}
                {draft.isPending ? "Writing..." : "Generate draft"}
              </Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
