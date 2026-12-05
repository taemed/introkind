---
name: Offline UI verification
description: Avoid false missing-provider failures when rendering Vite components in Node.
---

Offline UI checks must use the same module export variant for state/context
libraries as the Vite-rendered components.

**Why:** React Query's CommonJS and ESM entry points can create separate provider
contexts in one Node process. A provider imported through CommonJS does not
satisfy components using the ESM context, producing a misleading missing-provider
error even when the application works.

**How to apply:** Keep React Query imports in offline Vite rendering checks on
the ESM path. Do not change app authentication or introduce a preview bypass to
work around a test-harness context mismatch.

Chrome permission mocks must also enforce user-gesture preconditions instead of
treating all asynchronous API calls as unrestricted.

**Why:** A generic promise-based mock allowed asynchronous status writes before
a gesture-gated permission request. Passing those checks did not establish that
the installed extension could complete that interaction.

**How to apply:** Invoke optional site-permission requests directly from the
user action, before optional asynchronous work. Model activation loss in offline
tests, and distinguish those checks from verification in installed Chrome. When
diagnosing a screenshot, compare the displayed release with the download being
tested; a workspace patch does not update a published download or an installed
unpacked extension.

Injected browser readers should return explicit serializable outcomes for
expected failures rather than depending on exception propagation.

**Why:** A direct function test can correctly see a thrown error while Chrome's
script-injection boundary supplies an empty result instead. That hides the
specific failure behind a generic import message.

**How to apply:** Test the reader-to-popup result protocol as well as the
reader's logic. Preserve useful failure details across that boundary, while
keeping unknown layouts and unverified account identities blocked.
