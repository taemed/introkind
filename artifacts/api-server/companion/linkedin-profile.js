// Injected as a standalone function. Reads visible DOM only; never clicks,
// requests hidden APIs, reads cookies or starts outreach.
export function readOwnLinkedInProfile() {
  try {
  const visible = e => Boolean(e && e.getClientRects().length && getComputedStyle(e).visibility !== "hidden");
  const text = e => visible(e) ? (e.innerText || e.textContent || "").trim() : "";
  const norm = s => s.replace(/\s+/g, " ").trim().toLowerCase();
  const identity = raw => {
    try {
      const u = new URL(raw, location.origin);
      if (u.origin !== "https://www.linkedin.com" || u.username || u.password || !/^\/in\/[^/?#]+\/?$/.test(u.pathname)) return "";
      return `${u.origin}${u.pathname.replace(/\/?$/, "/").toLowerCase()}`;
    } catch { return ""; }
  };
  if (location.origin !== "https://www.linkedin.com" ||
      !/^\/in\/[^/?#]+\/?$/.test(location.pathname) ||
      document.querySelector('iframe[src*="captcha"],[id*="captcha"],input[name="session_password"],[role="dialog"]') ||
      /verify your identity|security verification|account (?:is )?(?:temporarily )?restricted|commercial\s+use\s+limit|upgrade to (?:premium|sales navigator) to (?:view|see)/i.test(document.body?.innerText || ""))
    throw new Error("Open your own LinkedIn profile after signing in directly. Stop and resolve any verification or restriction yourself.");
  const main = document.querySelector("main") || document.querySelector('[role="main"]');
  if (!visible(main)) throw new Error("LinkedIn's profile content has not loaded or its layout is not recognized. Wait for the page to finish loading, then retry.");
  const headings = [...(main?.querySelectorAll("h1") || [])].filter(visible);
  if (headings.length !== 1) throw new Error("The profile layout is not recognized. Nothing was imported.");
  const heading = headings[0], top = heading.closest("section") || heading.parentElement;
  const prefix = location.pathname.replace(/\/?$/, "/");
  const accountLinks = [...document.querySelectorAll('header.global-nav a[href*="/in/"],#global-nav a[href*="/in/"],nav[aria-label="Primary Navigation"] a[href*="/in/"]')]
    .filter(a => visible(a) && (/view profile/i.test(text(a)) || /global-nav__me-(?:view-)?profile-link/.test(a.className || "")));
  const accounts = [...new Set(accountLinks.map(a => identity(a.getAttribute("href"))).filter(Boolean))];
  if (accounts.length > 1) throw new Error("The signed-in account is ambiguous. Close account-switching menus, open Me → View profile, and retry.");
  if (accounts.length === 1 && accounts[0] !== identity(`${location.origin}${prefix}`))
    throw new Error("This profile does not match the signed-in account's View profile link. Open your own profile through Me → View profile. Nothing was imported.");
  const ownEditLink = [...main.querySelectorAll('a[href*="/edit/intro"]')].some(a => {
    if (!visible(a)) return false;
    try { const u = new URL(a.getAttribute("href"), location.origin); return u.origin === location.origin && u.pathname.startsWith(`${prefix}edit/intro`); }
    catch { return false; }
  });
  const ownControls = [...top.querySelectorAll("button")].filter(visible);
  const ownButtons = ownControls.some(b => ["edit intro", "edit introduction"].includes(norm(b.getAttribute("aria-label") || ""))) &&
    ownControls.some(b => norm(text(b)) === "add profile section");
  if (!ownEditLink && !ownButtons && accounts.length !== 1)
    throw new Error("Your own profile could not be verified from its edit controls. Keep your profile open, open LinkedIn's Me menu so View profile is visible, then reopen this extension and retry. Other people's profiles will not be imported.");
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
  } catch (e) {
    // Throwing from executeScript can arrive as an empty result in Chrome.
    // Return a serializable failure so the popup can show the actual reason.
    return { error: String(e.message || "LinkedIn profile inspection failed. Nothing was imported.").slice(0, 500) };
  }
}
