import { randomUUID, createHash } from "node:crypto";
import { pool } from "@workspace/db";
import { z } from "zod/v4";
import { assertDelegation, type Evidence, type Notification, type Call, type Usage } from "./journey";
import {
  SaveProfileBody, CreateCampaignResponse, CreateContactResponse,
  DraftOutreachResponse, RecordReplyResponse, ExtractDocumentResponse,
  GetWorkspaceResponse,
  SuggestDocumentProfileResponse,
} from "@workspace/api-zod";

export type Profile = z.infer<typeof SaveProfileBody> & { id: string };
export type Campaign = z.infer<typeof CreateCampaignResponse>;
export type Contact = z.infer<typeof CreateContactResponse>;
export type Action = z.infer<typeof DraftOutreachResponse> & {
  leaseUntil?: string; leaseId?: string; completedAt?: string; providerId?: string;
  threadId?: string; providerAccount?: string; approvedByOwner?: boolean; cancelledBySystem?: boolean;
};
export type Reply = z.infer<typeof RecordReplyResponse> & { providerId?: string; threadId?: string };
export type Document = z.infer<typeof ExtractDocumentResponse> & {
  objectPath: string;
  profileSuggestion?: z.infer<typeof SuggestDocumentProfileResponse>;
};
type Activity = { id: string; title: string; detail: string; kind: string; createdAt: string };
export interface State {
  evidence?: Record<string, Evidence>;
  notifications?: Notification[];
  calls?: Call[];
  usage?: Usage;
  syncCursor?: {
    pageToken?: string; after?: string; scanAfter?: string;
    pending?: string[]; nextPageToken?: string; senders?: string[];
    senderOffset?: number; groupEnd?: number;
  };
  syncRetryAfter?: string;
  agentRetryAfter?: string;
  profile: Profile;
  campaigns: Campaign[];
  contacts: Contact[];
  actions: Action[];
  replies: Reply[];
  documents: Document[];
  activity: Activity[];
  firstTestActionId?: string;
  suppressed?: string[];
  device?: { hash: string; lastSeen: string; pairedAt: string };
  pairing?: { hash: string; expiresAt: string; attempts: number };
  google?: { encrypted: string; email: string; connectedAt: string; lastSync?: string; error?: string };
  oauth?: { hash: string; expiresAt: string; redirectUri: string };
}
export class HttpError extends Error {
  constructor(public status: number, message: string) { super(message); }
}
export class WorkDeferred extends HttpError {
  constructor(public resumeAt: string,message:string){super(429,message);}
}
export class BudgetExceeded extends WorkDeferred {
  constructor(public scope: "daily" | "sync", resumeAt: string) {
    super(resumeAt, `${scope === "sync" ? "Gmail sync allowance" : "Daily AI/tool budget"} reached. Eligible work resumes automatically at ${resumeAt}; no reconnection or fresh approval is needed.`);
  }
}
export const id = () => randomUUID();
export const now = () => new Date(Date.now()).toISOString();
export function initialState(userId: string): State {
  return {
    profile: { id: userId, name: "", headline: "", bio: "", purpose: "other",
      stage: "", targetRoles: "", industries: "", geography: "", tone: "warm",
      mode: "manual", dailyLimit: 3, maxFollowups: 1, exclusions: "",
      timezone: "Europe/London", onboardingComplete: false, liveEnabled: false },
    campaigns: [], contacts: [], actions: [], replies: [], documents: [], activity: [],
  };
}
export function activity(s: State, title: string, detail = "", kind = "info") {
  s.activity.unshift({ id: id(), title, detail, kind, createdAt: now() });
  s.activity = s.activity.slice(0, 250);
}
export async function readState(userId: string): Promise<State> {
  await pool.query("INSERT INTO orbit_workspaces(user_id,payload) VALUES($1,$2) ON CONFLICT DO NOTHING", [userId, JSON.stringify(initialState(userId))]);
  const r = await pool.query("SELECT payload FROM orbit_workspaces WHERE user_id=$1", [userId]);
  return r.rows[0].payload as State;
}
export async function mutate<T>(userId: string, fn: (s: State) => T): Promise<T> {
  await readState(userId);
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const r = await client.query("SELECT payload FROM orbit_workspaces WHERE user_id=$1 FOR UPDATE", [userId]);
    const state = r.rows[0].payload as State;
    const result = fn(state);
    await client.query("UPDATE orbit_workspaces SET payload=$2,updated_at=now() WHERE user_id=$1", [userId, JSON.stringify(state)]);
    await client.query("COMMIT");
    return result;
  } catch (e) {
    await client.query("ROLLBACK");
    throw e;
  } finally { client.release(); }
}
export function workspace(s: State, isDemo = false) {
  return GetWorkspaceResponse.parse({
    ...s, isDemo,
    stats: {
      campaigns: s.campaigns.filter(c => c.status === "active").length,
      contacts: s.contacts.filter(c => !c.excluded).length,
      sent: s.actions.filter(a => a.status === "sent" && a.kind !== "calendar_event").length,
      replies: s.replies.length,
      meetings: s.actions.filter(a => a.status === "sent" && a.kind === "calendar_event").length,
      pending: s.actions.filter(a => a.status === "pending").length,
    },
  });
}
export function findCampaign(s: State, cid: string) {
  const c = s.campaigns.find(c => c.id === cid);
  if (!c) throw new HttpError(404, "Campaign not found");
  return c;
}
export function findContact(s: State, cid: string) {
  const c = s.contacts.find(c => c.id === cid);
  if (!c) throw new HttpError(404, "Contact not found");
  return c;
}
export function findAction(s: State, aid: string) {
  const a = s.actions.find(a => a.id === aid);
  if (!a) throw new HttpError(404, "Action not found");
  return a;
}
export function cancelContactQueue(s: State, contactId: string, reason: string, matches:(a:Action)=>boolean=()=>true) {
  for (const a of s.actions) {
    if (a.contactId === contactId && ["pending", "queued"].includes(a.status)&&matches(a)) {
      a.status = "rejected"; a.error = reason;a.cancelledBySystem=true;
    }
  }
}
export function canSend(s: State, a: Action) {
  const c = findCampaign(s, a.campaignId);
  const p = findContact(s, a.contactId);
  if (!s.profile.liveEnabled) throw new HttpError(409, "Live actions are off. Enable them in Settings after reviewing your first test.");
  const testComplete = s.actions.some(x => x.id === s.firstTestActionId && x.status === "sent");
  if (!testComplete && a.id !== s.firstTestActionId) throw new HttpError(409, "Only your explicitly approved first test can run until its delivery is confirmed.");
  if (c.status !== "active" || !c.strategyApproved) throw new HttpError(409, "Approve the strategy and activate this campaign first.");
  if (c.mode === "manual" && !a.approvedByOwner) throw new HttpError(409, "Manual mode requires approval of this exact action.");
  if (a.channel === "email" || a.channel === "calendar") {
    if (!s.google || s.google.error) throw new HttpError(409, s.google?.error || "Connect Google before sending.");
  }
  if (p.excluded) throw new HttpError(409, "This person is excluded.");
  if (suppressionKeys(p).some(key => s.suppressed?.includes(key))) throw new HttpError(409, "This person previously opted out. Their suppression remains even if an old contact record was deleted.");
  assertDelegation(s, a);
  const exclusions = s.profile.exclusions.split(/[,;\n]/).map(x => x.trim().toLowerCase()).filter(Boolean);
  if (exclusions.some(x => `${p.name} ${p.company} ${p.email} ${p.linkedinUrl}`.toLowerCase().includes(x))) {
    throw new HttpError(409, "This person matches your exclusion list.");
  }
  if (!["reply", "calendar_event"].includes(a.kind) && s.replies.some(r => r.contactId === p.id)) {
    throw new HttpError(409, "A reply has arrived; this sequence was stopped.");
  }
  const date = new Date(Date.now()).toLocaleDateString("en-CA", { timeZone: s.profile.timezone });
  const used = s.actions.filter(x => x.id !== a.id && ["running", "sent", "uncertain"].includes(x.status) &&
    new Date(x.completedAt || x.createdAt).toLocaleDateString("en-CA", { timeZone: s.profile.timezone }) === date).length;
  if (used >= s.profile.dailyLimit) throw new HttpError(429, "Your daily live-action limit has been reached.");
  if(["email","calendar"].includes(a.channel)&&["reply","followup","calendar_event"].includes(a.kind)&&s.syncCursor?.senders?.length)
    throw new WorkDeferred(new Date(Math.max(Date.now()+30000,Date.parse(s.syncRetryAfter||"")||0)).toISOString(),"Waiting for the remaining Gmail messages before continuing this conversation. Approval is preserved and work retries automatically after sync.");
}
export function suppressionKeys(contact: Pick<Contact,"email"|"linkedinUrl"|"name"|"company">) {
  const values=[contact.email.trim().toLowerCase(),contact.linkedinUrl.replace(/\/$/,"").toLowerCase()].filter(Boolean);
  if(!values.length)values.push(`${contact.name.trim().toLowerCase()}|${contact.company.trim().toLowerCase()}`);
  return values.map(value=>createHash("sha256").update(value).digest("hex"));
}
export async function ownerByDevice(hash: string) {
  const r = await pool.query("SELECT user_id FROM orbit_workspaces WHERE payload->'device'->>'hash'=$1 LIMIT 1", [hash]);
  return r.rows[0]?.user_id as string | undefined;
}
export function publicAction(a: Action) {
  return DraftOutreachResponse.parse(a);
}
