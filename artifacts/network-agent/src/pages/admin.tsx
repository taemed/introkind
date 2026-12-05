import { useEffect, useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  Activity,
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  CircleHelp,
  Clock3,
  Database,
  Search,
  ShieldCheck,
  UsersRound,
  RefreshCw,
} from "lucide-react";
import {
  getGetAdminOverviewQueryKey,
  useGetAdminOverview,
} from "@workspace/api-client-react";
import type { AdminOverview, AdminUser } from "@workspace/api-client-react";
import { Shell } from "@/components/shell";
import { cn } from "@/lib/utils";
import { errMsg } from "@/lib/orbit";
import { useAdminAccess } from "@/lib/admin-access";
import "@/pages/admin.css";

type Period = 7 | 30 | 90;
type UserFilter = "all" | "active" | "returning" | "onboarded" | "companion" | "google" | "goals" | "outreach";

const PAGE_SIZE = 10;
const FILTERS: { value: UserFilter; label: string }[] = [
  { value: "all", label: "All accounts" },
  { value: "active", label: "Active in period" },
  { value: "returning", label: "Returning" },
  { value: "onboarded", label: "Onboarded" },
  { value: "companion", label: "Companion paired" },
  { value: "google", label: "Google connected" },
  { value: "goals", label: "Has goals" },
  { value: "outreach", label: "Sent outreach" },
];

