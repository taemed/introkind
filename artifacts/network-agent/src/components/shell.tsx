import type { ReactNode } from "react";
import { Link, useLocation } from "wouter";
import { useClerk, useUser } from "@clerk/react";
import { Compass, Target, Users, Network, Inbox, CheckSquare, Plug, Settings, LogOut, ShieldCheck } from "lucide-react";
import { basePath, useWorkspace } from "@/lib/orbit";
import { cn } from "@/lib/utils";
import { BrandLogo } from "@/components/brand-logo";
import { useAdminAccess } from "@/lib/admin-access";

const NAV = [
  { href: "/dashboard", label: "Today", icon: Compass },
  { href: "/campaigns", label: "Goals", icon: Target },
  { href: "/people", label: "People", icon: Users },
  { href: "/network", label: "My Network", icon: Network },
  { href: "/approvals", label: "Approvals", icon: CheckSquare, count: "pending" as const },
  { href: "/inbox", label: "Inbox", icon: Inbox, count: "replies" as const },
  { href: "/connections", label: "Connections", icon: Plug },
  { href: "/settings", label: "Settings", icon: Settings },
];

export function Shell({ children }: { children: ReactNode }) {
  const [location] = useLocation();
  const { data } = useWorkspace();
  const { user } = useUser();
  const adminAccess = useAdminAccess();
  const { signOut } = useClerk();
  const pending = data?.actions.filter((a) => a.status === "pending").length ?? 0;
  const replies = data?.replies.length ?? 0;
  const live = data?.profile.liveEnabled;
  const active = (href: string) => location === href || location.startsWith(href + "/");
  const adminVisible = adminAccess.isAuthReady && !adminAccess.isError && adminAccess.data?.isAdmin === true;
  const name = data?.profile.name || user?.firstName || user?.primaryEmailAddress?.emailAddress || "You";

  return (
    <div className="min-h-[100dvh] bg-background md:flex">
      <aside className="sticky top-0 hidden h-[100dvh] w-[226px] shrink-0 flex-col bg-sidebar text-sidebar-foreground md:flex">
        <Link href="/dashboard" aria-label="Introkind home" className="flex items-center px-3 pb-3 pt-4" data-testid="link-home">
          <BrandLogo inverse />
        </Link>
        <div className="px-6 pb-3 text-[9px] uppercase tracking-[.16em] text-sidebar-foreground/70">Your space</div>
        <nav className="flex-1 space-y-1 px-[18px]">
          {NAV.map((n) => {
            const c = n.count === "pending" ? pending : n.count === "replies" ? replies : 0;
            return (
              <Link
                key={n.href}
                href={n.href}
                data-testid={`link-nav-${n.label.toLowerCase()}`}
                aria-current={active(n.href) ? "page" : undefined}
                className={cn(
                  "group relative flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition-colors",
                  active(n.href) ? "bg-sidebar-accent text-sidebar-accent-foreground" : "text-sidebar-foreground/80 hover:bg-[#28534c] hover:text-white",
                )}
              >
                <n.icon className="h-4 w-4 transition-transform group-hover:scale-110" />
                <span className="flex-1">{n.label}</span>
                {c > 0 && <span className="rounded-full bg-sidebar-primary px-1.5 font-mono text-[10px] text-sidebar-primary-foreground">{c}</span>}
              </Link>
            );
          })}
          {adminVisible && (
            <Link
              href="/admin"
              aria-current={active("/admin") ? "page" : undefined}
              data-testid="link-nav-admin"
              className={cn(
                "group relative flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition-colors",
                active("/admin") ? "bg-sidebar-accent text-sidebar-accent-foreground" : "text-sidebar-foreground/80 hover:bg-[#28534c] hover:text-white",
              )}
            >
              <ShieldCheck className="h-4 w-4 transition-transform group-hover:scale-110" />
              <span className="flex-1">Owner report</span>
            </Link>
          )}
        </nav>
        <div className="m-[18px] border-t border-sidebar-border pt-5">
          <div className="flex items-center gap-2 text-xs">
            <span className={cn("h-2 w-2 rounded-full", live ? "comet-pulse bg-[hsl(158_50%_55%)]" : "bg-[hsl(40_70%_60%)]")} />
            <span data-testid="status-live-mode">{live ? "Live sending on" : "Live sending off"}</span>
          </div>
          <p className="mt-2 text-[11px] leading-relaxed text-sidebar-foreground/70">{data?.profile.mode === "auto" ? "Routine coordination, within your approved boundaries." : "Your voice. Your approval. Personal replies stay personal."}</p>
          <div className="mt-3 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="truncate text-sm text-[hsl(42_45%_94%)]" data-testid="text-username">{name}</div>
              <div className="truncate text-[11px] text-sidebar-foreground/50">{user?.primaryEmailAddress?.emailAddress}</div>
            </div>
            <button onClick={() => signOut({ redirectUrl: basePath || "/" })} className="rounded-md p-2 text-sidebar-foreground/80 transition hover:bg-sidebar-accent hover:text-sidebar-accent-foreground" title="Sign out" aria-label="Sign out" data-testid="button-signout">
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </aside>

      <header className="sticky top-0 z-30 border-b border-border bg-background/90 backdrop-blur md:hidden">
        <div className="flex items-center justify-between px-4 py-3">
          <Link href="/dashboard" aria-label="Introkind home" className="-ml-3 flex items-center">
            <BrandLogo />
          </Link>
          <button onClick={() => signOut({ redirectUrl: basePath || "/" })} className="rounded-md p-2 text-muted-foreground" aria-label="Sign out" data-testid="button-signout-mobile">
            <LogOut className="h-4 w-4" />
          </button>
        </div>
        <nav className="flex gap-1 overflow-x-auto px-3 pb-2">
          {NAV.map((n) => (
            <Link key={n.href} href={n.href} aria-current={active(n.href) ? "page" : undefined} className={cn("flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-xs", active(n.href) ? "bg-primary text-primary-foreground" : "text-muted-foreground")}>
              <n.icon className="h-3.5 w-3.5" />
              {n.label}
            </Link>
          ))}
          {adminVisible && (
            <Link href="/admin" aria-current={active("/admin") ? "page" : undefined} data-testid="link-nav-admin-mobile" className={cn("flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-xs", active("/admin") ? "bg-primary text-primary-foreground" : "text-muted-foreground")}>
              <ShieldCheck className="h-3.5 w-3.5" />
              Owner report
            </Link>
          )}
        </nav>
      </header>

      <main className="min-w-0 flex-1">
        <div className="hidden h-[70px] items-center justify-between gap-4 border-b border-border px-10 md:flex">
          <span className="text-[10px] uppercase tracking-[.11em] text-muted-foreground">Your relationships, thoughtfully tended</span>
          <Link href="/settings" className="flex min-w-0 items-center gap-3 text-xs" data-testid="link-account"><span className="max-w-48 truncate">{name}</span><span className="grid h-8 w-8 place-items-center rounded-full bg-secondary font-display">{name.trim().slice(0, 1).toUpperCase()}</span></Link>
        </div>
        <div key={location} className="mx-auto max-w-6xl px-4 py-8 md:px-10 md:py-12">{children}</div>
      </main>
    </div>
  );
}
