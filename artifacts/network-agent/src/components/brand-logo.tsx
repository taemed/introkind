import { cn } from "@/lib/utils";

/** Approved outlined lockup, with half a symbol's height of clear space. */
export function BrandLogo({ inverse = false, compact = false }: { inverse?: boolean; compact?: boolean }) {
  const base = import.meta.env.BASE_URL;
  return (
    <span className="inline-flex shrink-0 items-center p-3">
      <img
        src={`${base}brand/introkind-lockup-${inverse ? "inverse" : "primary"}.svg`}
        alt="Introkind"
        width="1096"
        height="189"
        className={cn("h-6 w-auto max-w-none", compact && "hidden sm:block", !inverse && "dark:hidden")}
      />
      {!inverse && <img src={`${base}brand/introkind-lockup-inverse.svg`} alt="Introkind" width="1096" height="189" className={cn("hidden h-6 w-auto max-w-none dark:block", compact && "dark:hidden sm:dark:block")} />}
      {compact && <img src={`${base}logo.svg`} alt="Introkind" width="512" height="512" className="h-6 w-6 sm:hidden" />}
    </span>
  );
}
