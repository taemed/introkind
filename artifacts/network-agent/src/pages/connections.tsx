import { useEffect, useState } from "react";
import { Mail, Chrome, Download, Copy, Check, Loader2, Unplug, KeyRound } from "lucide-react";
import { useGetConnections, getGetConnectionsQueryKey, useConnectGoogle, useDisconnectGoogle, useCreateCompanionPairing, useRevokeCompanion, type PairingResult, type Connection } from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { PageHeader, ErrorPanel, StatusPill, Panel } from "@/components/bits";
import { useToast } from "@/hooks/use-toast";
import { errMsg, errStatus, useRefresh, ago } from "@/lib/orbit";

function Copyable({ value, testid }: { value: string; testid: string }) {
  const [ok, setOk] = useState(false);
  return (
    <button onClick={() => { navigator.clipboard?.writeText(value); setOk(true); setTimeout(() => setOk(false), 1400); }} data-testid={testid}
      className="group flex w-full items-center justify-between gap-2 rounded-lg border border-border bg-background px-3 py-2 text-left font-mono text-sm transition hover:border-comet">
      <span className="truncate">{value}</span>{ok ? <Check className="h-4 w-4 text-sage" /> : <Copy className="h-4 w-4 text-muted-foreground group-hover:text-comet" />}
    </button>
  );
}

function Countdown({ to }: { to: string }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, []);
  const left = Math.max(0, new Date(to).getTime() - now);
  if (!left) return <span className="text-destructive">expired</span>;
  return <span>{Math.floor(left / 60000)}:{String(Math.floor((left % 60000) / 1000)).padStart(2, "0")} left</span>;
}

