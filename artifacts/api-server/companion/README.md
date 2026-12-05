# Introkind private companion

1. Visit `chrome://extensions`, enable Developer mode and choose **Load unpacked**.
2. Select this extracted directory.
3. Open Introkind → Connections → create a one-use pairing code.
4. Open the extension popup. Enter your Introkind HTTPS origin and pairing code.
5. Sign into LinkedIn directly in Chrome, with its interface language set to English.
6. Review a goal's strategy and sample people, activate it, and approve your first test recipient and exact message.
7. Only then explicitly enable live sending in Introkind Settings and Start the companion.

No LinkedIn credentials, cookies, session tokens, hidden APIs, verification
bypasses or third-party browser services are used. The extension stores only
its revocable Introkind device capability locally. It opens visible profile tabs,
verifies the exact approved URL/name, prepares the exact message, rechecks the
server authorization and submits the visible form. Chrome must remain open.

This is an experimental private prototype, not LinkedIn-approved. Its DOM
selectors may stop working if LinkedIn changes the interface. Unknown UI,
existing drafts, verification prompts, limits, unsupported language, premium
gates or unconfirmed delivery stop the action. It never retries uncertain
sends automatically. Check LinkedIn before explicitly retrying. Stop the
companion and use Introkind's Pause all if you want to halt work; an already
clicked send cannot be recalled.

Replies are checked on contacted profiles approximately every three minutes
when no outgoing job is ready. Only messages with an exact matching sender
are imported. Unsupported conversations must be recorded manually in Inbox.
This is not a guarantee of real-time inbox coverage; inspect LinkedIn during
the initial controlled tests.
