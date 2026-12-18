---
name: task-done
description: Close a task that has a spec. Verifies, moves what has to stay to ADRs, the design, pending items or the log, runs engkit check and deletes the spec with engkit spec close. Use it when the implementation of a spec is ready.
---

# Close a task

1. **Verify.** Run every point of the Verification section of the spec. Tick a box only when you checked it; if something fails, fix it or say so, do not tick it.
2. **Move what has to stay** (the "On closing" section of the spec):
   - A new architecture decision → `engkit new adr "<title>"` (an accepted ADR is not edited: replace it with `--supersedes`).
   - A change to components or boundaries → update the current design.
   - A question still open that affects the whole project → `engkit new pendiente "<title>"`.
   - A pending item this task answered → put the answer in the ADR or the design and close it with `engkit pending close <ID>`.
   - A fact checked outside the code (a provider limit, an agreement) → `engkit new entrada "<title>"`. What the commit already says does not go in the log.
3. **Check the documents.** `engkit check` without errors.
4. **Delete the spec.** `engkit spec close <spec>`. Do not use `--force` unless a person approves it.
5. **Summarize for the pull request**, apart: what the agent did, what was verified and how, and what is still unverified.