function formatDate(value: string | null, options?: Intl.DateTimeFormatOptions) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("en", options ?? { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" }).format(date);
}

function formatMoment(value: string | null) {
  if (!value) return "Not recorded";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("en", { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit", timeZone: "UTC" }).format(date) + " UTC";
}

function Metric({ label, value, detail, icon: Icon, tone = "mint" }: {
  label: string;
  value: number | string;
  detail: string;
  icon: typeof UsersRound;
  tone?: "mint" | "gold" | "coral" | "ink";
}) {
  return (
    <article className="admin-metric">
      <div className={cn("admin-metric-icon", `admin-tone-${tone}`)}><Icon aria-hidden="true" /></div>
      <p className="admin-metric-label">{label}</p>
      <div className="admin-metric-value">{value}</div>
      <p className="admin-metric-detail">{detail}</p>
    </article>
  );
}

function Status({ value, label }: { value: boolean; label: string }) {
  return (
    <span className={cn("admin-status", value ? "is-yes" : "is-no")}>
      {value ? <Check aria-hidden="true" /> : <span className="admin-status-dash" aria-hidden="true">—</span>}
      <span className="sr-only">{label}: </span>{value ? "Yes" : "No"}
    </span>
  );
}

function LoadingReport() {
  return (
    <div className="admin-loading" aria-label="Loading the owner report" role="status">
      <div className="admin-skeleton admin-skeleton-heading" />
      <div className="admin-metrics-grid">{[1, 2, 3, 4].map((item) => <div className="admin-skeleton admin-skeleton-card" key={item} />)}</div>
      <div className="admin-skeleton admin-skeleton-panel" />
      <span className="sr-only">Loading signup and adoption data…</span>
    </div>
  );
}

function ErrorPanel({ onRetry, title = "Report unavailable", detail = "The report could not be loaded right now." }: { onRetry: () => void; title?: string; detail?: string }) {
  return (
    <div className="admin-state-panel" role="alert">
      <div className="admin-state-icon"><Activity aria-hidden="true" /></div>
      <div>
        <h2>{title}</h2>
        <p>{detail}</p>
      </div>
      <button type="button" className="admin-button admin-button-primary" onClick={onRetry} data-testid="button-admin-retry">
        <RefreshCw aria-hidden="true" /> Try again
      </button>
    </div>
  );
}

function matchesFilter(user: AdminUser, filter: UserFilter) {
  switch (filter) {
    case "active": return user.activeInPeriod;
    case "returning": return user.returningInPeriod;
    case "onboarded": return user.onboardingComplete;
    case "companion": return user.companionPaired;
    case "google": return user.googleConnected;
    case "goals": return user.goalsCount > 0;
    case "outreach": return user.confirmedOutreachCount > 0;
    default: return true;
  }
}

export function ReportContent({ report, period, onPeriodChange, onRefresh, refreshing }: {
  report: AdminOverview;
  period: Period;
  onPeriodChange: (days: Period) => void;
  onRefresh: () => void;
  refreshing: boolean;
}) {
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<UserFilter>("all");
  const [page, setPage] = useState(1);
  const rate = (count: number) => report.usersTotal
    ? `${new Intl.NumberFormat("en", { style: "percent", maximumFractionDigits: 2 }).format(count / report.usersTotal)} of accounts`
    : "No accounts yet";

  const filteredUsers = useMemo(() => {
    const query = search.trim().toLowerCase();
    return report.users.filter((user) => matchesFilter(user, filter) &&
      (!query || user.name.toLowerCase().includes(query) || user.email.toLowerCase().includes(query)));
  }, [filter, report.users, search]);
  const pageCount = Math.max(1, Math.ceil(filteredUsers.length / PAGE_SIZE));
  const visibleUsers = filteredUsers.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  useEffect(() => setPage(1), [search, filter, period]);
  useEffect(() => { if (page > pageCount) setPage(pageCount); }, [page, pageCount]);

  return (
    <div className="admin-report">
      <header className="admin-page-header">
        <div>
          <div className="admin-eyebrow"><ShieldCheck aria-hidden="true" /> Owner report</div>
          <h1>Early traction, <em>without the noise.</em></h1>
          <p className="admin-lede">A grounded view of who joined, who is returning, and what they have started using.</p>
        </div>
        <div className="admin-header-actions">
          <span className={cn("admin-environment", report.environment === "production" ? "production" : "development")}>
            <span aria-hidden="true" /> {report.environment}
          </span>
          <button className="admin-button admin-button-quiet" type="button" onClick={onRefresh} disabled={refreshing} data-testid="button-admin-refresh">
            <RefreshCw aria-hidden="true" className={refreshing ? "admin-refreshing" : ""} /> Refresh
          </button>
        </div>
      </header>

      <section className="admin-period-bar" aria-label="Report period">
        <div className="admin-period-intro"><CalendarDays aria-hidden="true" /><span>Activity window</span><strong>{formatDate(report.periodStart)} – today</strong><small>UTC</small></div>
        <div className="admin-period-options" role="group" aria-label="Choose activity period">
          {([7, 30, 90] as const).map((days) => (
            <button key={days} type="button" aria-pressed={period === days} onClick={() => onPeriodChange(days)} className={cn("admin-period-button", period === days && "selected")} data-testid={`button-period-${days}`}>
              {days} days
            </button>
          ))}
        </div>
      </section>

      <section aria-labelledby="admin-signups-title">
        <div className="admin-section-heading">
          <div><p className="admin-kicker">The people behind the number</p><h2 id="admin-signups-title">Signups &amp; adoption</h2></div>
          <p className="admin-section-note">Current-state adoption counts include every account in this environment.</p>
        </div>
        <div className="admin-metrics-grid">
          <Metric label="All accounts" value={report.usersTotal} detail="Every signup, including those who have not opened a workspace" icon={UsersRound} tone="ink" />
          <Metric label="New this period" value={report.newUsers} detail={`Joined in the selected ${period}-day window`} icon={CalendarDays} tone="gold" />
          <Metric label="Active this period" value={report.activeUsers} detail="At least one observed app visit in the period" icon={Activity} tone="mint" />
          <Metric label="Returning this period" value={report.returningUsers} detail="Observed visits on more than one UTC date" icon={Clock3} tone="coral" />
        </div>
      </section>

      <section className="admin-adoption-panel" aria-labelledby="admin-adoption-title">
        <div className="admin-adoption-head">
          <div><p className="admin-kicker">Setup &amp; meaningful use</p><h2 id="admin-adoption-title">What people have started</h2></div>
          <span className="admin-current-label"><span /> Current accounts</span>
        </div>
        <div className="admin-adoption-grid">
          <div className="admin-adoption-item"><span>Onboarding complete</span><strong>{report.onboardedUsers}</strong><small>{rate(report.onboardedUsers)} · Finished initial setup</small></div>
          <div className="admin-adoption-item"><span>Goals added</span><strong>{report.usersWithGoals}</strong><small>{rate(report.usersWithGoals)} · At least one networking goal</small></div>
          <div className="admin-adoption-item"><span>Companion paired</span><strong>{report.companionPairedUsers}</strong><small>{rate(report.companionPairedUsers)} · Pairing, not a verified profile import</small></div>
          <div className="admin-adoption-item"><span>Google connected</span><strong>{report.googleConnectedUsers}</strong><small>{rate(report.googleConnectedUsers)} · Retained connection, not a live-token check</small></div>
          <div className="admin-adoption-item"><span>Confirmed outreach</span><strong>{report.usersWithOutreach}</strong><small>{rate(report.usersWithOutreach)} · At least one confirmed send</small></div>
        </div>
      </section>

      <section className="admin-history-panel" aria-labelledby="admin-history-title">
        <div className="admin-section-heading admin-history-heading">
          <div><p className="admin-kicker">A daily record</p><h2 id="admin-history-title">Signups &amp; observed activity</h2></div>
          <p className="admin-section-note">Daily values are UTC dates. No chart interpolation or traffic estimates.</p>
        </div>
        {report.trackingStartedAt ? (
          <div className="admin-tracking-note"><Database aria-hidden="true" /><span>Visit tracking began <strong>{formatMoment(report.trackingStartedAt)}</strong>. Earlier visits cannot be backfilled.</span></div>
        ) : (
          <div className="admin-tracking-note admin-tracking-missing"><CircleHelp aria-hidden="true" /><span>Visit tracking has not reported a start time. Activity history may be incomplete; missing history is not evidence of zero visits.</span></div>
        )}
        {report.days.length ? (
          <div className="admin-table-wrap">
            <table className="admin-history-table">
              <thead><tr><th scope="col">UTC date</th><th scope="col">New signups</th><th scope="col">Active accounts</th></tr></thead>
              <tbody>{report.days.map((day) => (
                <tr key={day.date}><th scope="row">{formatDate(day.date, { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" })}</th><td>{day.signups}</td><td>{report.trackingStartedAt && day.date >= report.trackingStartedAt.slice(0, 10) ? day.activeUsers : "Not tracked"}</td></tr>
              ))}</tbody>
            </table>
          </div>
        ) : (
          <div className="admin-empty-history"><CalendarDays aria-hidden="true" /><strong>No daily records yet</strong><span>New signup and visit records will appear here as they are observed.</span></div>
        )}
      </section>

      <section className="admin-users-panel" aria-labelledby="admin-users-title">
        <div className="admin-section-heading admin-users-heading">
          <div><p className="admin-kicker">Every account matters</p><h2 id="admin-users-title">User accounts <span className="admin-count">{filteredUsers.length}</span></h2></div>
          <p className="admin-section-note">Accounts include people who have never opened a workspace.</p>
        </div>
        <div className="admin-user-tools">
          <label className="admin-search">
            <Search aria-hidden="true" />
            <span className="sr-only">Search accounts by name or email</span>
            <input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search name or email" data-testid="input-admin-search" />
          </label>
          <label className="admin-filter-label">Filter
            <select value={filter} onChange={(event) => setFilter(event.target.value as UserFilter)} data-testid="select-admin-filter">
              {FILTERS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
            </select>
          </label>
        </div>

        {visibleUsers.length ? (
          <>
            <div className="admin-table-wrap">
              <table className="admin-users-table">
                <thead><tr>
                  <th scope="col">Account</th><th scope="col">Joined</th><th scope="col">Last sign-in</th><th scope="col">Last app visit</th>
                  <th scope="col">Onboarded</th><th scope="col">Paired</th><th scope="col">Google</th><th scope="col">Goals</th><th scope="col">Confirmed sends</th><th scope="col">Period</th>
                </tr></thead>
                <tbody>{visibleUsers.map((user) => (
                  <tr key={user.id} data-testid={`row-admin-user-${user.id}`}>
                    <th scope="row"><div className="admin-user-name">{user.name || "Unnamed account"}</div><div className="admin-user-email">{user.email}</div></th>
                    <td>{formatDate(user.createdAt)}</td><td>{formatMoment(user.lastSignInAt)}</td><td>{formatMoment(user.lastAppVisitAt)}</td>
                    <td><Status value={user.onboardingComplete} label="Onboarded" /></td><td><Status value={user.companionPaired} label="Companion paired" /></td>
                    <td><Status value={user.googleConnected} label="Google connected" /></td><td className="admin-number-cell">{user.goalsCount}</td>
                    <td className="admin-number-cell">{user.confirmedOutreachCount}</td>
                    <td><div className="admin-period-flags">{user.activeInPeriod && <span>Active</span>}{user.returningInPeriod && <span>Returning</span>}{!user.activeInPeriod && !user.returningInPeriod && <span className="admin-no-activity">No visit observed</span>}</div></td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
            <div className="admin-pagination">
              <span>Showing <strong>{(page - 1) * PAGE_SIZE + 1}–{Math.min(page * PAGE_SIZE, filteredUsers.length)}</strong> of <strong>{filteredUsers.length}</strong> accounts</span>
              <div>
                <button type="button" className="admin-page-button" onClick={() => setPage((current) => Math.max(1, current - 1))} disabled={page <= 1} aria-label="Previous page" data-testid="button-admin-previous"><ChevronLeft aria-hidden="true" /></button>
                <span aria-live="polite">Page {page} of {pageCount}</span>
                <button type="button" className="admin-page-button" onClick={() => setPage((current) => Math.min(pageCount, current + 1))} disabled={page >= pageCount} aria-label="Next page" data-testid="button-admin-next"><ChevronRight aria-hidden="true" /></button>
              </div>
            </div>
          </>
        ) : (
          <div className="admin-empty-users"><Search aria-hidden="true" /><strong>{report.users.length ? "No accounts match" : "No accounts in this environment yet"}</strong><span>{report.users.length ? "Try another search or clear the selected filter." : "When someone signs up, their account will be listed here."}</span>
            {(search || filter !== "all") && <button type="button" className="admin-button admin-button-quiet" onClick={() => { setSearch(""); setFilter("all"); }}>Clear search and filters</button>}
          </div>
        )}
      </section>

      <section className="admin-definitions" aria-labelledby="admin-definitions-title">
        <div className="admin-definitions-heading"><CircleHelp aria-hidden="true" /><div><p className="admin-kicker">Read this before drawing conclusions</p><h2 id="admin-definitions-title">How to read this report</h2></div></div>
        <ul>
          <li><strong>Period-sensitive:</strong> only new signups, active and returning accounts, and daily history change with the 7 / 30 / 90-day selection. Adoption counts reflect current state across all accounts.</li>
          <li><strong>Activity:</strong> active means at least one observed app visit during the selected window. A returning account has visits on another UTC date; same-day revisits do not qualify.</li>
          <li><strong>Tracking coverage:</strong> visits before tracking began cannot be backfilled. Missing tracking start or sparse history should not be read as zero historical activity.</li>
          <li><strong>Companion paired:</strong> a pairing record only. It does not mean a LinkedIn import or login was verified.</li>
          <li><strong>Google connected:</strong> a retained connection record, not proof that its current token is valid.</li>
          <li><strong>Confirmed outreach:</strong> confirmed sent only. Queued, uncertain, and calendar actions are excluded.</li>
          <li><strong>Connections are optional:</strong> setup and adoption signals are independent; this is not a strict sequential funnel.</li>
          {report.definitions.map((definition, index) => <li key={`${index}-${definition}`}>{definition}</li>)}
        </ul>
        <footer><span><Database aria-hidden="true" /> {report.environment} environment</span><span>Generated {formatMoment(report.generatedAt)}</span><span>All report times shown in UTC</span></footer>
      </section>
    </div>
  );
}

export default function Admin() {
  const queryClient = useQueryClient();
  const access = useAdminAccess();
  const userId = access.userId;
  const [period, setPeriod] = useState<Period>(30);
  const overviewKey = useMemo(
    () => ["owner-admin-overview", userId, period, ...getGetAdminOverviewQueryKey({ days: period })] as const,
    [period, userId],
  );
  const overview = useGetAdminOverview(
    { days: period },
    {
      query: {
        queryKey: overviewKey,
        enabled: access.isAuthReady && !access.isError && access.data?.isAdmin === true,
        staleTime: 20_000,
        gcTime: 0,
        retry: false,
      },
    },
  );

  useEffect(() => () => {
    queryClient.removeQueries({ queryKey: ["owner-admin-overview", userId] });
  }, [queryClient, userId]);

  let content;
  if (!access.isAuthReady || access.isLoading) {
    content = <LoadingReport />;
  } else if (access.isError) {
    content = <ErrorPanel onRetry={() => void access.refetch()} title="Could not verify owner access" detail={errMsg(access.error)} />;
  } else if (access.data?.isAdmin !== true) {
    content = (
      <div className="admin-state-panel admin-denied" role="status">
        <div className="admin-state-icon"><ShieldCheck aria-hidden="true" /></div>
        <div><h2>Owner access required</h2><p>This report is only available to an authorized Introkind owner account. No account data has been loaded.</p></div>
      </div>
    );
  } else if (overview.isLoading) {
    content = <LoadingReport />;
  } else if (overview.isError) {
    content = <ErrorPanel onRetry={() => void overview.refetch()} detail={errMsg(overview.error)} />;
  } else if (overview.data) {
    content = <ReportContent report={overview.data} period={period} onPeriodChange={setPeriod} onRefresh={() => void overview.refetch()} refreshing={overview.isFetching} />;
  } else {
    content = <ErrorPanel onRetry={() => void overview.refetch()} />;
  }

  return (
    <Shell>
      <div className="admin-page" data-testid="page-admin">
        {content}
      </div>
    </Shell>
  );
}
