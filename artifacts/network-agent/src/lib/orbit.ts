import { useAuth } from "@clerk/react";
import { useQueryClient } from "@tanstack/react-query";
import { formatDistanceToNow, format } from "date-fns";
import {
  useGetWorkspace,
  getGetWorkspaceQueryKey,
  getGetConnectionsQueryKey,
  getGetCalendarSlotsQueryKey,
} from "@workspace/api-client-react";

export const basePath = import.meta.env.BASE_URL.replace(/\/$/, "");

export function useWorkspace() {
  const { isSignedIn } = useAuth();
  return useGetWorkspace({
    query: { enabled: !!isSignedIn, refetchInterval: 10000, queryKey: getGetWorkspaceQueryKey() },
  });
}

export function useRefresh() {
  const qc = useQueryClient();
  return (extra?: { connections?: boolean; slots?: boolean }) => {
    qc.invalidateQueries({ queryKey: getGetWorkspaceQueryKey() });
    if (extra?.connections) qc.invalidateQueries({ queryKey: getGetConnectionsQueryKey() });
    if (extra?.slots) qc.invalidateQueries({ queryKey: getGetCalendarSlotsQueryKey() });
  };
}

export function errMsg(e: unknown): string {
  if (!e) return "Something went wrong.";
  const anyE = e as { data?: unknown; message?: string; status?: number };
  const d = anyE.data as { error?: string; message?: string } | string | null | undefined;
  if (typeof d === "string" && d) return d;
  if (d && typeof d === "object") return d.error || d.message || anyE.message || "Request failed.";
  return anyE.message || "Request failed.";
}

export function errStatus(e: unknown): number | undefined {
  return (e as { status?: number } | null)?.status;
}

export function ago(s?: string) {
  if (!s) return "";
  const d = new Date(s);
  if (isNaN(d.getTime())) return "";
  return formatDistanceToNow(d, { addSuffix: true });
}

export function when(s?: string, fmt = "MMM d, h:mm a") {
  if (!s) return "";
  const d = new Date(s);
  return isNaN(d.getTime()) ? "" : format(d, fmt);
}

export function initials(name: string) {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]?.toUpperCase()).join("") || "?";
}

export const PURPOSE_LABEL: Record<string, string> = {
  job: "Land interviews",
  funding: "Raise capital",
  customers: "Find customers",
  collaborators: "Find collaborators",
  other: "Something else",
};

export const KIND_LABEL: Record<string, string> = {
  connection_request: "Connection request",
  linkedin_message: "LinkedIn message",
  email: "Email",
  reply: "Reply",
  followup: "Follow-up",
  meeting: "Meeting proposal",
};

export function tokens(s: string) {
  return s.split(",").map((t) => t.trim()).filter(Boolean);
}
export function toggleToken(s: string, t: string) {
  const list = tokens(s);
  return (list.includes(t) ? list.filter((x) => x !== t) : [...list, t]).join(", ");
}