export default function Connections() {
  const conns = useGetConnections({ query: { queryKey: getGetConnectionsQueryKey(), refetchInterval: 10000 } });
  const connect = useConnectGoogle();
  const disconnect = useDisconnectGoogle();
  const pair = useCreateCompanionPairing();
  const revoke = useRevokeCompanion();
  const refresh = useRefresh();
  const { toast } = useToast();
  const [pairing, setPairing] = useState<PairingResult | null>(null);
  const [googleSetup, setGoogleSetup] = useState<string | null>(null);

  const list = conns.data ?? [];
  const google = list.find((c) => /google|gmail/i.test(c.id + c.name));
  const companion = list.find((c) => /linkedin|companion/i.test(c.id + c.name));
  const others = list.filter((c) => c !== google && c !== companion);
  const done = (msg: string) => () => { refresh({ connections: true, slots: true }); toast({ title: msg }); };

  return (
    <div>
      <PageHeader eyebrow="Connections" title="How Introkind reaches people" description="Email sends through Gmail. LinkedIn and experimental Instagram DMs run in your own signed-in browser through the companion. Introkind never asks for passwords or session cookies." />
      {conns.error && <div className="mb-6"><ErrorPanel error={conns.error} onRetry={() => conns.refetch()} /></div>}

      <div className="grid gap-6 lg:grid-cols-2">
        <Panel title={<span className="flex items-center gap-2"><Mail className="h-5 w-5 text-comet" />Google</span>} action={conns.isLoading ? <Skeleton className="h-5 w-24" /> : google && <StatusPill status={google.status} />}>
          <p className="text-sm text-muted-foreground">Gmail for sending approved emails and syncing replies, Calendar for proposing meeting times.</p>
          {google?.detail && <p className="mt-3 text-sm" data-testid="text-google-detail">{google.detail}</p>}
          {google?.status === "connected" && google.connectedAt && <p className="mt-1 text-xs text-muted-foreground">Connected {ago(google.connectedAt)}</p>}
          {googleSetup && <div className="mt-4 rounded-xl border border-gold/40 bg-gold/10 p-4 text-sm" data-testid="text-google-setup">{googleSetup}</div>}
          <div className="mt-5 flex gap-2">
            {google?.status === "connected" ? (
              <Button variant="outline" onClick={() => disconnect.mutate(undefined, { onSuccess: done("Google disconnected"), onError: (e) => toast({ title: "Couldn't disconnect", description: errMsg(e), variant: "destructive" }) })} disabled={disconnect.isPending} data-testid="button-disconnect-google"><Unplug className="mr-2 h-4 w-4" />Disconnect</Button>
            ) : (
              <Button disabled={connect.isPending || google?.status === "setup_required"} data-testid="button-connect-google"
                onClick={() => connect.mutate(undefined, {
                  onSuccess: (r) => { window.location.href = r.url; },
                  onError: (e) => setGoogleSetup(errStatus(e) === 409 ? `Google sign-in isn't configured for this app yet. The app owner needs to add GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET. ${errMsg(e)}` : errMsg(e)),
                })}>
                {connect.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Connect Google</Button>
            )}
          </div>
          {google?.status === "setup_required" && !googleSetup && <p className="mt-3 text-xs text-muted-foreground">Google OAuth credentials haven't been configured for this app, so connecting isn't possible yet.</p>}
        </Panel>

        <Panel title={<span className="flex items-center gap-2"><Chrome className="h-5 w-5 text-comet" />Browser companion</span>} action={conns.isLoading ? <Skeleton className="h-5 w-24" /> : companion && <StatusPill status={companion.status} />}>
          <p className="text-sm text-muted-foreground">A Chrome extension for LinkedIn and optional Instagram DMs. <span className="rounded bg-secondary px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-wider">Experimental · not approved by LinkedIn or Meta</span> Browser pairing alone does not prove either platform works.</p>
          <p className="mt-3 text-sm text-muted-foreground">Instagram requires additional permission to access <strong>www.instagram.com</strong>. In the extension, choose “Allow Instagram site access,” then enable Instagram and approve the boundaries in Settings. Review the exact profile and message in Approvals and explicitly authorize Instagram's first send. Sign in directly on Instagram; never share passwords or cookies. Reply checks inspect only verified, previously contacted conversations with confirmed sender-account and thread provenance. Unknown pages, account changes or restrictions stop scanning. Legacy or ambiguous conversations require explicit manual import in Inbox; never resend to enable scanning.</p>
          <p className="mt-2 text-xs text-muted-foreground">Already installed? Download version 0.5.1, replace your unpacked extension files, and reload it in Chrome. Only offline fixtures have been verified; live compatibility awaits a separately approved controlled test. After a scan error, review the platform yourself, then revoke and re-pair the companion to resume. Do not enable real DMs until a specific recipient/message test is separately approved.</p>
          {companion?.detail && <p className="mt-3 text-sm" data-testid="text-companion-detail">{companion.detail}</p>}

          <ol className="mt-5 space-y-4 text-sm">
            {[
              <>Download the extension. <a href="/api/orbit/companion/download.zip" className="ml-1 inline-flex items-center gap-1 font-medium text-comet hover:underline" data-testid="link-download-companion"><Download className="h-3.5 w-3.5" />introkind-companion.zip</a></>,
              <>Unzip it somewhere you'll keep it.</>,
              <>Open <code className="rounded bg-secondary px-1 font-mono text-xs">chrome://extensions</code>, turn on Developer mode, click Load unpacked and pick the unzipped folder.</>,
              <>Generate a pairing code below and enter it, with this address, in the extension popup.</>,
              <>Sign into each enabled platform directly in that browser, then click Start in the extension. Keep the browser open while Introkind works.</>,
            ].map((s, i) => (
              <li key={i} className="flex gap-3"><span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary font-mono text-[11px] text-primary-foreground">{i + 1}</span><div className="pt-0.5">{s}</div></li>
            ))}
          </ol>

          <div className="mt-6 rounded-xl border border-border bg-secondary/40 p-4">
            {pairing ? (
              <div className="rise space-y-3">
                <div><div className="mb-1 text-xs text-muted-foreground">Introkind address</div><Copyable value={window.location.origin} testid="button-copy-origin" /></div>
                <div>
                  <div className="mb-1 flex justify-between text-xs text-muted-foreground"><span>One-time code</span><Countdown to={pairing.expiresAt} /></div>
                  <div className="flex gap-1.5" data-testid="text-pairing-code">
                    {pairing.code.split("").map((ch, i) => <span key={i} className="flex h-11 flex-1 items-center justify-center rounded-lg border border-border bg-card font-mono text-lg font-medium">{ch}</span>)}
                  </div>
                </div>
                <Button size="sm" variant="ghost" onClick={() => setPairing(null)}>Done</Button>
              </div>
            ) : (
              <Button onClick={() => pair.mutate(undefined, { onSuccess: (r) => setPairing(r), onError: (e) => toast({ title: "Couldn't create a code", description: errMsg(e), variant: "destructive" }) })} disabled={pair.isPending} data-testid="button-create-pairing">
                {pair.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <KeyRound className="mr-2 h-4 w-4" />}Generate pairing code</Button>
            )}
          </div>
          <p className="mt-3 text-xs text-muted-foreground">The code works once and expires in 10 minutes. Introkind never sees your LinkedIn or Instagram password or cookies.</p>
          {companion && companion.status !== "disconnected" && (
            <Button variant="ghost" size="sm" className="mt-3 text-destructive" onClick={() => revoke.mutate(undefined, { onSuccess: done("Companion revoked"), onError: (e) => toast({ title: "Couldn't revoke", description: errMsg(e), variant: "destructive" }) })} disabled={revoke.isPending} data-testid="button-revoke-companion">
              <Unplug className="mr-2 h-3.5 w-3.5" />Revoke this companion</Button>
          )}
        </Panel>
      </div>
      {others.length > 0 && <div className="mt-6 grid gap-3 md:grid-cols-2">{others.map((c: Connection) => (
        <div key={c.id} className="flex items-center justify-between rounded-xl border border-border bg-card p-4"><div><div className="font-medium">{c.name}</div><div className="text-xs text-muted-foreground">{c.detail}</div></div><StatusPill status={c.status} /></div>
      ))}</div>}
    </div>
  );
}
