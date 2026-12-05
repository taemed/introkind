import { randomUUID, createHash } from "node:crypto";
import { pool } from "@workspace/db";
import { z } from "zod/v4";
import { assertDelegation, type Evidence, type Notification, type Call, type Usage } from "./journey";
import { instagramIdentity } from "./instagram";
import type { ProductActivity } from "./product-activity";
import type { LinkedInImportRecord } from "./linkedin-profile";
import { type NetworkState, networkRelationship, assertNetworkConnectionRequest } from "./network";
import { applyFreeLimits, freeLiveActionIds, FREE_PLAN } from "./free-plan";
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
  calendarRequest?: {
    owner: string; account: string; connection: string; calendarId: string; eventId: string;
    marker: string; attendee: string; start: string; end: string; title: string; description: string;
  };
  calendarCheck?: { attempts: number; nextAt: string };
  leaseUntil?: string; leaseId?: string; completedAt?: string; providerId?: string;
  threadId?: string; providerAccount?: string; approvedByOwner?: boolean; cancelledBySystem?: boolean;
  browserSnapshot?: string; dispatchAuthorizedAt?: string;
  instagramProof?: { account: string; thread: string; messageId: string; timestamp: string; recipient: string };
};
export type Reply = z.infer<typeof RecordReplyResponse> & { providerId?: string; threadId?: string };
export type Document = z.infer<typeof ExtractDocumentResponse> & {
  objectPath: string;
  profileSuggestion?: z.infer<typeof SuggestDocumentProfileResponse>;
};
type Activity = { id: string; title: string; detail: string; kind: string; createdAt: string };
export interface State {
  productActivity?: ProductActivity;
  network?: NetworkState;
  linkedinAccount?: { url: string; name: string; verifiedAt: string; deviceHash: string };
  linkedinImport?: LinkedInImportRecord;
  evidence?: Record<string, Evidence>;
  notifications?: Notification[];
  calls?: Call[];
  usage?: Usage;
  freeLiveUsage?: { day: string; actionIds: string[] };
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
  instagramFirstSendActionId?: string;
  instagramFirstSendSnapshot?: string;
  instagramFirstSendConfirmed?: boolean;
  instagramSync?: {
    lastCheck?: string; error?: string; nextCheck?: string; cursor?: number;
    lease?: { id: string; device: string; contactId: string; actionId: string; snapshot: string; expires: number };
  };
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
  const state = r.rows[0].payload as State;
  applyFreeLimits(state);
  return state;
}
export async function mutate<T>(userId: string, fn: (s: State) => T): Promise<T> {
  await readState(userId);
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const r = await client.query("SELECT payload FROM orbit_workspaces WHERE user_id=$1 FOR UPDATE", [userId]);
    const state = r.rows[0].payload as State;
    applyFreeLimits(state);
    const result = fn(state);
    applyFreeLimits(state);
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
    contacts: s.contacts.map(c => ({ ...c, relationship: networkRelationship(s, c.linkedinUrl) })),
    instagramFirstSendActionId: s.instagramFirstSendActionId || "",
    instagramFirstSendConfirmed: Boolean(s.instagramFirstSendConfirmed),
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
  assertNetworkConnectionRequest(s, a, p.linkedinUrl);
  if (!s.profile.liveEnabled) throw new HttpError(409, "Live actions are off. Enable them in Settings after reviewing your first test.");
  const testComplete = s.actions.some(x => x.id === s.firstTestActionId && x.status === "sent");
  if (!testComplete && a.id !== s.firstTestActionId) throw new HttpError(409, "Only your explicitly approved first test can run until its delivery is confirmed.");
  if (c.status !== "active" || !c.strategyApproved) throw new HttpError(409, "Approve the strategy and activate this campaign first.");
  if (c.mode === "manual" && !a.approvedByOwner) throw new HttpError(409, "Manual mode requires approval of this exact action.");
  if (a.kind !== "calendar_event" && a.channel !== c.channel) throw new HttpError(409, "The action channel does not match this goal.");
  if (a.channel === "instagram") {
    let identity;
    try { identity = instagramIdentity(p.instagramUrl, p.instagramHandle); }
    catch (e) { throw new HttpError(409, (e as Error).message); }
    if (!identity.instagramUrl || a.recipientUrl !== identity.instagramUrl || a.contactName !== p.name)
      throw new HttpError(409, "The approved Instagram recipient changed. Generate a new draft.");
    if (!["instagram_message", "followup", "reply"].includes(a.kind) || !a.body.trim() || a.body.length > 1000)
      throw new HttpError(409, "Instagram supports direct messages up to the prototype's 1,000-character limit.");
    if (!s.instagramFirstSendConfirmed &&
        (s.instagramFirstSendActionId !== a.id || s.instagramFirstSendSnapshot !== instagramApprovalSnapshot(a)))
      throw new HttpError(409, "Approve Instagram's separate exact-recipient first send in Approvals. Other channels do not grant this permission.");
  }
  if (a.channel === "email" || a.channel === "calendar") {
    if (!s.google || s.google.error) throw new HttpError(409, s.google?.error || "Connect Google before sending.");
  }
  if (p.excluded) throw new HttpError(409, "This person is excluded.");
  if (suppressionKeys(p).some(key => s.suppressed?.includes(key))) throw new HttpError(409, "This person previously opted out. Their suppression remains even if an old contact record was deleted.");
  assertDelegation(s, a);
  const exclusions = s.profile.exclusions.split(/[,;\n]/).map(x => x.trim().toLowerCase()).filter(Boolean);
  if (exclusions.some(x => `${p.name} ${p.company} ${p.email} ${p.linkedinUrl} ${p.instagramUrl || ""} ${p.instagramHandle || ""}`.toLowerCase().includes(x))) {
    throw new HttpError(409, "This person matches your exclusion list.");
  }
  if (!["reply", "calendar_event"].includes(a.kind) && s.replies.some(r => r.contactId === p.id)) {
    throw new HttpError(409, "A reply has arrived; this sequence was stopped.");
  }
  const date = new Date(Date.now()).toLocaleDateString("en-CA", { timeZone: s.profile.timezone });
  const used = s.actions.filter(x => x.id !== a.id && ["running", "sent", "uncertain"].includes(x.status) &&
    new Date(x.completedAt || x.createdAt).toLocaleDateString("en-CA", { timeZone: s.profile.timezone }) === date).length;
  const freeUsed = freeLiveActionIds(s);
  freeUsed.delete(a.id);
  if (freeUsed.size >= FREE_PLAN.dailyLiveActions) throw new HttpError(429, "Your free daily live-action limit has been reached. Up to 5 actions are available per UTC day. Paid plans are coming soon.");
  if (used >= s.profile.dailyLimit) throw new HttpError(429, "Your daily live-action limit has been reached. Your own limit may be lower than the free plan allowance.");
  if(["email","calendar"].includes(a.channel)&&["reply","followup","calendar_event"].includes(a.kind)&&s.syncCursor?.senders?.length)
    throw new WorkDeferred(new Date(Math.max(Date.now()+30000,Date.parse(s.syncRetryAfter||"")||0)).toISOString(),"Waiting for the remaining Gmail messages before continuing this conversation. Approval is preserved and work retries automatically after sync.");
}
export function instagramApprovalSnapshot(a: Action) {
  return JSON.stringify([a.id, a.contactId, a.contactName, a.recipientUrl, a.body, a.kind, a.channel]);
}
export function approveInstagramFirstSend(s: State, a: Action) {
  if (a.channel !== "instagram" || !a.approvedByOwner || a.status !== "queued")
    throw new HttpError(409, "Approve the exact Instagram draft before selecting it as the first send.");
  if (s.instagramFirstSendConfirmed) return;
  const prior = s.actions.find(x => x.id === s.instagramFirstSendActionId);
  if (prior && prior.id !== a.id && ["running", "uncertain"].includes(prior.status))
    throw new HttpError(409, "Verify the previous Instagram first send before authorizing another.");
  if (prior && s.firstTestActionId === prior.id && !["sent", "running", "uncertain"].includes(prior.status))
    s.firstTestActionId = a.id;
  s.instagramFirstSendActionId = a.id;
  s.instagramFirstSendSnapshot = instagramApprovalSnapshot(a);
}
export function confirmInstagramFirstSend(s: State, a: Action) {
  if (a.channel === "instagram" && a.id === s.instagramFirstSendActionId &&
      s.instagramFirstSendSnapshot === instagramApprovalSnapshot(a)) {
    s.instagramFirstSendConfirmed = true;
    delete s.instagramFirstSendSnapshot; // No extra retained copy of a confirmed DM.
  }
}
export function revokeInstagramConsent(s: State) {
  delete s.instagramFirstSendConfirmed;
  const prior = s.actions.find(a => a.id === s.instagramFirstSendActionId);
  // Revoking/re-enabling a permission must not erase an unresolved first send.
  if (!prior || !["running", "uncertain"].includes(prior.status)) {
    delete s.instagramFirstSendActionId; delete s.instagramFirstSendSnapshot;
  }
  for (const a of s.actions) if (a.channel === "instagram" && a.status === "queued") {
    a.status = "pending"; a.error = "Instagram permission changed. Review and approve again.";
  }
}
export function suppressionKeys(contact: Pick<Contact,"email"|"linkedinUrl"|"name"|"company"|"instagramUrl"|"instagramHandle">) {
  const values=[contact.email.trim().toLowerCase(),contact.linkedinUrl.replace(/\/$/,"").toLowerCase(),
    (contact.instagramUrl || (contact.instagramHandle ? `https://www.instagram.com/${contact.instagramHandle.replace(/^@/, "")}` : "")).replace(/\/$/,"").toLowerCase()].filter(Boolean);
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
