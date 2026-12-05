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
