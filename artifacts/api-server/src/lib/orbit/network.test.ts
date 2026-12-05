import test from "node:test";
import assert from "node:assert/strict";
import { CompleteCompanionNetworkReadBody, RequestNetworkReadBody } from "@workspace/api-zod";
import { initialState, now, canSend, type State, type Action } from "./store";
import {
  requestNetworkRead, completeNetworkRead, networkDirectory, networkRelationship,
  networkIdentity, CONNECTIONS_URL, cancelNetworkRead, clearNetworkData, deleteNetworkRecord,
  assertNetworkConnectionRequest, freshFirstDegree, networkDraftContext, networkResearchContext,
} from "./network";

const account = "https://www.linkedin.com/in/synthetic-owner/";
const personUrl = "https://www.linkedin.com/in/synthetic-person/";
function fixture(owner = "synthetic-owner") {
  const s = initialState(owner);
  s.device = { hash: `device-${owner}`, pairedAt: now(), lastSeen: now() };
  s.linkedinAccount = { url: account, name: "Synthetic Owner", deviceHash: s.device.hash, verifiedAt: now() };
  s.contacts.push({ id: "person", campaignId: "goal", name: "Synthetic Person", role: "Engineer", company: "Synthetic Co", email: "", linkedinUrl: personUrl, rationale: "", sourceUrl: "", status: "new", score: 1, excluded: false, createdAt: now() });
  return s;
}
function result(s: State, degree: "first" | "second" | "third_plus" | "unknown" = "first") {
  const read = s.network!.read!;
  return CompleteCompanionNetworkReadBody.parse({
    requestId: read.requestId, status: "complete", detail: "Offline fixture.", actorUrl: account, sourceUrl: read.targetUrl,
    people: [{ name: "Synthetic Person", headline: "Climate engineer", linkedinUrl: personUrl, degree, mutuals: [] }],
  });
}
function importPerson(s: State, degree: "first" | "second" | "third_plus" | "unknown" = "first") {
  requestNetworkRead(s, { consent: true, kind: degree === "first" ? "connections" : "prospect", contactId: "person" });
  return completeNetworkRead(s, s.device!.hash, result(s, degree));
}
test("network reads require distinct consent, verified identity and a paired device; pending requests are not replaced", () => {
  assert.equal(RequestNetworkReadBody.safeParse({ consent: false, kind: "connections" }).success, false);
  const s = fixture(), original = structuredClone(s.profile);
  const unpaired = fixture(); delete unpaired.device;
  assert.throws(() => requestNetworkRead(unpaired, { consent: true, kind: "connections" }), /Pair/);
  const unverified = fixture(); delete unverified.linkedinAccount;
  assert.throws(() => requestNetworkRead(unverified, { consent: true, kind: "connections" }), /verify the account/);
  const read = requestNetworkRead(s, { consent: true, kind: "connections" });
  assert.equal(read.targetUrl, CONNECTIONS_URL);
  assert.equal("deviceHash" in read, false);
  assert.throws(() => requestNetworkRead(s, { consent: true, kind: "connections" }), /Finish or cancel/);
  assert.deepEqual(s.profile, original, "reading never changes live sending or delegation");
});
test("imports are account-private, deduplicated by canonical URL and partial snapshots never imply disconnection", () => {
  const a = fixture("a"), b = fixture("b");
  importPerson(a);
  assert.equal(networkDirectory(b).people.length, 0);
  assert.equal(networkIdentity("https://www.linkedin.com/in/Synthetic-Person"), personUrl);
  assert.equal(networkDirectory(a).people[0].degree, "first");
  const stableId = a.network!.people[0].id;
  importPerson(a);
  assert.equal(a.network!.people.length, 1);
  assert.equal(a.network!.people[0].id, stableId);
  requestNetworkRead(a, { consent: true, kind: "connections" });
  completeNetworkRead(a, a.device!.hash, { ...result(a), people: [] });
  assert.equal(a.network!.people.length, 1, "an empty loaded page never deletes prior observations");
});
test("wrong owner/device, expired, cancelled and re-paired reads cannot write observations", () => {
  for (const reason of ["device", "expired", "cancelled", "repaired", "revoked"]) {
    const s = fixture(), read = requestNetworkRead(s, { consent: true, kind: "connections" }), digest = s.device!.hash;
    const payload = result(s);
    if (reason === "expired") s.network!.read!.expiresAt = "2000-01-01T00:00:00.000Z";
    if (reason === "cancelled") cancelNetworkRead(s);
    if (reason === "repaired") s.device!.hash = "replacement-device";
    if (reason === "revoked") delete s.device;
    assert.throws(() => completeNetworkRead(s, reason === "device" ? "another-device" : digest, { ...payload, requestId: read.requestId }));
    assert.equal(s.network!.people.length, 0);
  }
  const a = fixture("a"), b = fixture("b");
  requestNetworkRead(a, { consent: true, kind: "connections" });
  requestNetworkRead(b, { consent: true, kind: "connections" });
  assert.throws(() => completeNetworkRead(b, b.device!.hash, result(a)));
});
test("account switches invalidate observer verification and cannot leak old network facts into a new account", () => {
  const s = fixture(); importPerson(s);
  requestNetworkRead(s, { consent: true, kind: "connections" });
  const response = completeNetworkRead(s, s.device!.hash, { ...result(s), actorUrl: "https://www.linkedin.com/in/other-account/" });
  assert.equal(response.status, "failed");
  assert.equal(networkDirectory(s).accountVerified, false);
  assert.equal(networkDirectory(s).people[0].stale, true);
  assert.equal(networkResearchContext(s, "climate engineer").length, 0);
  s.linkedinAccount = { ...s.linkedinAccount!, url: "https://www.linkedin.com/in/other-account/", verifiedAt: now() };
  assert.equal(networkDirectory(s).people.length, 0);
  assert.equal(networkRelationship(s, personUrl).degree, "unknown");
});
test("prospect reads match the exact approved URL and persist observed second/third/unknown degrees, not counts or inferred paths", () => {
  const s = fixture();
  requestNetworkRead(s, { consent: true, kind: "prospect", contactId: "person" });
  assert.throws(() => completeNetworkRead(s, s.device!.hash, { ...result(s, "second"), sourceUrl: CONNECTIONS_URL }), /approved network page/);
  const bad = result(s, "second");
  bad.people![0].linkedinUrl = "https://www.linkedin.com/in/not-the-target/";
  assert.throws(() => completeNetworkRead(s, s.device!.hash, bad), /approved prospect/);
  const good = result(s, "second");
  good.people![0].mutuals = [{ name: "Synthetic Mutual", linkedinUrl: "https://www.linkedin.com/in/synthetic-mutual/" }];
  completeNetworkRead(s, s.device!.hash, good);
  assert.equal(networkRelationship(s, personUrl).degree, "second");
  assert.equal(networkRelationship(s, personUrl).mutuals[0].name, "Synthetic Mutual");
  importPerson(s, "third_plus"); assert.equal(networkRelationship(s, personUrl).degree, "third_plus");
  importPerson(s, "unknown"); assert.equal(networkRelationship(s, personUrl).degree, "unknown");
  s.network!.people[0].observedAt = "2000-01-01T00:00:00.000Z";
  assert.equal(networkRelationship(s, personUrl).stale, true);
  assert.equal(networkDraftContext(s, personUrl).degree, "unknown");
});
test("first-degree facts block duplicate connection requests, even after an unknown recheck; explicit second-degree refresh releases the block", () => {
  const s = fixture(); importPerson(s);
  assert.equal(freshFirstDegree(s, personUrl), true);
  const connection = { kind: "connection_request", channel: "linkedin" };
  assert.throws(() => assertNetworkConnectionRequest(s, connection, personUrl), /first-degree/);
  assert.doesNotThrow(() => assertNetworkConnectionRequest(s, { kind: "linkedin_message", channel: "linkedin" }, personUrl));
  s.campaigns.push({ id: "goal", title: "Synthetic", goal: "Synthetic goal", audience: "Engineers", outcome: "A chat", channel: "linkedin", mode: "manual", targetCount: 1, status: "active", strategy: "Synthetic", strategyApproved: true, createdAt: now() });
  assert.throws(() => canSend(s, { ...connection, campaignId: "goal", contactId: "person" } as Action), /first-degree/);
  importPerson(s, "unknown");
  assert.equal(networkRelationship(s, personUrl).degree, "unknown");
  assert.throws(() => assertNetworkConnectionRequest(s, connection, personUrl), /first-degree/);
  importPerson(s, "second");
  assert.doesNotThrow(() => assertNetworkConnectionRequest(s, connection, personUrl));
});
test("network deletions invalidate reads without deleting campaign people or resetting usage limits", () => {
  const s = fixture(); importPerson(s);
  requestNetworkRead(s, { consent: true, kind: "connections" });
  const oldResult = result(s), peopleCount = s.contacts.length, budget = s.network!.budget!.count;
  deleteNetworkRecord(s, s.network!.people[0].id);
  assert.equal(s.network!.people.length, 0);
  assert.throws(() => completeNetworkRead(s, s.device!.hash, oldResult));
  assert.equal(s.contacts.length, peopleCount);
  assert.throws(() => deleteNetworkRecord(s, "not-owned"), /not found/);
  clearNetworkData(s);
  assert.equal(s.network!.budget!.count, budget);
  s.network!.budget!.count = 20;
  assert.throws(() => requestNetworkRead(s, { consent: true, kind: "connections" }), /20 requests/);
  s.network!.budget!.day = "2000-01-01";
  assert.doesNotThrow(() => requestNetworkRead(s, { consent: true, kind: "connections" }));
});
test("malformed sources, inferred list degrees, duplicate rows and oversize batches are rejected before writing", () => {
  const s = fixture(); requestNetworkRead(s, { consent: true, kind: "connections" });
  assert.throws(() => completeNetworkRead(s, s.device!.hash, result(s, "second")), /only direct/);
  const duplicate = result(s); duplicate.people!.push(duplicate.people![0]);
  assert.throws(() => completeNetworkRead(s, s.device!.hash, duplicate), /duplicate/);
  assert.equal(s.network!.people.length, 0);
  assert.equal(CompleteCompanionNetworkReadBody.safeParse({ ...result(s), people: Array(101).fill(result(s).people![0]) }).success, false);
  assert.equal(networkIdentity("https://www.linkedin.com.evil.test/in/synthetic-person/"), "");
  const full = fixture(); importPerson(full);
  const record = full.network!.people[0];
  full.network!.people = Array.from({ length: 500 }, (_, i) => ({ ...record, id: `id-${i}`, linkedinUrl: `https://www.linkedin.com/in/member-${i}/` }));
  requestNetworkRead(full, { consent: true, kind: "connections" });
  assert.throws(() => completeNetworkRead(full, full.device!.hash, result(full)), /directory is full/);
  assert.equal(full.network!.people.length, 500);
});
