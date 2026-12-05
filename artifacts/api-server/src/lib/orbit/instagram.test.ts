import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { SaveProfileBody, CreateContactBody, CreateCampaignBody, DecideActionBody } from "@workspace/api-zod";
import { initialState, type Action, type State, now, canSend, approveInstagramFirstSend, confirmInstagramFirstSend, revokeInstagramConsent, suppressionKeys, workspace } from "./store";
import { defaults, fingerprint, verifyEvidence, groundedOutreach } from "./journey";
import { instagramIdentity } from "./instagram";
import { claimBrowserAction, authorizeBrowserAction } from "./browser-work";
import { ingestReply } from "./worker";

function fixture() {
  const s = initialState("offline-instagram");
  s.profile = { ...s.profile, name: "Synthetic Owner", onboardingComplete: true, liveEnabled: true,
    delegation: { ...defaults, approved: true, instagram: true } };
  s.device = { hash: "offline-device", lastSeen: now(), pairedAt: now() };
  s.campaigns = [{ id: "goal", title: "Meet creators", goal: "Learn about accessible design", audience: "Design founders",
    outcome: "A conversation", channel: "instagram", mode: "manual", targetCount: 2, status: "active",
    strategy: "Contact owner-verified people with an honest introduction.", strategyApproved: true, createdAt: now() }];
  s.contacts = [{ id: "person", campaignId: "goal", name: "Synthetic Person", company: "Synthetic Studio", role: "Founder",
    email: "", linkedinUrl: "", ...instagramIdentity("", "@synthetic_person"), rationale: "Relevant design experience",
    sourceUrl: "https://studio.example/team", score: 0, status: "new", excluded: false, createdAt: now() }];
  s.evidence = { person: { attested: true, identityQuote: "", roleQuote: "", fitReason: "", contactQuote: "", fingerprint: fingerprint(s.contacts[0]), verifiedAt: now() } };
  const a: Action = { id: "first-instagram", campaignId: "goal", campaignTitle: "Meet creators", contactId: "person",
    contactName: "Synthetic Person", kind: "instagram_message", channel: "instagram", recipientUrl: s.contacts[0].instagramUrl,
    subject: "", body: "Hello, could we talk about accessible design?", status: "queued", approvedByOwner: true,
    error: "", createdAt: now(), scheduledAt: now(), metadata: "{}" };
  s.actions = [a]; s.firstTestActionId = a.id;
  return { s, a };
}
test("Instagram identities require exact public profile URLs and matching handles", () => {
  assert.deepEqual(instagramIdentity("", "@Some_One"), { instagramUrl: "https://www.instagram.com/some_one/", instagramHandle: "some_one" });
  for (const value of ["http://www.instagram.com/person/", "https://instagram.com/person/", "https://www.instagram.com/direct/", "https://www.instagram.com/p/x", "https://www.instagram.com/person/?x=1", "https://www.instagram.com/person/#x", "https://www.instagram.com/a..b/"]) {
    assert.throws(() => instagramIdentity(value), value);
  }
  assert.throws(() => instagramIdentity("https://www.instagram.com/person/", "another"), /different/);
});
test("contracts add Instagram without requiring new fields on legacy contacts or profiles", () => {
  const { s } = fixture(), old = { ...s.contacts[0] }; delete old.instagramUrl; delete old.instagramHandle;
  assert.ok(CreateContactBody.safeParse(old).success);
  const delegation = { ...defaults, approved: true }; delete (delegation as { instagram?: boolean }).instagram;
  const parsed = SaveProfileBody.parse({ ...s.profile, delegation });
  assert.equal(parsed.delegation?.instagram, false);
  for (const channel of ["email", "linkedin", "instagram"]) assert.ok(CreateCampaignBody.safeParse({ ...s.campaigns[0], channel }).success);
  assert.ok(DecideActionBody.parse({ decision: "approve", approveInstagramFirstSend: true }).approveInstagramFirstSend);
  assert.equal(workspace(s).instagramFirstSendConfirmed, false);
});
test("existing email/LinkedIn evidence fingerprints are stable", () => {
  const c = fixture().s.contacts[0]; delete c.instagramUrl; delete c.instagramHandle;
  assert.equal(fingerprint(c), JSON.stringify([c.name, c.role, c.company, c.email, c.linkedinUrl, c.sourceUrl, c.rationale]));
});
test("owner evidence must quote the exact Instagram profile, not another channel", () => {
  const { s } = fixture(), c = s.contacts[0];
  const evidence = { attested: true, identityQuote: "Synthetic Person is our founder", roleQuote: "Founder at Synthetic Studio",
    fitReason: "Experience in accessible design relevant to the goal", contactQuote: "https://www.instagram.com/another/" };
  assert.throws(() => verifyEvidence(s, c, evidence), /exact published/);
  verifyEvidence(s, c, { ...evidence, contactQuote: `Published contact: ${c.instagramUrl}` });
});
test("LinkedIn/global first-send approval never enables Instagram implicitly", () => {
  const { s, a } = fixture();
  assert.throws(() => canSend(s, a), /Instagram's separate/);
  approveInstagramFirstSend(s, a); assert.doesNotThrow(() => canSend(s, a));
  a.body += " Changed.";
  assert.throws(() => canSend(s, a), /separate exact-recipient/);
  approveInstagramFirstSend(s, a); assert.doesNotThrow(() => canSend(s, a));
});
test("only the selected exact first Instagram action may run before confirmation", () => {
  const { s, a } = fixture(); approveInstagramFirstSend(s, a);
  const b = { ...a, id: "second" }; s.actions.push(b);
  a.status = "sent";
  // Completing the older global gate alone is insufficient for another Instagram send.
  assert.throws(() => canSend(s, b), /Instagram's separate/);
  confirmInstagramFirstSend(s, a);
  assert.equal(s.instagramFirstSendSnapshot, undefined);
  assert.doesNotThrow(() => canSend(s, b));
  a.status = "uncertain"; s.instagramFirstSendConfirmed = false;
  assert.throws(() => approveInstagramFirstSend(s, b), /previous Instagram/);
});
test("changing an unsent Instagram test keeps the global and channel test gates consistent", () => {
  const { s, a } = fixture(); approveInstagramFirstSend(s, a);
  const b = { ...a, id: "replacement-first" }; s.actions.push(b);
  approveInstagramFirstSend(s, b);
  assert.equal(s.firstTestActionId, b.id);
  assert.doesNotThrow(() => canSend(s, b));
  assert.throws(() => canSend(s, a), /first test/);
});
test("Manual requires exact approval; Auto requires channel permission and recipient evidence", () => {
  for (const mode of ["manual", "auto"] as const) {
    const { s, a } = fixture(); s.campaigns[0].mode = mode; approveInstagramFirstSend(s, a);
    a.approvedByOwner = false;
    if (mode === "manual") assert.throws(() => canSend(s, a), /Manual mode/);
    else assert.doesNotThrow(() => canSend(s, a));
    a.approvedByOwner = true;
    s.profile.delegation!.instagram = false;
    assert.throws(() => canSend(s, a), /boundaries/);
    s.profile.delegation!.instagram = true; delete s.evidence;
    assert.throws(() => canSend(s, a), /verification/);
  }
});
test("revoking permissions cannot discard an unresolved Instagram first send", () => {
  const { s, a } = fixture(); approveInstagramFirstSend(s, a);
  a.status = "uncertain"; revokeInstagramConsent(s);
  assert.equal(s.instagramFirstSendActionId, a.id);
  const another = { ...a, id: "another", status: "queued" as const };
  assert.throws(() => approveInstagramFirstSend(s, another), /previous Instagram/);
  a.status = "failed"; revokeInstagramConsent(s);
  assert.equal(s.instagramFirstSendActionId, undefined);
});
test("pause, exclusions, replies, limits, invalid kinds and changed recipients block Instagram", () => {
  const changes: ((s: State, a: Action) => void)[] = [
    s => { s.profile.liveEnabled = false; }, s => { s.campaigns[0].status = "paused"; },
    s => { s.campaigns[0].strategyApproved = false; }, s => { s.contacts[0].excluded = true; },
    s => { s.profile.exclusions = "synthetic_person"; },
    s => { s.contacts[0].instagramUrl = "https://www.instagram.com/someone_else/"; },
    (_s, a) => { a.contactName = "Wrong Person"; }, (_s, a) => { a.kind = "connection_request"; },
    (_s, a) => { a.body = "x".repeat(1001); },
    s => { s.profile.dailyLimit = 1; s.actions.push({ ...s.actions[0], id: "earlier", status: "sent" }); },
    s => { s.replies.push({ id: "r", contactId: "person", contactName: "Synthetic Person", body: "Hello", channel: "instagram", createdAt: now() }); },
  ];
  for (const change of changes) { const { s, a } = fixture(); approveInstagramFirstSend(s, a); change(s, a); assert.throws(() => canSend(s, a)); }
});
test("Instagram opt-outs suppress an identical profile across goals and after deletion", () => {
  const { s, a } = fixture(); approveInstagramFirstSend(s, a);
  s.contacts.push({ ...s.contacts[0], id: "other", campaignId: "other" });
  s.actions.push({ ...a, id: "other-action", contactId: "other" });
  ingestReply(s, { id: "r", contactId: "person", contactName: "Synthetic Person", body: "Stop messaging me", channel: "instagram", createdAt: now() });
  assert.ok(s.contacts.every(c => c.excluded)); assert.ok(s.actions.every(x => x.status === "rejected"));
  const keys = suppressionKeys(s.contacts[0]); s.contacts.splice(0, 1);
  assert.ok(keys.some(k => s.suppressed?.includes(k)));
});
test("browser authorization rechecks the full lease snapshot and revoked/pause state", () => {
  const changes: ((s: State, a: Action) => void)[] = [
    s => { delete s.device; }, s => { s.device!.hash = "replacement-device"; },
    s => { s.profile.liveEnabled = false; }, s => { s.profile.delegation!.instagram = false; },
    s => { s.campaigns[0].status = "paused"; }, (_s, a) => { a.body += " changed"; },
    s => { s.contacts[0].instagramHandle = "another"; }, (_s, a) => { a.leaseUntil = "2000-01-01T00:00:00Z"; },
  ];
  for (const change of changes) {
    const { s, a } = fixture(); approveInstagramFirstSend(s, a);
    const job = claimBrowserAction(s, a, "offline-device"); change(s, a);
    assert.throws(() => authorizeBrowserAction(s, a.id, job.leaseId, "offline-device"));
  }
  const { s, a } = fixture(); approveInstagramFirstSend(s, a);
  const job = claimBrowserAction(s, a, "offline-device");
  authorizeBrowserAction(s, a.id, job.leaseId, "offline-device");
  assert.ok(a.dispatchAuthorizedAt);
  assert.throws(() => authorizeBrowserAction(s, a.id, job.leaseId, "offline-device"), /already authorized/);
});
test("uncertain Instagram actions cannot be claimed or replayed automatically", () => {
  const { s, a } = fixture(); approveInstagramFirstSend(s, a); a.status = "uncertain";
  assert.throws(() => claimBrowserAction(s, a, "offline-device"), /not queued/);
});
test("Auto templates are Instagram DMs with an explicit recipient, never LinkedIn connection requests", () => {
  const { s } = fixture(); s.campaigns[0].mode = "auto";
  const a = groundedOutreach(s, s.contacts[0], "instagram_message")!;
  assert.equal(a.channel, "instagram"); assert.equal(a.recipientUrl, s.contacts[0].instagramUrl);
});
test("companion capabilities and interruption recovery never silently replay Instagram work", () => {
  const root = process.cwd().endsWith("api-server") ? process.cwd() : resolve("artifacts/api-server");
  const bg = readFileSync(resolve(root, "companion/background.js"), "utf8");
  assert.ok(bg.indexOf('if(s.current)') < bg.indexOf('api("/poll"'));
  assert.match(bg, /status:"uncertain"/);
  assert.match(bg, /channels:\["linkedin",\.\.\.\(instagramAllowed/);
  assert.match(bg, /permissions\.contains/);
  const manifest = JSON.parse(readFileSync(resolve(root, "companion/manifest.json"), "utf8"));
  assert.ok(!manifest.permissions.includes("cookies"));
  assert.ok(!manifest.host_permissions.some((s: string) => s.includes("instagram")));
  assert.ok(manifest.optional_host_permissions.includes("https://www.instagram.com/*"));
});
