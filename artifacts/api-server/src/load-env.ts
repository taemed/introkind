import { existsSync } from "node:fs";
import path from "node:path";

// Load local .env files when running outside Replit without overwriting
// already-set environment variables.
function loadLocalEnv() {
  if (typeof process.loadEnvFile !== "function") return;
  const cwd = process.cwd();
  const candidates = [
    path.resolve(cwd, ".env.local"),
    path.resolve(cwd, ".env"),
    path.resolve(cwd, "../../.env.local"),
    path.resolve(cwd, "../../.env"),
  ];
  for (const file of candidates) {
    if (existsSync(file)) {
      try {
        process.loadEnvFile(file);
      } catch {
        // Ignore unreadable or empty local env files.
      }
    }
  }
}

loadLocalEnv();
