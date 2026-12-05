import { z } from "zod/v4";
import { GetNetworkResponse, RequestNetworkReadBody, RequestNetworkReadResponse, CompleteCompanionNetworkReadBody } from "@workspace/api-zod";
import { type State, type Action, HttpError, findContact, id, now } from "./store";

type Directory = z.infer<typeof GetNetworkResponse>;
type Person = Directory["people"][number];
type Read = z.infer<typeof RequestNetworkReadResponse>;
export type NetworkState = {
  people: (Person & { lastFirstDegreeAt?: string })[];
  read?: Read & { deviceHash: string };
  budget?: { day: string; count: number };
};
export const CONNECTIONS_URL = "https://www.linkedin.com/mynetwork/invite-connect/connections/";
const MAX_RECORDS = 500, MAX_AGE = 30 * 86400000;

export function networkIdentity(value: string) {
  try {
    const u = new URL(value);
    if (u.origin !== "https://www.linkedin.com" || u.username || u.password ||
        !/^\/in\/[^/?#]+\/?$/.test(u.pathname) || u.search || u.hash) return "";
    return `${u.origin}${u.pathname.replace(/\/?$/, "/").toLowerCase()}`;
  } catch { return ""; }
}
export function networkAccountVerified(s: State) {
  const a = s.linkedinAccount;
  return Boolean(a && s.device?.hash === a.deviceHash && networkIdentity(a.url) &&
    Number.isFinite(Date.parse(a.verifiedAt)) && Date.now() - Date.parse(a.verifiedAt) < MAX_AGE);
}
function fresh(p: Person) { return Number.isFinite(Date.parse(p.observedAt)) && Date.now() - Date.parse(p.observedAt) < MAX_AGE; }
function personFor(s: State, url: string) {
  const key = networkIdentity(url);
  return key ? s.network?.people.find(p => p.accountUrl === s.linkedinAccount?.url && p.linkedinUrl === key) : undefined;
}
export function networkRelationship(s: State, url: string) {
  const p = personFor(s, url);
  return {
    degree: p?.degree || "unknown" as const, sourceUrl: p?.sourceUrl || "", observedAt: p?.observedAt || "",
    stale: Boolean(p && (!fresh(p) || !networkAccountVerified(s))), mutuals: p?.mutuals || [],
  };
}
export function connectionRequestBlock(s: State, url: string) {
  const p = personFor(s, url);
  if (!p || (p.degree !== "first" && !p.lastFirstDegreeAt)) return "";
  return !fresh(p) || !networkAccountVerified(s) || p.degree === "unknown"
    ? "This person was recorded as a first-degree connection. Recheck their relationship before requesting another connection."
    : "This person is an observed first-degree connection. Draft a LinkedIn message, not another connection request.";
}
export function freshFirstDegree(s: State, url: string) {
  const r = networkRelationship(s, url);
  return r.degree === "first" && !r.stale;
}
export function networkReadView(s: State): Read | undefined {
  const r = s.network?.read;
  if (!r) return;
  const revoked = !networkAccountVerified(s) || s.device?.hash !== r.deviceHash || s.linkedinAccount?.url !== r.accountUrl;
  const expired = Date.parse(r.expiresAt) <= Date.now();
  const status = r.status === "pending" ? revoked ? "revoked" : expired ? "expired" : "pending" : r.status;
  return RequestNetworkReadResponse.parse({
    ...r, status,
    detail: status === "revoked" ? "Account or paired browser changed. Verify your own profile again before reading."
      : status === "expired" ? "Read permission expired. Request a new read." : r.detail,
    knownUrls: (s.network?.people || []).filter(p => p.accountUrl === r.accountUrl).map(p => p.linkedinUrl),
  });
}
export function networkDirectory(s: State): Directory {
  const accountUrl = s.linkedinAccount?.url || "", verified = networkAccountVerified(s);
  return GetNetworkResponse.parse({
    paired: Boolean(s.device), accountVerified: verified, accountUrl,
    people: (s.network?.people || []).filter(p => p.accountUrl === accountUrl).map(p => ({ ...p, stale: !fresh(p) || !verified })),
    storedCount: s.network?.people.length || 0, maxRecords: MAX_RECORDS, read: networkReadView(s),
    notice: "Partial observations only, not a complete network map. First-degree imports never imply missing people disconnected. Second/third-degree and mutuals are shown only when explicitly observed. Observations become stale after 30 days.",
  });
}
export function requestNetworkRead(s: State, body: z.infer<typeof RequestNetworkReadBody>) {
  if (!s.device) throw new HttpError(409, "Pair your Chrome companion first.");
  if (!networkAccountVerified(s)) throw new HttpError(409, "Import your own LinkedIn profile using companion 0.5.0 to verify the account before reading connections.");
  if (networkReadView(s)?.status === "pending") throw new HttpError(409, "Finish or cancel the current network read first.");
  const contact = body.kind === "prospect" ? findContact(s, body.contactId || "") : undefined;
  const targetUrl = contact ? networkIdentity(contact.linkedinUrl) : CONNECTIONS_URL;
  if (!targetUrl) throw new HttpError(400, "This contact needs a valid exact LinkedIn profile URL.");
  if (targetUrl === s.linkedinAccount!.url) throw new HttpError(400, "Your own profile is not a prospect.");
  s.network ||= { people: [] };
  const day = now().slice(0, 10);
  if (s.network.budget?.day !== day) s.network.budget = { day, count: 0 };
  if (s.network.budget!.count >= 20) throw new HttpError(429, "The read-only network limit is 20 requests per UTC day. Try again after the reset.");
  s.network.budget!.count++;
  s.network.read = {
    requestId: id(), kind: body.kind, contactId: contact?.id || "", targetUrl, targetName: contact?.name || "",
    accountUrl: s.linkedinAccount!.url, deviceHash: s.device.hash, status: "pending",
    expiresAt: new Date(Date.now() + 600000).toISOString(), knownUrls: [],
    detail: "Open the approved LinkedIn page and Me menu, then choose Read approved network page in the companion. No outreach is enabled.",
  };
  return networkReadView(s)!;
}
export function pendingNetworkRead(s: State, digest: string, requestId?: string) {
  if (!s.device || s.device.hash !== digest) throw new HttpError(401, "Companion access was revoked.");
  const r = s.network?.read;
  if (!r || r.deviceHash !== digest || (requestId && requestId !== r.requestId) || networkReadView(s)?.status !== "pending")
    throw new HttpError(409, "No current approved network read belongs to this browser. Request a new read in Introkind.");
  if (r.kind === "prospect" && networkIdentity(findContact(s, r.contactId).linkedinUrl) !== r.targetUrl)
    throw new HttpError(409, "The contact's LinkedIn profile changed. Cancel this request and check the new profile.");
  return r;
}
export function completeNetworkRead(s: State, digest: string, input: z.infer<typeof CompleteCompanionNetworkReadBody>) {
  const r = pendingNetworkRead(s, digest, input.requestId);
  if (input.status === "failed") {
    r.status = "failed"; r.detail = input.detail || "The page could not be verified. Nothing was imported.";
    return networkReadView(s)!;
  }
  const actor = networkIdentity(input.actorUrl || "");
  if (!actor) throw new HttpError(400, "The signed-in account could not be verified.");
  if (actor !== r.accountUrl) {
    s.linkedinAccount!.verifiedAt = "";
    r.status = "failed"; r.detail = "LinkedIn account changed. Nothing was imported. Verify your own profile again.";
    return networkReadView(s)!;
  }
  if (input.sourceUrl !== r.targetUrl) throw new HttpError(400, "This is not the approved network page.");
  if (!input.people) throw new HttpError(400, "The companion returned no observation result.");
  if (r.kind === "prospect" && input.people.length !== 1) throw new HttpError(400, "A prospect check must return exactly one matching profile.");
  const observedAt = now();
  const incoming = input.people.map(p => {
    const linkedinUrl = networkIdentity(p.linkedinUrl);
    if (!linkedinUrl || linkedinUrl === actor || !p.name.trim()) throw new HttpError(400, "An observation has an invalid person or own-profile identity.");
    if (r.kind === "prospect" && linkedinUrl !== r.targetUrl) throw new HttpError(400, "The observation is not the approved prospect.");
    if (r.kind === "connections" && (p.degree !== "first" || p.mutuals.length)) throw new HttpError(400, "Your connections list can establish only direct connections, not inferred mutuals or other degrees.");
    const mutuals = p.mutuals.map(m => {
      const url = networkIdentity(m.linkedinUrl);
      if (!url || [actor, linkedinUrl].includes(url)) throw new HttpError(400, "A named mutual connection has an invalid profile identity.");
      return { name: m.name.trim(), linkedinUrl: url };
    }).filter((m, i, all) => all.findIndex(x => x.linkedinUrl === m.linkedinUrl) === i);
    const old = s.network!.people.find(x => x.accountUrl === actor && x.linkedinUrl === linkedinUrl);
    return {
      id: old?.id || id(), name: p.name.trim(), headline: p.headline.trim(), linkedinUrl,
      accountUrl: actor, degree: p.degree, mutuals, sourceUrl: r.targetUrl, observedAt, stale: false,
      sourceType: r.kind === "connections" ? "connections_list" as const : "profile" as const,
      lastFirstDegreeAt: p.degree === "first" ? observedAt : p.degree === "unknown" ? old?.lastFirstDegreeAt || (old?.degree === "first" ? old.observedAt : undefined) : undefined,
    };
  });
  if (new Set(incoming.map(p => p.linkedinUrl)).size !== incoming.length) throw new HttpError(400, "The read contains duplicate profile identities.");
  const retained = s.network!.people.filter(p => p.accountUrl !== actor || !incoming.some(x => x.linkedinUrl === p.linkedinUrl));
  if (retained.length + incoming.length > MAX_RECORDS) throw new HttpError(409, "The network directory is full (500 records across accounts). Delete records or clear old imports before reading more.");
  s.network!.people = [...incoming, ...retained];
  r.status = "complete"; r.detail = `Saved ${incoming.length} observed ${r.kind === "connections" ? "direct connections from this partial page" : "profile relationship"}. Nothing was sent.`;
  return networkReadView(s)!;
}
export function networkDraftContext(s: State, url: string) {
  const relation = networkRelationship(s, url);
  return relation.stale ? { degree: "unknown", reason: "Relationship evidence is stale or the observer account is unverified." } : relation;
}
export function networkResearchContext(s: State, audience: string) {
  if (!networkAccountVerified(s)) return [];
  const terms = audience.toLowerCase().match(/[a-z]{4,}/g) || [];
  return (s.network?.people || []).filter(p => p.accountUrl === s.linkedinAccount?.url && fresh(p) &&
    ["first", "second"].includes(p.degree) && terms.some(t => `${p.name} ${p.headline}`.toLowerCase().includes(t))).slice(0, 20)
    .map(p => ({ name: p.name, headline: p.headline, linkedinUrl: p.linkedinUrl, ...networkDraftContext(s, p.linkedinUrl) }));
}
export function assertNetworkConnectionRequest(s: State, a: Pick<Action, "kind" | "channel">, url: string) {
  if (a.channel === "linkedin" && a.kind === "connection_request") {
    const reason = connectionRequestBlock(s, url);
    if (reason) throw new HttpError(409, reason);
  }
}
export function cancelNetworkRead(s: State) { if (s.network) delete s.network.read; }
export function clearNetworkData(s: State) {
  if (s.network) { s.network.people = []; delete s.network.read; }
}
export function deleteNetworkRecord(s: State, personId: string) {
  if (!s.network?.people.some(p => p.id === personId)) throw new HttpError(404, "Network person not found.");
  s.network.people = s.network.people.filter(p => p.id !== personId);
  delete s.network.read;
}
