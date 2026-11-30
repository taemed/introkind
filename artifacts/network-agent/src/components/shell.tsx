import type { ReactNode } from "react";
import { Link, useLocation } from "wouter";
import { useClerk, useUser } from "@clerk/react";
import { LayoutDashboard, Target, Users, Inbox, CheckSquare, Plug, Settings, LogOut } from "lucide-react";
import { OrbitMark } from "@/components/bits";
import { basePath, useWorkspace } from "@/lib/orbit";
import { cn } from "@/lib/utils";

const NAV = [
  { href: "/dashboard", label: "Overview", icon: LayoutDashboard },
  { href: "/campaigns", label: "Goals", icon: Target },
  { href: "/people", label: "People", icon: Users },
  { href: "/approvals", label: "Approvals", icon: CheckSquare, count: "pending" as const },
  { href: "/inbox", label: "Inbox", icon: Inbox, count: "replies" as const },
  { href: "/connections", label: "Connections", icon: Plug },
  { href: "/settings", label: "Settings", icon: Settings },
];

export function Shell({ children }: { children: ReactNode }) {
  const [location] = useLocation();
  const { data } = useWorkspace();
  const { user } = useUser();
  const { signOut } = useClerk();
  const pending = data?.actions.filter((a) => a.status === "pending").length ?? 0;
  const replies = data?.replies.length ?? 0;
  const live = data?.profile.liveEnabled;
  const active = (href: string) => location === href || location.startsWith(href + "/");
  const name = data?.profile.name || user?.firstName || user?.primaryEmailAddress?.emailAddress || "You";

  return (
    <div className="min-h-[100dvh] bg-background md:flex">
      <aside className="star-field sticky top-0 hidden h-[100dvh] w-64 shrink-0 flex-col bg-sidebar text-sidebar-foreground md:flex">
        <Link href="/dashboard" className="flex items-center gap-2.5 px-6 pb-6 pt-7 text-[hsl(42_45%_94%)]" data-testid="link-home">
          <OrbitMark className="h-8 w-8" />
          <span className="font-display text-[28px] leading-none">Orbit</span>
        </Link>
        <nav className="flex-1 space-y-0.5 px-3">
          {NAV.map((n) => {
            const c = n.count === "pending" ? pending : n.count === "replies" ? replies : 0;
            return (
              <Link
                key={n.href}
                href={n.href}
                data-testid={`link-nav-${n.label.toLowerCase()}`}
                className={cn(
                  "group relative flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition-colors",
                  active(n.href) ? "bg-sidebar-accent text-sidebar-accent-foreground" : "text-sidebar-foreground/70 hover:bg-sidebar-accent/60 hover:text-sidebar-accent-foreground",
                )}
              >
                {active(n.href) && <span className="absolute left-0 top-1/2 h-5 w-[3px] -translate-y-1/2 rounded-full bg-sidebar-primary" />}
                <n.icon className="h-4 w-4 transition-transform group-hover:scale-110" />
                <span className="flex-1">{n.label}</span>
                {c > 0 && <span className="rounded-full bg-sidebar-primary px-1.5 font-mono text-[10px] text-sidebar-primary-foreground">{c}</span>}
              </Link>
            );
          })}
        </nav>
        <div className="m-3 rounded-xl border border-sidebar-border bg-sidebar-accent/40 p-3">
          <div className="flex items-center gap-2 text-xs">
            <span className={cn("h-2 w-2 rounded-full", live ? "comet-pulse bg-[hsl(158_50%_55%)]" : "bg-[hsl(40_70%_60%)]")} />
            <span data-testid="status-live-mode">{live ? "Live sending on" : "Live sending off"}</span>
          </div>
          <div className="mt-3 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="truncate text-sm text-[hsl(42_45%_94%)]" data-testid="text-username">{name}</div>
              <div className="truncate text-[11px] text-sidebar-foreground/50">{user?.primaryEmailAddress?.emailAddress}</div>
            </div>
            <button onClick={() => signOut({ redirectUrl: basePath || "/" })} className="rounded-md p-2 text-sidebar-foreground/60 transition hover:bg-sidebar-accent hover:text-sidebar-accent-foreground" title="Sign out" data-testid="button-signout">
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </aside>

      <header className="sticky top-0 z-30 border-b border-border bg-background/90 backdrop-blur md:hidden">
        <div className="flex items-center justify-between px-4 py-3">
          <Link href="/dashboard" className="flex items-center gap-2 text-primary">
            <OrbitMark className="h-7 w-7" />
            <span className="font-display text-2xl">Orbit</span>
          </Link>
          <button onClick={() => signOut({ redirectUrl: basePath || "/" })} className="rounded-md p-2 text-muted-foreground" data-testid="button-signout-mobile">
            <LogOut className="h-4 w-4" />
          </button>
        </div>
        <nav className="flex gap-1 overflow-x-auto px-3 pb-2">
          {NAV.map((n) => (
            <Link key={n.href} href={n.href} className={cn("flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-xs", active(n.href) ? "bg-primary text-primary-foreground" : "text-muted-foreground")}>
              <n.icon className="h-3.5 w-3.5" />
              {n.label}
            </Link>
          ))}
        </nav>
      </header>

      <main className="min-w-0 flex-1">
        <div key={location} className="mx-auto max-w-6xl px-4 py-8 md:px-10 md:py-12">{children}</div>
      </main>
    </div>
  );
}
