import { randomBytes } from "node:crypto";
import { type State, type Action, canSend, findAction, findContact, findCampaign, HttpError, now } from "./store";
import { fingerprint, reserve } from "./journey";

export type BrowserChannel = "linkedin" | "instagram";
export function browserSnapshot(s: State, a: Action) {
  const c = findCampaign(s, a.campaignId);
  return JSON.stringify([a.id, a.kind, a.channel, a.body, a.subject, a.metadata,
    a.recipientUrl, a.contactName, fingerprint(findContact(s, a.contactId)),
    c.goal, c.audience, c.mode, c.strategy, c.strategyApproved]);
}
export function assertBrowserDevice(s: State, digest: string) {
  if (!s.device || s.device.hash !== digest) throw new HttpError(401, "Companion access revoked.");
}
export function claimBrowserAction(s: State, a: Action, digest: string) {
  assertBrowserDevice(s, digest);
  if (!["linkedin", "instagram"].includes(a.channel) || a.status !== "queued")
    throw new HttpError(409, "This is not queued browser work.");
  canSend(s, a);
  a.status = "running"; a.leaseId = randomBytes(16).toString("hex");
  a.leaseUntil = new Date(Date.now() + 180000).toISOString(); a.completedAt = now();
  a.browserSnapshot = browserSnapshot(s, a); delete a.dispatchAuthorizedAt;
  const c = findContact(s, a.contactId);
  return { id: a.id, channel: a.channel, kind: a.kind, body: a.body, subject: a.subject,
    linkedinUrl: c.linkedinUrl, instagramUrl: c.instagramUrl || "", instagramHandle: c.instagramHandle || "",
    contactName: c.name, leaseId: a.leaseId };
}
export function authorizeBrowserAction(s: State, actionId: string, leaseId: string, digest: string) {
  assertBrowserDevice(s, digest);
  const a = findAction(s, actionId);
  if (!["linkedin", "instagram"].includes(a.channel) || a.status !== "running" || a.leaseId !== leaseId ||
      !a.leaseUntil || Date.parse(a.leaseUntil) <= Date.now() || a.dispatchAuthorizedAt)
    throw new HttpError(409, "This action lease expired or was already authorized.");
  if (a.browserSnapshot !== browserSnapshot(s, a))
    throw new HttpError(409, "The approved message, recipient or goal changed. Nothing may be sent.");
  canSend(s, a);
  reserve(s, 0, 1);
  a.dispatchAuthorizedAt = now();
}
