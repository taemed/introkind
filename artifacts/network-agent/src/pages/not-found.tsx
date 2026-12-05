import { Link } from "wouter";
import { Compass } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return <main className="grid min-h-[100dvh] place-items-center bg-background px-5">
    <div className="max-w-lg rounded-3xl border border-border bg-card p-9 text-center">
      <div className="mb-8 font-display text-3xl text-primary">Introkind</div>
      <Compass className="mx-auto mb-5 h-8 w-8 text-primary" />
      <p className="text-xs uppercase tracking-widest text-muted-foreground">404 · Page not found</p>
      <h1 className="mt-3 font-display text-4xl">Let's find your way back.</h1>
      <p className="mt-4 text-sm leading-relaxed text-muted-foreground">This page may have moved, or the link isn't quite right. Your conversations are still in your workspace.</p>
      <Button className="mt-7" asChild><Link href="/" data-testid="link-not-found-home">Back to Introkind</Link></Button>
    </div>
  </main>;
}
