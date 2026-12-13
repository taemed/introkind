import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import express, { type Express } from "express";
import cors from "cors";
import pinoHttp from "pino-http";
import router from "./routes";
import { logger } from "./lib/logger";
import { clerkMiddleware } from "@clerk/express";
import { publishableKeyFromHost } from "@clerk/shared/keys";
import { CLERK_PROXY_PATH, clerkProxyMiddleware, getClerkProxyHost } from "./middlewares/clerkProxyMiddleware";
import { orbitRouter, orbitErrors } from "./routes/orbit";
import { companionRouter } from "./routes/companion";
import { adminRouter } from "./routes/admin";

const app: Express = express();

app.use(
  pinoHttp({
    logger,
    serializers: {
      req(req) {
        return {
          id: req.id,
          method: req.method,
          url: req.url?.split("?")[0],
        };
      },
      res(res) {
        return {
          statusCode: res.statusCode,
        };
      },
    },
  }),
);
app.set("trust proxy", 1);
app.use(CLERK_PROXY_PATH, clerkProxyMiddleware());
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.use("/api/orbit/companion", companionRouter);
app.use(clerkMiddleware(req => ({
  publishableKey: publishableKeyFromHost(getClerkProxyHost(req) ?? "", process.env.CLERK_PUBLISHABLE_KEY),
})));
app.use("/api/admin", adminRouter);
app.use("/api/orbit", orbitRouter);
app.use("/api", router);
app.use(orbitErrors);

if (process.env.SERVE_WEB === "true") {
  const publicDir = process.env.WEB_DIST_DIR
    ? resolve(process.env.WEB_DIST_DIR)
    : fileURLToPath(new URL("../../network-agent/dist/public/", import.meta.url));
  const serveStatic = express.static(publicDir);
  const indexHtml = join(publicDir, "index.html");
  const isApiPath = (path: string) => {
    const lowerPath = path.toLowerCase();
    return lowerPath === "/api" || lowerPath.startsWith("/api/");
  };

  app.use(process.env.BASE_PATH || "/", (req, res, next) => {
    if (isApiPath(req.baseUrl + req.path)) return next();
    serveStatic(req, res, next);
  });
  app.use((req, res, next) => {
    if (req.method !== "GET" || isApiPath(req.path)) return next();
    res.sendFile(indexHtml);
  });
}

export default app;
