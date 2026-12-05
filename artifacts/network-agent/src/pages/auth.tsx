import type { ReactNode } from "react";
import { SignIn, SignUp } from "@clerk/react";
import { Link } from "wouter";
import { OrbitMark } from "@/components/bits";
import { basePath } from "@/lib/orbit";

function Frame({ children, quote }: { children: ReactNode; quote: string }) {
  return (
    <div className="grid min-h-[100dvh] md:grid-cols-[1fr_1.1fr]">
      <div className="star-field relative hidden flex-col justify-between overflow-hidden bg-sidebar p-10 text-sidebar-foreground md:flex">
        <Link href="/" className="flex items-center gap-2 text-[hsl(42_45%_94%)]"><OrbitMark /><span className="font-display text-3xl">Introkind</span></Link>
        <div className="absolute -right-32 top-1/3 h-[420px] w-[420px] rounded-full border border-sidebar-border" />
        <p className="relative max-w-sm font-display text-4xl leading-tight text-[hsl(42_45%_94%)]">{quote}</p>
        <p className="relative text-xs text-sidebar-foreground/50">Your workspace starts empty. No contacts are invented.</p>
      </div>
      <div className="flex min-w-0 flex-col items-center justify-center gap-7 px-4 py-10"><Link href="/" className="font-display text-3xl text-primary md:hidden" data-testid="link-auth-home">Introkind</Link>{children}</div>
    </div>
  );
}

export function SignInPage() {
  return <Frame quote="Pick up where your conversations left off."><SignIn routing="path" path={`${basePath}/sign-in`} signUpUrl={`${basePath}/sign-up`} /></Frame>;
}
export function SignUpPage() {
  return <Frame quote="Start with a goal. Introkind handles the legwork, you keep the voice."><SignUp routing="path" path={`${basePath}/sign-up`} signInUrl={`${basePath}/sign-in`} /></Frame>;
}
