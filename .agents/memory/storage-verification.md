---
name: Private-storage verification
description: The verification boundary between signed uploads and server-side document access.
---

Verify both direct signed uploads and server-side metadata/download/delete
operations when changing storage dependencies or setup. A successful upload
does not establish that document extraction will work.

**Why:** During storage restoration, signed uploads worked while the storage
SDK failed on authenticated metadata access because it tried to discover a
Google Cloud project outside the provided Replit authentication flow.

**How to apply:** Preserve the provided sidecar authentication configuration.
When authenticated reads fail despite working signed uploads, investigate SDK
compatibility before asking for Google Cloud credentials or guessing project
IDs. Include private-access checks and browser CORS in the same storage smoke
check.
