/** Foreground app visits only. Queue workers and workspace polling never call this. */
export interface ProductActivity {
  firstVisitAt: string;
  lastVisitAt: string;
  days: string[];
}

export function recordForegroundVisit(
  state: { productActivity?: ProductActivity },
  at = new Date(),
): void {
  const timestamp = at.toISOString();
  const previous = state.productActivity;
  const latest = new Date(Math.max(at.getTime(), Date.parse(previous?.lastVisitAt || "") || 0));
  const today = latest.toISOString().slice(0, 10);
  const oldest = new Date(Date.UTC(latest.getUTCFullYear(), latest.getUTCMonth(), latest.getUTCDate()) - 89 * 86400000)
    .toISOString().slice(0, 10);
  state.productActivity = {
    firstVisitAt: previous?.firstVisitAt && previous.firstVisitAt < timestamp ? previous.firstVisitAt : timestamp,
    lastVisitAt: latest.toISOString(),
    days: [...new Set([...(previous?.days || []), timestamp.slice(0, 10)])]
      .filter(day => /^\d{4}-\d{2}-\d{2}$/.test(day) && day >= oldest && day <= today)
      .sort(),
  };
}
