// Injected as a standalone function. Reads visible DOM only; never clicks,
// requests hidden APIs, reads cookies or starts outreach.
export function readOwnLinkedInProfile() {
  const visible = e => Boolean(e && e.getClientRects().length && getComputedStyle(e).visibility !== "hidden");
  const text = e => visible(e) ? (e.innerText || e.textContent || "").trim() : "";
  const norm = s => s.replace(/\s+/g, " ").trim().toLowerCase();
  if (location.origin !== "https://www.linkedin.com" ||
      !/^\/in\/[^/?#]+\/?$/.test(location.pathname) ||
      document.querySelector('iframe[src*="captcha"],[id*="captcha"],input[name="session_password"]') ||
      /verify your identity|security verification|account (?:is )?(?:temporarily )?restricted/i.test(document.body?.innerText || ""))
    throw new Error("Open your own LinkedIn profile after signing in directly. Stop and resolve any verification or restriction yourself.");
  const main = document.querySelector("main");
  const headings = [...(main?.querySelectorAll("h1") || [])].filter(visible);
  if (headings.length !== 1) throw new Error("The profile layout is not recognized. Nothing was imported.");
  const heading = headings[0], top = heading.closest("section") || heading.parentElement;
  const prefix = location.pathname.replace(/\/?$/, "/");
  const ownEditLink = [...main.querySelectorAll('a[href*="/edit/intro"]')].some(a => {
    if (!visible(a)) return false;
    try { const u = new URL(a.getAttribute("href"), location.origin); return u.origin === location.origin && u.pathname.startsWith(`${prefix}edit/intro`); }
    catch { return false; }
  });
  const ownControls = [...top.querySelectorAll("button")].filter(visible);
  const ownButtons = ownControls.some(b => norm(b.getAttribute("aria-label") || "") === "edit intro") &&
    ownControls.some(b => norm(text(b)) === "add profile section");
  if (!ownEditLink && !ownButtons)
    throw new Error("This cannot be verified as your own profile. Open Me → View profile. Other people's profiles will not be imported.");
  const name = text(heading).slice(0, 120);
  if (!name) throw new Error("Your visible profile name could not be read.");
  const headline = text(top.querySelector(".text-body-medium.break-words")).slice(0, 240);
  const sections = [];
  for (const section of main.querySelectorAll("section")) {
    const h = section.querySelector("h2");
    const title = norm(text(h?.querySelector('[aria-hidden="true"]') || h));
    if (!["about", "experience", "education"].includes(title)) continue;
    const body = section.querySelector(".inline-show-more-text") || section;
    const content = text(body);
    if (content) sections.push(content);
  }
  return {
    sourceUrl: `${location.origin}${prefix}`,
    suggestion: { name, headline, bio: sections.join("\n\n").slice(0, 4000) },
  };
}
