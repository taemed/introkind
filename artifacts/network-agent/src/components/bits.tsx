import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { AlertTriangle, RotateCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { errMsg } from "@/lib/orbit";

export function OrbitMark({ className, spin = true }: { className?: string; spin?: boolean }) {
  return (
    <svg viewBox="0 0 64 64" className={cn("h-8 w-8", className)} fill="none" aria-hidden>
      <ellipse cx="32" cy="32" rx="26" ry="12" transform="rotate(-28 32 32)" stroke="currentColor" strokeOpacity=".45" strokeWidth="2" />
      <circle cx="32" cy="32" r="9" fill="currentColor" />
      <g className={spin ? "orbit-spin" : ""} style={{ transformOrigin: "32px 32px" }}>
        <circle cx="55" cy="20" r="4.5" fill="hsl(var(--comet))" />
      </g>
    </svg>
  );
}

export function PageHeader({ eyebrow, title, description, actions }: { eyebrow?: string; title: ReactNode; description?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="rise mb-8 flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
      <div className="max-w-2xl">
        {eyebrow && <div className="mb-2 font-mono text-[11px] uppercase tracking-[0.2em] text-comet">{eyebrow}</div>}
        <h1 className="font-display text-4xl leading-[1.05] md:text-5xl">{title}</h1>
        {description && <p className="mt-3 text-[15px] leading-relaxed text-muted-foreground">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

export function EmptyState({ icon: Icon, title, body, action, className }: { icon: LucideIcon; title: string; body: ReactNode; action?: ReactNode; className?: string }) {
  return (
    <div className={cn("relative overflow-hidden rounded-2xl border border-dashed border-border bg-card/60 px-6 py-12 text-center", className)}>
      <div className="pointer-events-none absolute left-1/2 top-6 h-40 w-40 -translate-x-1/2 rounded-full border border-border/70" />
      <div className="pointer-events-none absolute left-1/2 top-12 h-28 w-28 -translate-x-1/2 rounded-full border border-border/50" />
      <div className="relative mx-auto mb-5 mt-6 flex h-12 w-12 items-center justify-center rounded-full bg-primary text-primary-foreground">
        <Icon className="h-5 w-5" />
      </div>
      <h3 className="relative font-display text-2xl">{title}</h3>
      <div className="relative mx-auto mt-2 max-w-md text-sm leading-relaxed text-muted-foreground">{body}</div>
      {action && <div className="relative mt-6 flex justify-center gap-2">{action}</div>}
    </div>
  );
}

export function ErrorPanel({ error, onRetry, title = "We couldn't load this" }: { error: unknown; onRetry?: () => void; title?: string }) {
  return (
    <div className="rounded-2xl border border-destructive/30 bg-destructive/5 p-6" data-testid="status-error">
      <div className="flex items-start gap-3">
        <AlertTriangle className="mt-0.5 h-5 w-5 text-destructive" />
        <div className="flex-1">
          <div className="font-medium">{title}</div>
          <p className="mt-1 text-sm text-muted-foreground">{errMsg(error)}</p>
          {onRetry && (
            <Button variant="outline" size="sm" className="mt-4" onClick={onRetry} data-testid="button-retry">
              <RotateCw className="mr-2 h-3.5 w-3.5" /> Try again
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}

export function PageSkeleton() {
  return (
    <div className="space-y-6">
      <Skeleton className="h-4 w-28" />
      <Skeleton className="h-12 w-2/3" />
      <div className="grid gap-4 md:grid-cols-3">
        <Skeleton className="h-28" />
        <Skeleton className="h-28" />
        <Skeleton className="h-28" />
      </div>
      <Skeleton className="h-64" />
    </div>
  );
}

const TONES: Record<string, string> = {
  neutral: "bg-secondary text-secondary-foreground border-border",
  comet: "bg-comet/10 text-comet border-comet/30",
  sage: "bg-sage/10 text-sage border-sage/30",
  gold: "bg-gold/15 text-[hsl(36_70%_32%)] border-gold/40",
  ink: "bg-primary text-primary-foreground border-primary",
  danger: "bg-destructive/10 text-destructive border-destructive/30",
};

const STATUS: Record<string, [string, keyof typeof TONES]> = {
  draft: ["Draft", "neutral"],
  active: ["Active", "sage"],
  paused: ["Paused", "gold"],
  completed: ["Completed", "ink"],
  pending: ["Awaiting approval", "comet"],
  queued: ["Queued, not sent", "gold"],
  running: ["Sending now", "gold"],
  sent: ["Sent", "sage"],
  failed: ["Failed", "danger"],
  uncertain: ["Unconfirmed", "danger"],
  rejected: ["Rejected", "neutral"],
  connected: ["Connected", "sage"],
  disconnected: ["Not connected", "neutral"],
  setup_required: ["Setup required", "gold"],
  offline: ["Offline", "gold"],
  new: ["New", "neutral"],
  excluded: ["Excluded", "neutral"],
  confirmed: ["Confirmed", "sage"],
  conference_pending: ["Link pending", "gold"],
  verified: ["Evidence verified", "sage"],
  unverified: ["Unverified", "gold"],
  handoff: ["Your turn", "comet"],
};

export function StatusPill({ status, className }: { status: string; className?: string }) {
  const [label, tone] = STATUS[status] ?? [status.replace(/_/g, " "), "neutral" as const];
  return (
    <span className={cn("inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[11px] font-medium capitalize", TONES[tone], className)} data-testid={`status-${status}`}>
      <span className={cn("h-1.5 w-1.5 rounded-full bg-current", status === "running" && "comet-pulse")} />
      {label}
    </span>
  );
}

export function Avatar({ name, className }: { name: string; className?: string }) {
  const hue = [...name].reduce((a, c) => a + c.charCodeAt(0), 0) % 4;
  const bgs = ["bg-primary text-primary-foreground", "bg-comet/15 text-comet", "bg-sage/15 text-sage", "bg-gold/20 text-[hsl(36_70%_30%)]"];
  return (
    <div className={cn("flex h-9 w-9 shrink-0 items-center justify-center rounded-full font-mono text-xs font-medium", bgs[hue], className)}>
      {name.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]?.toUpperCase()).join("") || "?"}
    </div>
  );
}

export function Panel({ title, action, children, className }: { title?: ReactNode; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cn("rounded-2xl border border-card-border bg-card p-5 md:p-6", className)}>
      {(title || action) && (
        <div className="mb-4 flex items-center justify-between gap-3">
          {title && <h2 className="font-display text-2xl">{title}</h2>}
          {action}
        </div>
      )}
      {children}
    </section>
  );
}
