import test from "node:test";
import assert from "node:assert/strict";
import { runInNewContext } from "node:vm";
import { readOwnLinkedInProfile } from "./linkedin-profile.js";

// Synthetic DOM fixtures do not prove compatibility with live LinkedIn.
function read(options = {}) {
  const node = value => ({
    innerText: value, textContent: value, getClientRects: () => [{}],
    querySelector: () => null, querySelectorAll: () => [], getAttribute: () => null,
  });
  const heading = node("Synthetic Owner"), headline = node("Synthetic engineer");
  const top = { querySelector: () => options.noHeadline ? null : headline, querySelectorAll: () => [] };
  heading.closest = () => top;
  const edit = { ...node(""), getAttribute: () => options.wrongEdit ? "/in/another-person/edit/intro/" : "/in/synthetic-owner/edit/intro/" };
  const section = { ...node("About\nSynthetic background."), querySelector: q => q === "h2" ? node("About") : null };
  const main = { ...node("Profile content"), querySelectorAll: q => q === "h1" ? options.unknown ? [] : [heading]
    : q === "section" ? [section] : options.notOwn ? [] : [edit] };
  const accountLink = url => ({ ...node("View profile"), className: "global-nav__me-profile-link", getAttribute: () => url });
  const document = {
    body: node(options.restricted ? "Verify your identity" : ""),
    querySelector: q => q === "main" ? options.roleMain ? null : main
      : q === '[role="main"]' ? options.roleMain ? main : null : options.challenge ? {} : null,
    querySelectorAll: () => options.accountUrl ? [accountLink(options.accountUrl), ...(options.ambiguousAccount ? [accountLink("https://www.linkedin.com/in/another-account/")] : [])] : [],
  };
  return runInNewContext(`(${readOwnLinkedInProfile.toString()})()`, {
    URL, document,
    location: { origin: options.origin || "https://www.linkedin.com", pathname: options.pathname || "/in/synthetic-owner/" },
    getComputedStyle: () => ({ visibility: "visible" }),
  });
}
test("read-only LinkedIn import extracts actual visible fields on a verified own profile", () => {
  const result = read();
  assert.equal(result.suggestion.name, "Synthetic Owner");
  assert.equal(result.suggestion.headline, "Synthetic engineer");
  assert.match(result.suggestion.bio, /Synthetic background/);
  assert.equal(result.sourceUrl, "https://www.linkedin.com/in/synthetic-owner/");
});
test("LinkedIn import rejects another profile, unknown layout, restrictions and challenges", () => {
  for (const options of [{ notOwn: true }, { wrongEdit: true }, { unknown: true }, { restricted: true }, { challenge: true }, { origin: "https://attacker.example" }, { pathname: "/checkpoint/" }])
    assert.ok(read(options).error, `Expected a serializable failure for ${JSON.stringify(options)}`);
});
test("the visible Me-menu account link verifies the exact own profile when edit controls differ", () => {
  const result=read({notOwn:true,accountUrl:"https://www.linkedin.com/in/synthetic-owner/?trk=nav",roleMain:true});
  assert.equal(result.error,undefined);
  assert.equal(result.suggestion.name,"Synthetic Owner");
  assert.equal(result.sourceUrl,"https://www.linkedin.com/in/synthetic-owner/");
  const closed=read({notOwn:true});
  assert.match(closed.error,/Me menu so View profile is visible/);
});
test("a mismatched or ambiguous Me-menu identity cannot import a profile, even when edit controls exist", () => {
  assert.match(read({accountUrl:"https://www.linkedin.com/in/another-account/"}).error,/does not match/);
  assert.match(read({accountUrl:"https://www.linkedin.com/in/synthetic-owner/",ambiguousAccount:true}).error,/ambiguous/);
  assert.match(read({notOwn:true,accountUrl:"https://attacker.example/in/synthetic-owner/"}).error,/could not be verified/);
});
test("unreadable fields remain blank and the reader contains no send or credential operation", () => {
  assert.equal(read({ noHeadline: true }).suggestion.headline, "");
  assert.doesNotMatch(readOwnLinkedInProfile.toString(), /\.click\s*\(|\bfetch\s*\(|document\.cookie|sessionStorage|localStorage/);
});
