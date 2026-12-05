import { useEffect } from "react";
import { useLocation } from "wouter";

const pages: Record<string, [string, string]> = {
  "/network": ["My Network", "Your private observed LinkedIn connections, relationship degrees and named mutuals. A partial network directory, never an inferred complete map."],
  "/": ["Your personal networking concierge", "Introkind turns your goals into meaningful conversations with thoughtful introductions, personal briefings and your approval boundaries. Private prototype."],
  "/dashboard": ["Today", "Your next conversation, personal briefing and thoughtful progress toward your goals."],
  "/sign-in": ["Sign in", "Welcome back to Introkind. Pick up where your conversations left off."],
  "/sign-up": ["Get started", "Start with Introkind. One goal is all you need to begin."],
  "/onboarding": ["Your intentions", "Introduce yourself and set the boundaries for your Introkind workspace."],
  "/campaigns": ["Your goals", "Shape a strategy for the relationships you want to build."],
  "/people": ["People", "Review the people connected to your goals and their supporting research."],
  "/approvals": ["Approvals", "Review exact messages and actions before they proceed within your rules."],
  "/inbox": ["Conversations", "Read replies and continue your conversations with personal context."],
  "/connections": ["Connections", "Manage your Gmail, calendar and private browser companion connections."],
  "/settings": ["Your rules", "Manage your profile, Manual or Auto mode, delegation and sending boundaries."],
  "/admin": ["Owner report", "Private Introkind owner report for signups, observed activity and account adoption."],
};

export function DocumentMetadata() {
  const [location] = useLocation();
  useEffect(() => {
    const key = location.split("?")[0];
    const [name, description] = pages[key] ?? (key.startsWith("/campaigns/") ? ["Goal details", "Review your goal strategy, people and progress with Introkind."] : key.startsWith("/sign-in/") ? pages["/sign-in"] : key.startsWith("/sign-up/") ? pages["/sign-up"] : ["Page not found", "Find your way back to Introkind."]);
    const title = key === "/" ? `Introkind — ${name}` : `${name} — Introkind`;
    document.title = title;
    for (const [selector, content] of [
      ['meta[name="description"]', description],
      ['meta[property="og:title"]', title],
      ['meta[property="og:description"]', description],
      ['meta[name="twitter:title"]', title],
      ['meta[name="twitter:description"]', description],
    ]) document.querySelector(selector)?.setAttribute("content", content);
    let robotsMeta: HTMLMetaElement | null = null;
    let previousRobots: string | null = null;
    let createdRobotsMeta = false;
    if (key === "/admin") {
      robotsMeta = document.querySelector<HTMLMetaElement>('meta[name="robots"]');
      if (!robotsMeta) {
        robotsMeta = document.createElement("meta");
        robotsMeta.name = "robots";
        document.head.appendChild(robotsMeta);
        createdRobotsMeta = true;
      }
      previousRobots = robotsMeta.getAttribute("content");
      robotsMeta.setAttribute("content", "noindex, nofollow");
    }
    return () => {
      if (!robotsMeta) return;
      if (createdRobotsMeta && previousRobots === null) {
        robotsMeta.remove();
      } else if (previousRobots === null) {
        robotsMeta.removeAttribute("content");
      } else {
        robotsMeta.setAttribute("content", previousRobots);
      }
    };
  }, [location]);
  return null;
}
