import { Router, type Request } from "express";
import { clerkClient, getAuth } from "@clerk/express";
import { publishableKeyFromHost } from "@clerk/shared/keys";
import { GetAdminAccessResponse, GetAdminOverviewQueryParams, GetAdminOverviewResponse } from "@workspace/api-zod";
import { getClerkProxyHost } from "../middlewares/clerkProxyMiddleware";
import { buildAdminReport, isOwnerAccount, type WorkspaceMetrics } from "../lib/admin-report";
import { loadAllAccounts, type AccountDirectory } from "../lib/admin-accounts";
import { workspaceMetrics } from "../lib/admin-workspaces";
import { HttpError } from "../lib/orbit/store";

interface AdminDependencies {
  userId(req: Request): string | null;
  directory: AccountDirectory;
  emails(): string;
  metrics(ids: string[]): Promise<WorkspaceMetrics[]>;
  environment(req: Request): "development" | "production";
}

const defaults: AdminDependencies = {
  userId: req => getAuth(req).userId,
  directory: clerkClient.users,
  emails: () => process.env.INTROKIND_ADMIN_EMAILS || "",
  metrics: workspaceMetrics,
  environment: req => publishableKeyFromHost(
    getClerkProxyHost(req) ?? "", process.env.CLERK_PUBLISHABLE_KEY,
  ).startsWith("pk_live_") ? "production" : "development",
};

/** Dependency injection is for isolated tests, never controlled by a request or runtime bypass flag. */
export function createAdminRouter(deps: AdminDependencies = defaults) {
  const router = Router();
  router.use((_req, res, next) => {
    res.set("Cache-Control", "private, no-store");
    res.set("X-Robots-Tag", "noindex, noarchive");
    res.vary("Cookie");
    next();
  });
  async function allowed(req: Request): Promise<boolean> {
    const userId = deps.userId(req);
    if (!userId) throw new HttpError(401, "Please sign in to access this page.");
    const emails = deps.emails().trim();
    if (!emails) return false;
    try {
      // Fresh server-side account lookup: browser/unsafe metadata and stale role claims are not authority.
      const account = await deps.directory.getUser(userId);
      return account.id === userId && isOwnerAccount(account, emails);
    } catch {
      throw new HttpError(503, "Admin account verification is temporarily unavailable. Please retry.");
    }
  }
  router.get("/access", async (req, res): Promise<void> => {
    res.json(GetAdminAccessResponse.parse({ isAdmin: await allowed(req) }));
  });
  router.get("/overview", async (req, res): Promise<void> => {
    if (!await allowed(req)) throw new HttpError(403, "This dashboard is restricted to the configured owner account.");
    const { days = 30 } = GetAdminOverviewQueryParams.parse({
      ...req.query, days: req.query.days === undefined ? 30 : Number(req.query.days),
    });
    try {
      const at = new Date();
      const accounts = await loadAllAccounts(deps.directory, at.getTime());
      const rows = await deps.metrics(accounts.map(account => account.id));
      res.json(GetAdminOverviewResponse.parse(buildAdminReport(accounts, rows, days, deps.environment(req), at)));
    } catch {
      // Never report an API/DB failure or truncated signup page as a zero-user success.
      throw new HttpError(503, "A complete report could not be loaded. Retry shortly. This report supports up to 10,000 accounts.");
    }
  });
  return router;
}

export const adminRouter = createAdminRouter();
