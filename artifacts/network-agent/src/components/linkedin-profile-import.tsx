import { useEffect, useRef, useState } from "react";
import {
  useGetLinkedInProfileImport, getGetLinkedInProfileImportQueryKey,
  useRequestLinkedInProfileImport, useCancelLinkedInProfileImport,
  useCreateCompanionPairing, type PairingResult, type ProfileSuggestion,
} from "@workspace/api-client-react";
import { Linkedin, Loader2, Download, Copy, ExternalLink } from "lucide-react";
import { Button } from "@/components/ui/button";
import { basePath, errMsg } from "@/lib/orbit";

export function LinkedInProfileImport({ ownerId, appliedRequestId, onPrefill }: {
  ownerId: string; appliedRequestId: string;
  onPrefill: (suggestion: ProfileSuggestion, requestId: string) => Promise<void>;
}) {
  const status = useGetLinkedInProfileImport({
    query: { queryKey: [...getGetLinkedInProfileImportQueryKey(), ownerId], refetchInterval: 2000 },
  });
  const request = useRequestLinkedInProfileImport();
  const cancel = useCancelLinkedInProfileImport();
  const pair = useCreateCompanionPairing();
  const [pairing, setPairing] = useState<PairingResult | null>(null);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const dispatched = useRef("");
  const cancelled = useRef("");
  const current = status.data;

  useEffect(() => {
    if (current?.status === "ready" && current.suggestion && current.requestId !== appliedRequestId &&
        current.requestId !== dispatched.current && current.requestId !== cancelled.current) {
      dispatched.current = current.requestId;
      void onPrefill(current.suggestion, current.requestId);
    }
  }, [current, appliedRequestId, onPrefill]);

  const requestRead = () => {
    setError("");
    request.mutate({ data: { consent: true } }, {
      onSuccess: () => { void status.refetch(); },
      onError: e => setError(errMsg(e)),
    });
  };

  return (
    <section className="space-y-4 rounded-2xl border border-border bg-card p-5" data-testid="panel-linkedin-import">
      <h2 className="flex items-center gap-2 font-display text-2xl"><Linkedin className="h-5 w-5 text-comet" />Connect LinkedIn</h2>
      <p className="text-sm text-muted-foreground">Import your visible name, headline, About, experience and education where available. We’ll fill your profile for review and keep anything you’ve already written.</p>
      <p className="text-xs text-muted-foreground">This uses the experimental Chrome companion, not an official LinkedIn sign-in integration. Your password and cookies stay in your browser. Importing never enables outreach.</p>
      {current?.paired ? (
        <div className="space-y-3">
          <p className="text-sm font-medium">Browser paired · LinkedIn profile not verified until imported</p>
          <ol className="list-decimal space-y-2 pl-5 text-sm text-muted-foreground">
            <li>Install or reload companion <strong>0.4.0</strong> using the download below.</li>
            <li>Choose <strong>Read my LinkedIn profile</strong> here to allow one import for ten minutes.</li>
            <li>Open LinkedIn, sign in directly, then choose <strong>Me → View profile</strong>.</li>
            <li>Open the extension and select <strong>Import my LinkedIn profile</strong>. Return here to review your editable details. You do not need to start the outreach worker.</li>
          </ol>
          <div className="flex flex-wrap gap-2">
            <Button type="button" onClick={requestRead} disabled={request.isPending || current.status === "pending"} data-testid="button-request-linkedin-import">
              {request.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Read my LinkedIn profile
            </Button>
            <Button variant="outline" type="button" asChild><a href="https://www.linkedin.com/" target="_blank" rel="noopener noreferrer">Open LinkedIn <ExternalLink className="ml-2 h-4 w-4" /></a></Button>
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          <p className="text-sm text-muted-foreground">On desktop Chrome, download and unzip the companion. Open <code>chrome://extensions</code>, turn on Developer mode, choose Load unpacked and select the unzipped folder. Then pair it below.</p>
          <Button type="button" disabled={pair.isPending || status.isLoading} data-testid="button-onboarding-pair-linkedin"
            onClick={() => { setError(""); pair.mutate(undefined, { onSuccess: setPairing, onError: e => setError(errMsg(e)) }); }}>
            {pair.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}{pairing ? "Generate a new pairing code" : "Connect LinkedIn companion"}
          </Button>
          {pairing && <div className="space-y-2 rounded-xl bg-secondary/50 p-4 text-sm" data-testid="linkedin-pairing-details">
            <p>In the extension popup, enter this app origin:</p>
            <code className="block break-all text-xs">{window.location.origin}</code>
            <p>One-use pairing code:</p>
            <div className="flex items-center gap-3"><code className="font-mono text-xl tracking-widest">{pairing.code}</code>
              <Button type="button" variant="ghost" size="sm" onClick={async () => {
                try { await navigator.clipboard.writeText(pairing.code); setCopied(true); }
                catch { setError("Copy isn’t available. Enter the displayed pairing code manually."); }
              }}><Copy className="mr-2 h-4 w-4" />{copied ? "Copied" : "Copy"}</Button></div>
            <p className="text-xs text-muted-foreground">Expires at {new Date(pairing.expiresAt).toLocaleTimeString()}. This page will notice when pairing succeeds.</p>
          </div>}
        </div>
      )}
      <a className="inline-flex items-center gap-2 text-sm font-medium text-comet hover:underline" href={`${basePath}/api/orbit/companion/download.zip`} data-testid="link-onboarding-companion-download"><Download className="h-4 w-4" />Download companion 0.4.0</a>
      {current && current.status !== "none" && <div aria-live="polite" className="space-y-2 rounded-xl bg-secondary/50 p-3 text-sm" data-testid="linkedin-import-status">
        <p>{current.detail}</p>
        {current.status === "pending" && <Button type="button" variant="outline" size="sm" disabled={cancel.isPending} onClick={() => {
          cancelled.current = current.requestId;
          cancel.mutate(undefined, { onSuccess: () => { void status.refetch(); }, onError: e => setError(errMsg(e)) });
        }}>Cancel import</Button>}
      </div>}
      {(error || status.error) && <p role="alert" className="text-sm text-destructive">{error || errMsg(status.error)}</p>}
      <p className="text-xs text-muted-foreground">Optional. On mobile, without the companion, or if LinkedIn can’t be read, continue with a document or enter your details manually. Unknown fields stay blank.</p>
    </section>
  );
}
