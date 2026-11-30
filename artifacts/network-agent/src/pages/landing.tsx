import { Link } from "wouter";
import { ArrowRight, Eye, ShieldCheck, Hand, Compass, MessageSquareReply } from "lucide-react";
import { useGetPreview } from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { OrbitMark, StatusPill, Avatar, ErrorPanel } from "@/components/bits";
import { ago, KIND_LABEL } from "@/lib/orbit";

export default function Landing() {
  const { data, isLoading, error, refetch } = useGetPreview();

  return (
    <div className="min-h-[100dvh] bg-background">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-5 py-6">
        <div className="flex items-center gap-2 text-primary">
          <OrbitMark className="h-8 w-8" />
          <span className="font-display text-3xl">Orbit</span>
        </div>
        <div className="flex gap-2">
          <Button variant="ghost" asChild><Link href="/sign-in" data-testid="link-signin">Sign in</Link></Button>
          <Button asChild><Link href="/sign-up" data-testid="link-signup">Get started</Link></Button>
        </div>
      </header>

      <section className="mx-auto grid max-w-6xl gap-10 px-5 pb-16 pt-10 md:grid-cols-[1.1fr_1fr] md:pt-16">
        <div className="rise">
          <div className="mb-5 font-mono text-[11px] uppercase tracking-[0.22em] text-comet">A networking agent with manners</div>
          <h1 className="font-display text-6xl leading-[0.95] md:text-[88px]">
            Fewer messages.<br /><em className="text-comet">Better</em> conversations.
          </h1>
          <p className="mt-6 max-w-lg text-lg leading-relaxed text-muted-foreground">
            Tell Orbit what you're after: an internship, a seed round, ten design partners. It drafts a plan, finds the few people worth writing to, and follows the approval mode you choose.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Button size="lg" asChild><Link href="/sign-up" data-testid="button-hero-start">Set your first goal <ArrowRight className="ml-2 h-4 w-4" /></Link></Button>
            <Button size="lg" variant="outline" asChild><a href="#example" data-testid="link-example">See an example</a></Button>
          </div>
        </div>
        <div className="relative hidden items-center justify-center md:flex">
          <div className="absolute h-[420px] w-[420px] rounded-full border border-border" />
          <div className="absolute h-[300px] w-[300px] rounded-full border border-border" />
          <div className="absolute h-[180px] w-[180px] rounded-full border border-comet/40" />
          <div className="orbit-spin absolute h-[420px] w-[420px]"><span className="absolute left-1/2 top-0 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full bg-comet" /></div>
          <div className="orbit-spin absolute h-[300px] w-[300px]" style={{ animationDuration: "9s", animationDirection: "reverse" }}><span className="absolute bottom-0 left-1/2 h-2.5 w-2.5 -translate-x-1/2 translate-y-1/2 rounded-full bg-sage" /></div>
          <div className="flex h-24 w-24 items-center justify-center rounded-full bg-primary font-display text-2xl text-primary-foreground">You</div>
        </div>
      </section>

      <section className="border-y border-border bg-card/60">
        <div className="mx-auto grid max-w-6xl gap-px px-5 md:grid-cols-4">
          {[
            [Compass, "Goal first", "Every outreach traces back to something you're trying to make happen."],
            [Eye, "Researched, not scraped", "Each person comes with a reason they're worth your time."],
            [Hand, "You approve", "Manual by default. Auto only inside goals you've approved."],
            [ShieldCheck, "No passwords", "LinkedIn runs in your own browser. Orbit never sees your credentials."],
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
            <h2 className="font-display text-5xl">What a week in Orbit looks like</h2>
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

      <section className="star-field bg-sidebar py-20 text-sidebar-foreground">
        <div className="mx-auto max-w-3xl px-5 text-center">
          <h2 className="font-display text-5xl text-[hsl(42_45%_94%)]">Ten good conversations beat a thousand cold emails.</h2>
          <p className="mt-4 text-sidebar-foreground/70">Students use it for interviews. Founders use it for rounds. Same product, different orbit.</p>
          <Button size="lg" className="mt-8 bg-comet text-white hover:bg-comet/90" asChild><Link href="/sign-up">Create your workspace</Link></Button>
        </div>
      </section>
      <footer className="mx-auto max-w-6xl px-5 py-8 text-xs text-muted-foreground">Orbit · Nothing is sent without your goal, your rules, and, in manual mode, your click.</footer>
    </div>
  );
}
