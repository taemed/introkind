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
  function account() {
    const links = all(document, 'a[aria-label="Your profile"][href]');
    if (links.length !== 1) throw new Error("The signed-in Instagram account could not be verified.");
    const u = new URL(links[0].getAttribute("href"), location.origin);
    const match = /^\/([a-z0-9._]{1,30})\/$/.exec(u.pathname);
    if (u.origin !== location.origin || !match || match[1] === task.instagramHandle)
      throw new Error("Instagram sender account is ambiguous.");
    return match[1];
  }
  function message(row) {
    const messageId = row.getAttribute("data-message-id"), sender = row.getAttribute("data-sender");
    const times = all(row, "time[datetime]"), bodies = all(row, "[data-message-text]");
    if (!/^[a-zA-Z0-9_-]{1,150}$/.test(messageId || "") || times.length !== 1 || bodies.length !== 1 ||
        row.querySelector('blockquote,[data-quoted-message],[role="row"],[data-message-id]') ||
        !/^\d{4}-\d\d-\d\dT.*Z$/.test(times[0].getAttribute("datetime") || "") ||
        !Number.isFinite(Date.parse(times[0].getAttribute("datetime"))) ||
        !text(bodies[0].innerText) || text(bodies[0].innerText).length > 15000)
      throw new Error("Instagram message markup or quoted history is unknown. Import manually.");
    return { messageId, sender, timestamp: new Date(times[0].getAttribute("datetime")).toISOString(), body: text(bodies[0].innerText) };
  }
  function proof(root) {
    const rows = transcript(root).map(message);
    const matches = rows.filter(m => m.sender === "self" && m.body === text(task.body));
    if (matches.length !== 1) throw new Error("No unique confirmed outgoing anchor. Import manually.");
    const thread = /^\/direct\/t\/([a-zA-Z0-9_-]{1,100})\/?$/.exec(location.pathname)?.[1];
    if (!thread) throw new Error("Instagram conversation identity is unknown.");
    return { account: account(), recipient: task.instagramHandle, thread,
      messageId: matches[0].messageId, timestamp: matches[0].timestamp };
  }
  function transcript(root) {
    const logs = all(root, '[role="log"][aria-label="Messages"]');
    if (logs.length !== 1 || logs[0].getAttribute("aria-busy") !== "false")
      throw new Error("Instagram message list is unknown or still loading. Import manually.");
    const rows = all(logs[0], '[role="row"]');
    if (!rows.length || rows.length > 200 || all(logs[0], "[data-message-id]").length !== rows.length)
      throw new Error("Instagram message rows are unknown or exceed the scan bound. Import manually.");
    return rows;
  }
  function gate() {
    if (!expected || expected[1] !== task.instagramHandle || !task.contactName?.trim() ||
        (stage !== "scan" && !["instagram_message", "reply", "followup"].includes(task.kind)) || !task.body?.trim() || task.body.length > 1000)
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
    if (stage === "scan") {
      const p = task.proof, panel = conversation();
      if (!p || !panel || location.pathname.replace(/\/$/, "") !== `/direct/t/${p.thread}` || account() !== p.account)
        throw new Error("Instagram sender account, recipient or conversation changed. Manual review required.");
      const actual = proof(panel.root);
      if (["account", "recipient", "thread", "messageId", "timestamp"].some(key => actual[key] !== p[key]))
        throw new Error("Instagram outgoing anchor changed. Import manually.");
      const rows = transcript(panel.root);
      if (!rows.length || rows.length > 200) throw new Error("Instagram conversation exceeds the bounded scan. Import manually.");
      const parsed = rows.map(message);
      if (new Set(parsed.map(m => m.messageId)).size !== parsed.length ||
          parsed.some(m => !["self", task.instagramHandle].includes(m.sender)))
        throw new Error("Instagram message sender is unknown. Import manually.");
      const messages = parsed.filter(m => m.sender === task.instagramHandle && Date.parse(m.timestamp) > Date.parse(p.timestamp))
        .sort((a, b) => a.timestamp.localeCompare(b.timestamp))
        .map(m => ({ ...m, direction: "incoming" }));
      if (messages.length > 50) throw new Error("Too many Instagram replies for a bounded scan. Import manually.");
      gate();
      if (!conversation() || account() !== p.account) throw new Error("Instagram account changed during scanning.");
      return { status: "checked", proof: actual, messages, detail: "Checked only the verified contacted Instagram conversation." };
    }
    if (stage === "prepare") {
      const senderAccount = account();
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
      if (account() !== senderAccount) throw new Error("Instagram sender account changed.");
      return { status: "prepared", senderAccount, detail: "Instagram handle, displayed name and exact draft checked. Nothing sent." };
    }
    if (stage !== "send" || !task.authorizedUntil || task.authorizedUntil < Date.now() || task.authorizedUntil > Date.now() + 10000)
      throw new Error("A fresh single-action send authorization is required.");
    const panel = conversation();
    if (!panel || !/^\/direct\/t\/[^/]+\/?$/.test(location.pathname))
      throw new Error("Instagram conversation or exact recipient changed. Nothing was sent.");
    const { root, editor } = panel;
    if (!task.senderAccount || account() !== task.senderAccount) throw new Error("Instagram sender account changed before sending.");
    if (value(editor) !== text(task.body) || outgoing(root).length)
      throw new Error("The approved draft changed or already exists. Nothing was sent.");
    const buttons = all(root, 'button,[role="button"]').filter(b => norm(b.textContent) === "send" && !b.disabled && b.getAttribute("aria-disabled") !== "true");
    if (buttons.length !== 1) throw new Error("No unique Instagram Send control was found.");
    // No await between this final identity/body/restriction check and click.
    gate();
    if (!conversation() || value(editor) !== text(task.body)) throw new Error("Recipient or draft changed before send.");
    buttons[0].click(); clicked = true;
    const confirmed = await wait(() => { gate(); const p = conversation(); return p && !value(p.editor) && outgoing(p.root).length > 0; });
    let confirmedProof;
    if (confirmed) { try { confirmedProof = proof(root); } catch { /* Confirmed delivery is not scan provenance. */ } }
    return confirmed ? { status: "sent", proof: confirmedProof, detail: "Instagram displayed the exact outgoing message and cleared the verified composer." } :
      { status: "uncertain", detail: "Instagram Send was clicked but outgoing delivery was not confirmed. Check Instagram; do not automatically retry." };
  } catch (e) {
    return { status: clicked ? "uncertain" : "failed", detail: e.message || "Instagram was not recognized. No delivery assumed." };
  }
}
