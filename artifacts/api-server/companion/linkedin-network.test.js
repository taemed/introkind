import test from "node:test";
import assert from "node:assert/strict";
import { runInNewContext } from "node:vm";
import { readLinkedInNetwork } from "./linkedin-network.js";

const own = "https://www.linkedin.com/in/synthetic-owner/";
const target = "https://www.linkedin.com/in/synthetic-person/";
const connections = "https://www.linkedin.com/mynetwork/invite-connect/connections/";
function inspect(options = {}) {
  const prospect = options.kind === "prospect";
  const node = (value = "") => ({
    textContent: value, innerText: value, className: "", getClientRects: () => [{}],
    querySelectorAll: () => [], querySelector: () => null, getAttribute: () => null,
  });
  const link = (name, href) => ({ ...node(name), getAttribute: key => key === "href" ? href : "" });
  const actor = link("View profile", options.otherAccount ? "https://www.linkedin.com/in/other-account/" : own);
  const degree = node(options.degree || "2nd");
  const top = {
    ...node(), querySelectorAll: () => options.noBadge ? [] : options.conflict ? [node("1st"), degree] : [degree],
    querySelector: () => node("Climate engineer"),
  };
  const heading = { ...node(options.name || "Synthetic Person"), closest: () => top };
  const mutual = link(options.aggregate ? "Synthetic Mutual and 12 others" : "Synthetic Mutual", "https://www.linkedin.com/in/synthetic-mutual/");
  const group = { ...node("1 mutual connection"), querySelectorAll: () => options.noMutualIdentity ? [] : [mutual] };
  const cards = Array.from({ length: options.cardCount || 1 }, (_, i) => {
    const url = i ? `https://www.linkedin.com/in/member-${i}/` : target;
    return {
      ...node(),
      querySelectorAll: () => options.ambiguous ? [link("One", url), link("Two", own)] : [link("Avatar", url), link("Name", url)],
      querySelector: selector => selector.includes("connection-card__name") ? node(i ? `Member ${i}` : "Synthetic Person") : node("Climate engineer"),
    };
  });
  const main = {
    ...node(), querySelectorAll: selector => selector === "h1" ? options.unknown ? [] : [heading]
      : selector.includes("connections-card") ? options.unknown ? [] : cards : [group],
  };
  const document = {
    body: node(options.restricted ? "Verify your identity" : options.body || ""),
    querySelector: selector => selector === "main" ? main : options.challenge ? {} : null,
    querySelectorAll: () => options.noActor ? [] : [actor],
  };
  const request = { kind: prospect ? "prospect" : "connections", targetUrl: prospect ? target : connections, targetName: prospect ? "Synthetic Person" : "", accountUrl: own, knownUrls: options.knownUrls || [] };
  const pathname = options.path || new URL(request.targetUrl).pathname;
  return runInNewContext(`(${readLinkedInNetwork.toString()})(request)`, {
    request, URL, document, location: { origin: options.origin || "https://www.linkedin.com", pathname, search: options.search || "" },
    getComputedStyle: () => ({ visibility: "visible" }),
  });
}
test("own connections page yields explicit first-degree observations and canonical identities", () => {
  const result = inspect();
  assert.equal(result.error, undefined);
  assert.equal(result.actorUrl, own);
  assert.equal(result.people.length, 1);
  assert.equal(result.people[0].degree, "first");
  assert.equal(result.people[0].linkedinUrl, target);
  assert.equal(result.people[0].mutuals.length, 0);
});
test("profile checks use explicit degree badges and individual named mutual URLs only", () => {
  for (const [badge, expected] of [["1st", "first"], ["2nd", "second"], ["3rd+", "third_plus"], ["3rd", "third_plus"]]) {
    const result = inspect({ kind: "prospect", degree: badge });
    assert.equal(result.error, undefined);
    assert.equal(result.people[0].degree, expected);
    assert.equal(result.people[0].mutuals[0].name, "Synthetic Mutual");
  }
  assert.equal(inspect({ kind: "prospect", aggregate: true }).people[0].mutuals.length, 0);
  assert.equal(inspect({ kind: "prospect", noMutualIdentity: true }).people[0].mutuals.length, 0);
  assert.equal(inspect({ kind: "prospect", noBadge: true }).people[0].degree, "unknown");
  assert.equal(inspect({ kind: "prospect", conflict: true }).people[0].degree, "unknown");
});
test("unknown markup, wrong target, ambiguous identity and challenges stop reads without guessing an empty network", () => {
  for (const options of [{ unknown: true }, { ambiguous: true }, { restricted: true }, { challenge: true }, { noActor: true },
    { origin: "https://attacker.example" }, { path: "/in/someone-else/" }, { search: "?unknown=1" }, { kind: "prospect", name: "Someone Else" },
    { body: "You've reached your commercial use limit" }, { body: "Upgrade to Premium to view more profiles" }])
    assert.ok(inspect(options).error, `must stop: ${JSON.stringify(options)}`);
  const changed = inspect({ otherAccount: true });
  assert.equal(changed.people.length, 0, "account mismatch returns only identity, never another account's network");
  assert.notEqual(changed.actorUrl, own);
});
test("reads are bounded and prioritize newly loaded connections, not repeated known rows", () => {
  const result = inspect({ cardCount: 110, knownUrls: [target] });
  assert.equal(result.people.length, 100);
  assert.notEqual(result.people[0].linkedinUrl, target);
  assert.doesNotMatch(readLinkedInNetwork.toString(), /\.click\s*\(|\bfetch\s*\(|document\.cookie|scrollIntoView|\.scrollTo\s*\(/);
});
