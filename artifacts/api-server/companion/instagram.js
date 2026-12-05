// Runs ONLY in the user's visible signed-in tab. No private APIs, cookies,
// credentials, challenge solving, stealth or restriction bypass.
// Narrow English-language adapter. Unknown markup fails closed; offline
// fixtures are not evidence of current/live Instagram compatibility.
export async function instagramTask(task, stage) {
  let clicked = false;
  const norm = value => (value || "").replace(/\s+/g, " ").trim().toLowerCase();
  const text = value => (value || "").replace(/\r\n/g, "\n").trim();
  const visible = e => e && e.getClientRects().length > 0 && getComputedStyle(e).visibility !== "hidden";
  const all = (root, selector) => [...root.querySelectorAll(selector)].filter(visible);
  const wait = async fn => { for (let n = 0; n < 30; n++) { const v = fn(); if (v) return v; await new Promise(r => setTimeout(r, 300)); } return null; };
  const expected = /^https:\/\/www\.instagram\.com\/([a-z0-9._]{1,30})\/$/.exec(task.instagramUrl || "");
  function gate() {
    if (!expected || expected[1] !== task.instagramHandle || !task.contactName?.trim() ||
        !["instagram_message", "reply", "followup"].includes(task.kind) || !task.body?.trim() || task.body.length > 1000)
      throw new Error("Invalid approved Instagram identity or message. Nothing was sent.");
    if (location.hostname !== "www.instagram.com" ||
        /\/(accounts|challenge|checkpoint|consent)\b/.test(location.pathname) ||
        document.querySelector('input[type="password"],iframe[src*="captcha"],[id*="captcha"]'))
      throw new Error("Instagram sign-in or account verification required. Automation stopped.");
    if (document.documentElement.lang && !/^en\b/i.test(document.documentElement.lang))
      throw new Error("This experimental companion requires English-language Instagram.");
    if (/try again later|we restrict certain activity|suspicious activity|confirm (?:your|it.s you)|couldn.t send|message failed|action blocked|you can only send one|you can.t message this account/i.test(document.body?.innerText || ""))
      throw new Error("Instagram restriction or verification detected. Automation stopped.");
  }
  function profile() {
    if (location.pathname.toLowerCase().replace(/\/$/, "") !== `/${expected[1]}`)
      throw new Error("The opened Instagram profile differs from the approved handle.");
    const headers = all(document, "header");
    const header = headers.find(h => all(h, "h1,h2,span").some(e => norm(e.textContent) === norm(task.contactName)));
    if (!header) throw new Error("Could not verify the approved recipient's displayed profile name. Nothing was sent.");
    return header;
  }
  function conversation() {
    const editors = all(document, 'textarea[placeholder="Message..."],textarea[aria-label="Message"],[contenteditable="true"][role="textbox"]');
    if (editors.length !== 1) return null;
    const editor = editors[0], root = editor.closest('main,[role="main"],[role="dialog"]');
    if (!root) return null;
    // A matching name in the sidebar is not a recipient check. Require a
    // single profile identity in the active conversation's semantic header.
    const headers = all(root, "header");
    const header = headers.find(h => {
      const profiles = all(h, "a[href]").filter(a => {
        try { const u = new URL(a.getAttribute("href"), location.origin); return u.origin === location.origin && /^\/[a-z0-9._]{1,30}\/?$/i.test(u.pathname); }
        catch { return false; }
      });
      return profiles.length > 0 && profiles.every(a => {
        const u = new URL(a.getAttribute("href"), location.origin);
        return u.pathname.toLowerCase().replace(/\/$/, "") === `/${expected[1]}`;
      }) && all(h, "h1,h2,span,a").some(e => norm(e.textContent) === norm(task.contactName));
    });
    return header ? { root, editor, header } : null;
  }
  const value = editor => text("value" in editor ? editor.value : editor.innerText);
  function outgoing(root) {
    return all(root, '[role="row"][aria-label^="You sent"],[data-message-id][data-sender="self"]')
      .filter(row => text(row.innerText) === text(task.body) ||
        all(row, '[dir="auto"]').some(e => text(e.innerText) === text(task.body)));
  }
  try {
    gate();
    if (stage === "prepare") {
      const header = profile();
      const buttons = all(header, 'button,[role="button"],a').filter(b => norm(b.textContent) === "message" && !b.disabled);
      if (buttons.length !== 1) throw new Error("No unique direct Message control on this profile. Nothing was sent.");
      buttons[0].click();
      const panel = await wait(conversation); gate();
      if (!panel) throw new Error("The active Instagram conversation recipient could not be verified. Nothing was sent.");
      const { root, editor } = panel;
      if (outgoing(root).length) throw new Error("This message already appears as outgoing. Check for a duplicate.");
      if (value(editor)) throw new Error("An existing Instagram draft was found. It will not be overwritten.");
      editor.focus();
      if ("value" in editor) {
        const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")?.set;
        if (!setter) throw new Error("The composer is unsupported.");
        setter.call(editor, task.body);
      } else {
        const selection = getSelection(), range = document.createRange();
        range.selectNodeContents(editor); selection.removeAllRanges(); selection.addRange(range);
        if (!document.execCommand("insertText", false, task.body)) throw new Error("The composer refused the draft.");
      }
      editor.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText", data: task.body }));
      if (value(editor) !== text(task.body)) throw new Error("Instagram draft differs from the approved text.");
      return { status: "prepared", detail: "Instagram handle, displayed name and exact draft checked. Nothing sent." };
    }
    if (stage !== "send" || !task.authorizedUntil || task.authorizedUntil < Date.now() || task.authorizedUntil > Date.now() + 10000)
      throw new Error("A fresh single-action send authorization is required.");
    const panel = conversation();
    if (!panel || !/^\/direct\/t\/[^/]+\/?$/.test(location.pathname))
      throw new Error("Instagram conversation or exact recipient changed. Nothing was sent.");
    const { root, editor } = panel;
    if (value(editor) !== text(task.body) || outgoing(root).length)
      throw new Error("The approved draft changed or already exists. Nothing was sent.");
    const buttons = all(root, 'button,[role="button"]').filter(b => norm(b.textContent) === "send" && !b.disabled && b.getAttribute("aria-disabled") !== "true");
    if (buttons.length !== 1) throw new Error("No unique Instagram Send control was found.");
    // No await between this final identity/body/restriction check and click.
    gate();
    if (!conversation() || value(editor) !== text(task.body)) throw new Error("Recipient or draft changed before send.");
    buttons[0].click(); clicked = true;
    const confirmed = await wait(() => { gate(); const p = conversation(); return p && !value(p.editor) && outgoing(p.root).length > 0; });
    return confirmed ? { status: "sent", detail: "Instagram displayed the exact outgoing message and cleared the verified composer." } :
      { status: "uncertain", detail: "Instagram Send was clicked but outgoing delivery was not confirmed. Check Instagram; do not automatically retry." };
  } catch (e) {
    return { status: clicked ? "uncertain" : "failed", detail: e.message || "Instagram was not recognized. No delivery assumed." };
  }
}
