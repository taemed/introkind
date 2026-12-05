import { Link } from "wouter";
import { ArrowRight, Eye, ShieldCheck, Hand, Compass, MessageSquareReply } from "lucide-react";
import { useGetPreview } from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { StatusPill, Avatar, ErrorPanel } from "@/components/bits";
import { BrandLogo } from "@/components/brand-logo";
import { ago, KIND_LABEL } from "@/lib/orbit";
import { FREE_PLAN } from "@/lib/free-plan";

export default function Landing() {
  const { data, isLoading, error, refetch } = useGetPreview();

  return (
    <div className="min-h-[100dvh] bg-background">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-5 py-6">
        <Link href="/" aria-label="Introkind home" className="-ml-3 shrink-0"><BrandLogo compact /></Link>
        <div className="flex gap-2">
          <Button variant="ghost" asChild><Link href="/sign-in" data-testid="link-signin">Sign in</Link></Button>
          <Button asChild><Link href="/sign-up" data-testid="link-signup">Start free</Link></Button>
        </div>
      </header>

      <section className="mx-auto grid max-w-6xl gap-10 px-5 pb-16 pt-10 md:grid-cols-[1.1fr_1fr] md:pt-16">
        <div className="rise">
          <div className="mb-5 font-mono text-[11px] uppercase tracking-[0.22em] text-comet">go to market for individuals</div>
          <h1 className="font-display text-5xl leading-[0.95] sm:text-6xl md:text-[88px]">
            Networking,<br /><em className="text-comet">on autopilot.</em>
            <span className="mt-5 block text-2xl leading-tight tracking-[-0.02em] sm:text-3xl md:text-[36px]">You just take the calls.</span>
          </h1>
          <p className="mt-6 max-w-lg text-lg leading-relaxed text-muted-foreground">
            Tell Introkind what you're after: an internship, a seed round, ten design partners. It drafts a plan, finds the few people worth writing to, and follows the approval mode you choose.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Button size="lg" asChild><Link href="/sign-up" data-testid="button-hero-start">Set your first goal <ArrowRight className="ml-2 h-4 w-4" /></Link></Button>
            <Button size="lg" variant="outline" asChild><a href="#example" data-testid="link-example">See an example</a></Button>
          </div>
          <p className="mt-3 text-sm text-muted-foreground">Free early access · No card required · Paid plans coming soon</p>
        </div>
        <div className="rise relative flex flex-col justify-center overflow-hidden rounded-[24px] border border-border bg-[#e8f0e5] p-8 md:p-10">
          <div className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full border border-primary/15 shadow-[0_0_0_28px_#176b5908,0_0_0_58px_#176b5905]" />
          <div className="text-[10px] font-semibold uppercase tracking-[.16em] text-primary">Your personal networking concierge</div>
          <h2 className="relative mt-6 font-display text-4xl leading-tight">You bring the intention.<br /><em>We'll mind the details.</em></h2>
          <p className="mt-5 text-sm leading-relaxed text-muted-foreground">From finding the right person to preparing for a meaningful conversation, with your goals and boundaries at the centre.</p>
          <div className="mt-7 space-y-4 border-t border-primary/15 pt-6 text-sm">
            <div className="flex items-center gap-3"><Compass className="h-4 w-4 text-primary" />A reason behind every introduction</div>
            <div className="flex items-center gap-3"><MessageSquareReply className="h-4 w-4 text-primary" />Your voice, never invented details</div>
            <div className="flex items-center gap-3"><ShieldCheck className="h-4 w-4 text-primary" />Your approval and sending boundaries</div>
          </div>
        </div>
      </section>

      <section className="border-y border-border bg-card/60">
        <div className="mx-auto grid max-w-6xl gap-px px-5 md:grid-cols-4">
          {[
            [Compass, "Goal first", "Every outreach traces back to something you're trying to make happen."],
            [Eye, "Researched, not scraped", "Each person comes with a reason they're worth your time."],
            [Hand, "You approve", "Manual by default. Auto only inside goals you've approved."],
            [ShieldCheck, "No passwords", "LinkedIn runs in your own browser. Introkind never sees your credentials."],
          ].map(([Icon, t, b], i) => {
            const I = Icon as typeof Eye;
            return (
              <div key={i} className="py-8 md:px-6">
                <I className="mb-3 h-5 w-5 text-comet" />
                <div className="font-display text-2xl">{t as string}</div>
                <p className="mt-1 text-sm text-muted-foreground">{b as string}</p>
              </div>
            );
          })}
        </div>
      </section>

      <section id="example" className="mx-auto max-w-6xl px-5 py-20">
        <div className="mb-8 flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
          <div>
            <div className="mb-3 inline-flex items-center gap-2 rounded-full border-2 border-dashed border-comet bg-comet/10 px-3 py-1 font-mono text-[11px] uppercase tracking-[0.18em] text-comet" data-testid="label-example-workspace">
              Example workspace · fictional, read-only
            </div>
            <h2 className="font-display text-5xl">What a week with Introkind looks like</h2>
            <p className="mt-2 max-w-xl text-muted-foreground">Everyone here is made up. Your account starts empty and only ever contains people you or your goals add.</p>
          </div>
          <Button asChild><Link href="/sign-up">Start your own workspace</Link></Button>
        </div>

        {isLoading && <div className="grid gap-4 md:grid-cols-3"><Skeleton className="h-64" /><Skeleton className="h-64" /><Skeleton className="h-64" /></div>}
        {error && <ErrorPanel error={error} onRetry={() => refetch()} title="The example couldn't load" />}
        {data && (
          <div className="relative rounded-3xl border-2 border-dashed border-comet/40 p-3 md:p-5">
            <div className="grid gap-4 md:grid-cols-[1fr_1.2fr]">
              <div className="space-y-4">
                <div className="grid grid-cols-3 gap-2">
                  {[["People", data.stats.contacts], ["Replies", data.stats.replies], ["Meetings", data.stats.meetings]].map(([l, n]) => (
                    <div key={l as string} className="rounded-xl bg-card p-4">
                      <div className="font-display text-4xl">{n}</div>
                      <div className="text-xs text-muted-foreground">{l}</div>
                    </div>
                  ))}
                </div>
                {data.campaigns.slice(0, 3).map((c) => (
                  <div key={c.id} className="rounded-xl bg-card p-4">
                    <div className="flex items-center justify-between gap-2"><div className="font-medium">{c.title}</div><StatusPill status={c.status} /></div>
                    <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">{c.goal}</p>
                  </div>
                ))}
                {data.contacts.slice(0, 4).map((p) => (
                  <div key={p.id} className="flex items-center gap-3 rounded-xl bg-card p-3">
                    <Avatar name={p.name} />
                    <div className="min-w-0"><div className="truncate text-sm font-medium">{p.name}</div><div className="truncate text-xs text-muted-foreground">{p.role} · {p.company}</div></div>
                  </div>
                ))}
              </div>
              <div className="space-y-4">
                {data.actions.slice(0, 3).map((a) => (
                  <div key={a.id} className="rounded-xl bg-card p-5">
                    <div className="mb-2 flex items-center justify-between gap-2">
                      <div className="text-sm"><span className="font-medium">{a.contactName}</span> <span className="text-muted-foreground">· {KIND_LABEL[a.kind] ?? a.kind}</span></div>
                      <StatusPill status={a.status} />
                    </div>
                    <p className="line-clamp-4 whitespace-pre-wrap text-sm leading-relaxed">{a.body}</p>
                  </div>
                ))}
                {data.replies.slice(0, 2).map((r) => (
                  <div key={r.id} className="rounded-xl border-l-4 border-sage bg-card p-5">
                    <div className="mb-1 flex items-center gap-2 text-sm"><MessageSquareReply className="h-4 w-4 text-sage" /><span className="font-medium">{r.contactName}</span><span className="text-muted-foreground">{ago(r.createdAt)}</span></div>
                    <p className="line-clamp-3 text-sm">{r.body}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </section>

      <section id="pricing" className="mx-auto max-w-6xl px-5 pb-20" aria-labelledby="pricing-title">
        <div className="mb-8">
          <p className="font-mono text-[11px] uppercase tracking-[.18em] text-comet">Early access</p>
          <h2 id="pricing-title" className="mt-3 font-display text-5xl">Start with a little help. For free.</h2>
          <p className="mt-3 text-muted-foreground">Build your profile, set a goal and try your personal networking concierge. No card required.</p>
        </div>
        <div className="grid gap-5 md:grid-cols-2">
          <div className="rounded-3xl border-2 border-primary/30 bg-card p-7" data-testid="card-free-plan">
            <p className="text-sm font-medium text-comet">Free early access</p>
            <p className="mt-3 font-display text-5xl">$0</p>
            <ul className="mt-6 space-y-3 text-sm text-muted-foreground">
              <li>Up to {FREE_PLAN.goals} saved goals</li>
              <li>Up to {FREE_PLAN.dailyLiveActions} live actions per day, shared across goals and channels</li>
              <li>Daily AI and tool allowances, with usage shown in your workspace</li>
              <li>Manual approvals or Auto within your approved boundaries</li>
            </ul>
            <p className="mt-4 text-xs text-muted-foreground">Daily live actions include follow-ups and calendar invitations. Channel setup, permissions and exact first-send approval still apply. Some integrations are experimental.</p>
            <Button className="mt-6" asChild><Link href="/sign-up" data-testid="button-start-free">Create a free account <ArrowRight className="ml-2 h-4 w-4" /></Link></Button>
          </div>
          <div className="rounded-3xl border border-border bg-secondary/40 p-7" data-testid="card-paid-coming-soon">
            <p className="text-sm font-medium text-comet">Paid plans</p>
            <h3 className="mt-3 font-display text-4xl">Coming soon</h3>
            <p className="mt-5 max-w-md text-sm leading-relaxed text-muted-foreground">More room for your next chapter. Higher usage limits are on the way; pricing and availability will be announced later.</p>
            <p className="mt-5 text-sm text-muted-foreground">No payment details, subscriptions or automatic charges during free early access.</p>
          </div>
        </div>
      </section>

      <section className="star-field bg-sidebar py-20 text-sidebar-foreground">
        <div className="mx-auto max-w-3xl px-5 text-center">
          <h2 className="font-display text-5xl text-[hsl(42_45%_94%)]">Ten good conversations beat a thousand cold emails.</h2>
          <p className="mt-4 text-sidebar-foreground/80">For interviews, finding collaborators, or your next chapter. Start with the relationships that matter to you.</p>
          <Button size="lg" className="mt-8 bg-comet text-white hover:bg-comet/90" asChild><Link href="/sign-up">Create your workspace</Link></Button>
        </div>
      </section>
      <footer className="mx-auto max-w-6xl px-5 py-8 text-xs text-muted-foreground">Introkind · Nothing is sent without your goal, your rules, and, in manual mode, your click.</footer>
    </div>
  );
}
