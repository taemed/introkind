import test from "node:test";
import assert from "node:assert/strict";
import { initialState, now } from "./store";
import { requestProfileImport, pendingProfileImport, completeProfileImport, profileImportView } from "./linkedin-profile";
import { RequestLinkedInProfileImportBody, CompleteCompanionProfileImportBody } from "@workspace/api-zod";

function fixture(owner = "synthetic-owner") {
  const s = initialState(owner);
  s.device = { hash: `synthetic-device-${owner}`, pairedAt: now(), lastSeen: now() };
  return s;
}
function input(requestId: string) {
  return CompleteCompanionProfileImportBody.parse({
    requestId, status: "ready", detail: "Offline synthetic fixture.",
    sourceUrl: "https://www.linkedin.com/in/synthetic-owner/",
    suggestion: { name: "Synthetic Owner", headline: "Synthetic engineering role", bio: "Synthetic background." },
  });
}

test("LinkedIn profile reads need explicit consent and pairing, without enabling sending", () => {
  assert.equal(RequestLinkedInProfileImportBody.safeParse({ consent: false }).success, false);
  assert.equal(RequestLinkedInProfileImportBody.safeParse({}).success, false);
  const unpaired = initialState("unpaired");
  assert.throws(() => requestProfileImport(unpaired), /Pair the browser/);
  const s = fixture(), original = structuredClone(s.profile);
  const first = requestProfileImport(s);
  assert.equal(first.status, "pending");
  assert.equal(requestProfileImport(s).requestId, first.requestId);
  assert.deepEqual(s.profile, original);
  assert.equal("deviceHash" in first, false);
});
test("only the bound owner/device/request can complete a LinkedIn profile read", () => {
  const a = fixture("a"), b = fixture("b");
  const request = requestProfileImport(a);
  requestProfileImport(b);
  assert.throws(() => completeProfileImport(b, a.device!.hash, input(request.requestId)), /pairing was revoked/);
  assert.throws(() => completeProfileImport(b, b.device!.hash, input(request.requestId)), /own Introkind/);
  const original = structuredClone(a.profile);
  const result = completeProfileImport(a, a.device!.hash, input(request.requestId));
  assert.equal(result.status, "ready");
  assert.equal(result.suggestion?.name, "Synthetic Owner");
  assert.deepEqual(a.profile, original, "import is a suggestion, not an automatic server-side profile overwrite");
  assert.throws(() => completeProfileImport(a, a.device!.hash, input(request.requestId)), /already completed/);
});
test("expired, cancelled, re-paired and revoked profile reads fail closed", () => {
  for (const reason of ["expiry", "cancel", "repair", "revoke"]) {
    const s = fixture(), request = requestProfileImport(s), digest = s.device!.hash;
    if (reason === "expiry") s.linkedinImport!.expiresAt = "2000-01-01T00:00:00.000Z";
    if (reason === "cancel") delete s.linkedinImport;
    if (reason === "repair") s.device!.hash = "a-different-device";
    if (reason === "revoke") delete s.device;
    assert.throws(() => completeProfileImport(s, digest, input(request.requestId)));
    assert.equal(profileImportView(s).suggestion, undefined);
  }
});
test("invalid sources, empty names and oversize payloads are not imported", () => {
  for (const sourceUrl of ["https://attacker.example/in/synthetic-owner/", "https://www.linkedin.com/company/example/", "https://www.linkedin.com/in/synthetic-owner/?extra=data"]) {
    const s = fixture(), request = requestProfileImport(s);
    assert.throws(() => completeProfileImport(s, s.device!.hash, { ...input(request.requestId), sourceUrl }), /visible LinkedIn/);
    assert.equal(profileImportView(s).status, "pending");
  }
  const s = fixture(), request = requestProfileImport(s), payload = input(request.requestId);
  assert.throws(() => completeProfileImport(s, s.device!.hash, { ...payload, suggestion: { name: "", headline: "", bio: "" } }), /name could not be read/);
  assert.equal(CompleteCompanionProfileImportBody.safeParse({ ...payload, suggestion: { ...payload.suggestion, bio: "x".repeat(4001) } }).success, false);
});
test("failed imports contain no guessed profile and can be requested again", () => {
  const s = fixture(), request = requestProfileImport(s);
  completeProfileImport(s, s.device!.hash, { requestId: request.requestId, status: "failed", detail: "Own profile could not be verified." });
  assert.equal(profileImportView(s).status, "failed");
  assert.equal(profileImportView(s).suggestion, undefined);
  const next = requestProfileImport(s);
  assert.notEqual(next.requestId, request.requestId);
  assert.doesNotThrow(() => pendingProfileImport(s, s.device!.hash, next.requestId));
});
