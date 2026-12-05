// Standalone, read-only DOM inspection. No scrolling, clicks, hidden APIs or cookies.
export function readLinkedInNetwork(request) {
  try {
    const visible = e => Boolean(e && e.getClientRects().length && getComputedStyle(e).visibility !== "hidden");
    const text = e => visible(e) ? (e.innerText || e.textContent || "").replace(/\s+/g, " ").trim() : "";
    const all = (root, selector) => [...root.querySelectorAll(selector)].filter(visible);
    const identity = raw => {
      try {
        const u = new URL(raw, location.origin);
        if (u.origin !== "https://www.linkedin.com" || u.username || u.password || !/^\/in\/[^/?#]+\/?$/.test(u.pathname)) return "";
        return `${u.origin}${u.pathname.replace(/\/?$/, "/").toLowerCase()}`;
      } catch { return ""; }
    };
    const pageUrl = `${location.origin}${location.pathname.replace(/\/?$/, "/")}`;
    const sourceUrl = request.kind === "prospect" ? identity(pageUrl) : pageUrl;
    if (location.origin !== "https://www.linkedin.com" || sourceUrl !== request.targetUrl || location.search ||
        document.querySelector('iframe[src*="captcha"],[id*="captcha"],input[name="session_password"],[role="dialog"]') ||
        /verify your identity|security verification|account (?:is )?(?:temporarily )?restricted|commercial use limit|you['’]ve reached (?:your|the) .*limit|upgrade to (?:premium|sales navigator) to (?:view|see)/i.test(document.body?.innerText || ""))
      throw new Error("Open the exact approved page. Resolve sign-in, dialogs, verification or restrictions yourself; nothing was read.");
    const accountLinks = all(document, 'header.global-nav a[href*="/in/"],#global-nav a[href*="/in/"],nav[aria-label="Primary Navigation"] a[href*="/in/"]')
      .filter(a => /view profile/i.test(text(a)) || /global-nav__me-(?:view-)?profile-link/.test(a.className || ""));
    const actorUrls = [...new Set(accountLinks.map(a => identity(a.getAttribute("href"))).filter(Boolean))];
    if (actorUrls.length !== 1) throw new Error("Open LinkedIn's Me menu so its View profile link is visible, then retry. The signed-in account cannot otherwise be verified.");
    const actorUrl = actorUrls[0];
    if (actorUrl !== request.accountUrl) return { actorUrl, sourceUrl, people: [] };
    const main = document.querySelector("main");
    if (!main || !visible(main)) throw new Error("The network page is not fully loaded or its layout is unknown.");
    if (request.kind === "connections") {
      if (location.pathname.replace(/\/?$/, "/") !== "/mynetwork/invite-connect/connections/") throw new Error("This is not your own connections page.");
      const cards = all(main, "li.mn-connection-card,[data-view-name='connections-card']");
      if (!cards.length) {
        const empty = main.querySelector(".mn-connections__empty-state");
        if (visible(empty) && /no connections yet|you haven.t connected/i.test(text(empty))) return { actorUrl, sourceUrl, people: [] };
        throw new Error("No recognized connection cards were found. Wait for loading; unknown markup is never treated as an empty network.");
      }
      const people = [], seen = new Set();
      for (const card of cards.slice(0, 1000)) {
        const urls = [...new Set(all(card, 'a[href*="/in/"]').map(a => identity(a.getAttribute("href"))).filter(Boolean))];
        const name = text(card.querySelector(".mn-connection-card__name,[data-test-id='connection-name']"));
        if (urls.length !== 1 || !name || urls[0] === actorUrl) throw new Error("A connection card has ambiguous identity. Nothing from this page was imported.");
        if (seen.has(urls[0])) continue;
        seen.add(urls[0]);
        people.push({ name: name.slice(0, 150), headline: text(card.querySelector(".mn-connection-card__occupation,[data-test-id='connection-headline']")).slice(0, 300), linkedinUrl: urls[0], degree: "first", mutuals: [] });
      }
      const known = new Set(request.knownUrls || []);
      return { actorUrl, sourceUrl, people: [...people.filter(p => !known.has(p.linkedinUrl)), ...people.filter(p => known.has(p.linkedinUrl))].slice(0, 100) };
    }
    if (request.kind !== "prospect" || identity(sourceUrl) !== request.targetUrl) throw new Error("This is not the approved prospect profile.");
    const names = all(main, "h1");
    if (names.length !== 1 || !text(names[0])) throw new Error("The prospect's profile identity could not be read.");
    const name = text(names[0]);
    if (request.targetName && name.toLowerCase() !== request.targetName.replace(/\s+/g, " ").trim().toLowerCase())
      throw new Error("The visible name differs from the approved contact. Review the contact before reading their relationship.");
    const top = names[0].closest("section") || names[0].parentElement;
    const degrees = all(top, ".distance-badge .dist-value,span.dist-value,[data-test-id='connection-degree']").map(e => {
      const label = (text(e) || e.getAttribute("aria-label") || "").toLowerCase().replace(/^·\s*/, "");
      return /^1st(?: degree connection)?$/.test(label) ? "first" : /^2nd(?: degree connection)?$/.test(label) ? "second" : /^3rd\+?(?: degree connection)?$/.test(label) ? "third_plus" : "unknown";
    });
    const recognized = [...new Set(degrees.filter(d => d !== "unknown"))];
    const degree = recognized.length === 1 && degrees.every(d => d === recognized[0]) ? recognized[0] : "unknown";
    const mutuals = [], seen = new Set();
    for (const group of all(main, "[data-view-name='profile-card-connection-insight'],[aria-label='Mutual connections'],.pv-top-card--list-bullet")) {
      if (!/mutual connection/i.test(text(group))) continue;
      for (const a of all(group, 'a[href*="/in/"]')) {
        const url = identity(a.getAttribute("href")), mutualName = text(a);
        if (!url || !mutualName || [actorUrl, request.targetUrl].includes(url) || seen.has(url)) continue;
        // Aggregate links such as "Jane and 12 others" are not a named identity.
        if (/\bmutual connections?\b|\bothers\b|\b\d+\b/i.test(mutualName)) continue;
        seen.add(url); mutuals.push({ name: mutualName.slice(0, 150), linkedinUrl: url });
      }
    }
    return { actorUrl, sourceUrl, people: [{
      name: name.slice(0, 150), headline: text(top.querySelector(".text-body-medium.break-words")).slice(0, 300),
      linkedinUrl: request.targetUrl, degree, mutuals: mutuals.slice(0, 20),
    }] };
  } catch (e) { return { error: String(e.message || "Network page could not be verified.").slice(0, 500) }; }
}
