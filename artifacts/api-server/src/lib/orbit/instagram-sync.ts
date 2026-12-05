import { randomBytes, createHash } from "node:crypto";
import { z } from "zod/v4";
import { type State, type Action, HttpError, now, id, findContact } from "./store";
import { rules, evidenceStatus, reserve } from "./journey";
import { instagramIdentity } from "./instagram";
import { ingestReply } from "./worker";

const handle = z.string().regex(/^[a-z0-9._]{1,30}$/);
export const instagramProofSchema = z.object({
  account: handle, recipient: handle, thread: z.string().regex(/^[a-zA-Z0-9_-]{1,100}$/),
  messageId: z.string().regex(/^[a-zA-Z0-9_-]{1,150}$/), timestamp: z.iso.datetime(),
});
export const instagramScanResult = z.object({
  leaseId: z.string(), status: z.enum(["checked", "failed"]),
  detail: z.string().max(1000),
  proof: instagramProofSchema.optional(),
  messages: z.array(z.object({
    messageId: z.string().regex(/^[a-zA-Z0-9_-]{1,150}$/), timestamp: z.iso.datetime(),
    sender: handle, direction: z.literal("incoming"), body: z.string().trim().min(1).max(15000),
  })).max(50).default([]),
});
function enabled(s: State, digest: string) {
  if (!s.device || s.device.hash !== digest || !s.profile.liveEnabled ||
      !rules(s).approved || !rules(s).instagram || !s.instagramFirstSendConfirmed)
    throw new HttpError(409, "Instagram scanning paused or permission revoked.");
  if(s.actions.some(a=>a.status==="running"&&["instagram","linkedin"].includes(a.channel)))
    throw new HttpError(409, "Wait for the current browser action before scanning.");
}
export function saveInstagramProof(s: State, a: Action, value: unknown) {
  const parsed = instagramProofSchema.safeParse(value);
  if (!parsed.success) return; // Delivery confirmation alone does not establish scan provenance.
  const p = parsed.data, c = findContact(s, a.contactId), ts = Date.parse(p.timestamp);
  if (p.account === p.recipient || p.recipient !== c.instagramHandle || a.recipientUrl !== c.instagramUrl ||
      !a.dispatchAuthorizedAt || ts < Date.parse(a.dispatchAuthorizedAt) - 5000 || ts > Date.now() + 5000) return;
  a.instagramProof = p;
}
function target(s: State, contactId: string) {
  const c = findContact(s, contactId), goal = s.campaigns.find(g => g.id === c.campaignId);
  const identity = instagramIdentity(c.instagramUrl, c.instagramHandle);
  if (!identity.instagramHandle || c.instagramHandle !== identity.instagramHandle ||
      c.instagramUrl !== identity.instagramUrl || c.excluded || goal?.status !== "active" ||
      goal.channel !== "instagram" || !goal.strategyApproved || evidenceStatus(s, c) !== "verified_by_owner")
    throw new HttpError(409, "Instagram identity, evidence or goal needs manual review.");
  // Duplicate identities are ambiguous even if only one goal has sent so far.
  if (s.contacts.filter(x => x.instagramHandle === c.instagramHandle || x.instagramUrl === c.instagramUrl).length !== 1)
    throw new HttpError(409, "This Instagram handle occurs in multiple goals. Import into the correct goal manually.");
  const sent = s.actions.filter(a => a.contactId === c.id && a.channel === "instagram" && a.status === "sent")
    .sort((a, b) => (a.completedAt || a.createdAt).localeCompare(b.completedAt || b.createdAt));
  const anchor = sent[0], proof = anchor?.instagramProof;
  if (!anchor || !proof || anchor.recipientUrl !== c.instagramUrl || proof.recipient !== c.instagramHandle ||
      anchor.contactName !== c.name || sent.some(a => a.instagramProof &&
        (a.instagramProof.account !== proof.account || a.instagramProof.thread !== proof.thread)))
    throw new HttpError(409, "Confirmed outreach has no unique account/thread provenance. Import manually; do not resend.");
  return { c, anchor, proof };
}
function snapshot(s: State, contactId: string) {
  const t = target(s, contactId);
  return JSON.stringify([s.profile.id, t.c, s.evidence?.[contactId], t.anchor, s.campaigns.find(g => g.id === t.c.campaignId)]);
}
export function claimInstagramScan(s: State, digest: string) {
  enabled(s, digest);
  const sync = s.instagramSync ||= {};
  if (sync.error || (sync.nextCheck && Date.parse(sync.nextCheck) > Date.now())) return;
  if (sync.lease && sync.lease.expires > Date.now()) return;
  if (sync.lease) {
    sync.error = "Instagram scan was interrupted or expired. Review, then re-pair the companion to resume.";
    delete sync.lease;
    return;
  }
  const eligible = s.contacts.filter(c => { try { target(s, c.id); return true; } catch { return false; } });
  if (!eligible.length) return;
  const c = eligible[(sync.cursor || 0) % eligible.length], t = target(s, c.id);
  reserve(s, 0, 1, "sync");
  sync.cursor = (sync.cursor || 0) + 1;
  sync.nextCheck = new Date(Date.now() + 180000).toISOString();
  sync.lease = { id: randomBytes(16).toString("hex"), device: digest, contactId: c.id,
    actionId: t.anchor.id, snapshot: snapshot(s, c.id), expires: Date.now() + 60000 };
  return { channel: "instagram", leaseId: sync.lease.id, contactId: c.id, contactName: c.name,
    instagramUrl: c.instagramUrl, instagramHandle: c.instagramHandle, proof: t.proof, body: t.anchor.body };
}
export function authorizeInstagramScan(s: State, digest: string, leaseId: string) {
  enabled(s, digest);
  const sync = s.instagramSync, lease = sync?.lease;
  if (!sync || !lease || lease.id !== leaseId || lease.device !== digest || lease.expires <= Date.now())
    throw new HttpError(409, "Instagram scan expired or belongs to another companion.");
  if (snapshot(s, lease.contactId) !== lease.snapshot) throw new HttpError(409, "Instagram conversation changed during scanning. Import manually.");
  return {sync,lease};
}
export function ingestInstagramScan(s: State, digest: string, input: z.infer<typeof instagramScanResult>) {
  const {sync,lease}=authorizeInstagramScan(s,digest,input.leaseId);
  delete sync.lease;
  sync.lastCheck = now();
  if (input.status === "failed") { sync.error = input.detail || "Unknown Instagram markup. Manual review required."; return 0; }
  const { c, proof, anchor } = target(s, lease.contactId);
  if (!input.proof || (["account", "recipient", "thread", "messageId", "timestamp"] as const)
      .some(key => input.proof![key] !== proof[key])) {
    sync.error = "Instagram account, recipient or thread changed. Manual review required.";
    throw new HttpError(409, sync.error);
  }
  const messages = [...input.messages].sort((a, b) => a.timestamp.localeCompare(b.timestamp));
  if (messages.some(m => m.sender !== proof.recipient || Date.parse(m.timestamp) <= Math.max(Date.parse(proof.timestamp),Date.parse(anchor.dispatchAuthorizedAt || proof.timestamp)) ||
      Date.parse(m.timestamp) > Date.now() + 5000 || m.messageId === proof.messageId) ||
      new Set(messages.map(m => m.messageId)).size !== messages.length)
    throw new HttpError(409, "Unverified Instagram message provenance. Import manually.");
  let count = 0;
  for (const m of messages) {
    const providerId = "instagram:" + createHash("sha256").update(JSON.stringify([s.profile.id, proof.account, proof.thread, m.messageId])).digest("hex");
    const existing = s.replies.find(r => r.providerId === providerId);
    if (existing && (existing.body !== m.body || existing.createdAt !== m.timestamp || existing.contactId !== c.id))
      throw new HttpError(409, "Instagram message changed since its earlier scan. Review manually.");
  }
  for (const m of messages) {
    const providerId = "instagram:" + createHash("sha256").update(JSON.stringify([s.profile.id, proof.account, proof.thread, m.messageId])).digest("hex");
    if (ingestReply(s, { id: id(), contactId: c.id, contactName: c.name, channel: "instagram",
      body: m.body, createdAt: m.timestamp, providerId, threadId: proof.thread })) count++;
  }
  return count;
}

export function instagramSyncDetail(s: State) {
  return `Experimental · offline-fixture verified only · live compatibility unverified. ${
    !s.device ? "Companion disconnected." : Date.now() - Date.parse(s.device.lastSeen) >= 90000 ? "Companion offline." :
    !rules(s).instagram || !rules(s).approved || !s.profile.liveEnabled ? "Scanning paused or Instagram consent disabled." :
    "Only uniquely verified conversations with confirmed account/thread outreach provenance can be checked."
  } Last check: ${s.instagramSync?.lastCheck || "never"}. ${s.instagramSync?.error || ""} Unknown/legacy threads require explicit manual import in Inbox.`;
}
