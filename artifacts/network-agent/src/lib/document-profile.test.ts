import test from "node:test";
import assert from "node:assert/strict";
import type { ProfileInput } from "@workspace/api-client-react";
import { mergeDocumentProfile } from "./document-profile";

const suggestion = {
  name: "Jordan Example",
  headline: "Software engineering student",
  bio: "I study software engineering and build TypeScript applications.",
};
function blankProfile(): ProfileInput {
  return {
    name: "", headline: "", bio: "", purpose: "job", stage: "Student",
    targetRoles: "Engineering leads", industries: "Software", geography: "London",
    tone: "warm", mode: "manual", dailyLimit: 3, maxFollowups: 1,
    exclusions: "My current employer", timezone: "Europe/London",
    onboardingComplete: false, liveEnabled: false,
  };
}
test("prefills all three empty fields without changing onboarding answers or live controls", () => {
  const profile = blankProfile();
  const result = mergeDocumentProfile(profile, suggestion);
  assert.deepEqual(result.profile, { ...profile, ...suggestion });
  assert.deepEqual(result.updated, ["name", "headline", "bio"]);
  assert.equal(profile.name, "");
  assert.equal(result.profile.liveEnabled, false);
  assert.equal(result.profile.onboardingComplete, false);
});
test("keeps user-written name, headline and bio", () => {
  const profile = { ...blankProfile(), name: "My preferred name", headline: "My own headline", bio: "My own introduction." };
  const result = mergeDocumentProfile(profile, suggestion);
  assert.deepEqual(result.profile, profile);
  assert.deepEqual(result.updated, []);
});
test("a new document updates untouched autofill but preserves intervening edits", () => {
  const first = mergeDocumentProfile(blankProfile(), suggestion);
  const edited = { ...first.profile, headline: "My edited headline" };
  const next = { name: "Jordan A. Example", headline: "A new headline", bio: "An updated factual bio." };
  const result = mergeDocumentProfile(edited, next, first.autofilled);
  assert.equal(result.profile.name, next.name);
  assert.equal(result.profile.headline, edited.headline);
  assert.equal(result.profile.bio, next.bio);
});
test("unknown document fields do not erase known values", () => {
  const first = mergeDocumentProfile(blankProfile(), suggestion);
  const result = mergeDocumentProfile(first.profile, { name: "", headline: "", bio: "" }, first.autofilled);
  assert.deepEqual(result.profile, first.profile);
  assert.deepEqual(result.updated, []);
});
