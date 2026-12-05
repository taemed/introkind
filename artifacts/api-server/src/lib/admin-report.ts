import type { ProductActivity } from "./orbit/product-activity";

/** Deliberately contains no OAuth tokens, credentials, messages, documents or goals' text. */
export interface AccountRecord {
  id: string;
  firstName: string | null;
  lastName: string | null;
  primaryEmailAddressId: string | null;
  emailAddresses: { id: string; emailAddress: string; verification: { status: string } | null }[];
  createdAt: number;
  lastSignInAt: number | null;
  banned?: boolean;
  locked?: boolean;
}

export interface WorkspaceMetrics {
  user_id: string;
  name: string | null;
  onboarding_complete: boolean;
  companion_paired: boolean;
  google_connected: boolean;
  goals_count: number;
  confirmed_outreach_count: number | string;
  product_activity: ProductActivity | null;
}

export function isOwnerAccount(account: AccountRecord, configuredEmails: string): boolean {
  if (account.banned || account.locked) return false;
  const allowed = configuredEmails.split(",").map(email => email.trim().toLowerCase()).filter(Boolean);
  const primary = account.emailAddresses.find(email => email.id === account.primaryEmailAddressId);
  return !!primary && primary.verification?.status === "verified" && allowed.includes(primary.emailAddress.toLowerCase());
}

export function buildAdminReport(
  accounts: AccountRecord[],
  workspaces: WorkspaceMetrics[],
  periodDays: number,
  environment: "development" | "production",
  at = new Date(),
) {
  const today = at.toISOString().slice(0, 10);
  const start = new Date(Date.UTC(at.getUTCFullYear(), at.getUTCMonth(), at.getUTCDate()) - (periodDays - 1) * 86400000);
  const periodStart = start.toISOString();
  const startDay = periodStart.slice(0, 10);
  const rows = new Map(workspaces.map(row => [row.user_id, row]));
  const days = Array.from({ length: periodDays }, (_, i) => ({
    date: new Date(start.getTime() + i * 86400000).toISOString().slice(0, 10),
    signups: 0,
    activeUsers: 0,
  }));
  const byDay = new Map(days.map(day => [day.date, day]));
  const trackingDates: string[] = [];
  const users = accounts.map(account => {
    const row = rows.get(account.id);
    const visits = row?.product_activity;
    if (visits?.firstVisitAt) trackingDates.push(visits.firstVisitAt);
    const observedDays = [...new Set(visits?.days || [])].filter(day => day >= startDay && day <= today);
    for (const day of observedDays) {
      const entry = byDay.get(day);
      if (entry) entry.activeUsers++;
    }
    const createdAt = new Date(account.createdAt).toISOString();
    const signup = byDay.get(createdAt.slice(0, 10));
    if (signup) signup.signups++;
    const primary = account.emailAddresses.find(email => email.id === account.primaryEmailAddressId);
    const lastObservedDay = observedDays.sort().at(-1);
    return {
      id: account.id,
      name: row?.name || [account.firstName, account.lastName].filter(Boolean).join(" "),
      email: primary?.emailAddress || "",
      createdAt,
      lastSignInAt: account.lastSignInAt ? new Date(account.lastSignInAt).toISOString() : null,
      lastAppVisitAt: visits?.lastVisitAt || null,
      onboardingComplete: row?.onboarding_complete === true,
      companionPaired: row?.companion_paired === true,
      googleConnected: row?.google_connected === true,
      goalsCount: Number(row?.goals_count || 0),
      confirmedOutreachCount: Number(row?.confirmed_outreach_count || 0),
      activeInPeriod: observedDays.length > 0,
      returningInPeriod: !!lastObservedDay && !!visits?.firstVisitAt && visits.firstVisitAt.slice(0, 10) < lastObservedDay,
    };
  }).sort((a, b) => b.createdAt.localeCompare(a.createdAt) || a.id.localeCompare(b.id));
  const count = (predicate: (user: typeof users[number]) => boolean) => users.filter(predicate).length;
  return {
    generatedAt: at.toISOString(), environment, periodDays, periodStart, timezone: "UTC",
    usersTotal: users.length,
    newUsers: count(user => user.createdAt >= periodStart),
    onboardedUsers: count(user => user.onboardingComplete),
    companionPairedUsers: count(user => user.companionPaired),
    googleConnectedUsers: count(user => user.googleConnected),
    usersWithGoals: count(user => user.goalsCount > 0),
    usersWithOutreach: count(user => user.confirmedOutreachCount > 0),
    activeUsers: count(user => user.activeInPeriod),
    returningUsers: count(user => user.returningInPeriod),
    trackingStartedAt: trackingDates.sort()[0] || null,
    days, users,
    definitions: [
      "Accounts and signup dates come from this environment's current Clerk accounts, including people who have not opened a workspace. Deleted accounts are excluded.",
      "Onboarding and connection figures describe current account/workspace state. Companion paired does not prove a current LinkedIn login or a successful profile import; Google connected does not prove that authorization is still valid.",
      "Goals and outreach describe records still retained in each workspace. Outreach counts only confirmed sent email, LinkedIn or Instagram actions, never drafts, queued, failed, uncertain actions or calendar invitations.",
      "Active users are distinct signed-in accounts with a foreground app visit in the selected UTC period. Agent work, companion polling and workspace refreshes do not record visits.",
      "Returning users visited in this period on a UTC date later than their first tracked visit. Visit tracking starts with this release, retains 90 days of daily presence, and cannot reconstruct earlier activity.",
      "Only new signups, activity, returning users and the daily history use the selected period. Onboarding, connections, goals and outreach are current-state totals across all listed accounts.",
    ],
  };
}
