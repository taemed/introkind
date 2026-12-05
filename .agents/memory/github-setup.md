---
name: GitHub setup boundaries
description: Recovering a partially completed first push without duplicating repositories or replacing Replit remotes.
---

Repository creation and local Git setup are not atomic in this environment. A local Git permission guard can stop remote configuration after GitHub has already created the repository.

**Why:** The initial GitHub export created the private repository successfully before local remote setup was blocked. A failed combined command did not mean that nothing changed.

**How to apply:** Check the remote repository before retrying creation, then resume only the incomplete step. Use the permission guard's documented opt-in only for Git changes the user authorized. Preserve Replit-managed remotes when adding a GitHub remote, and verify both repository privacy and remote commit identity after pushing.
