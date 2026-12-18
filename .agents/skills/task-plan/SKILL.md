---
name: task-plan
description: Plan a task that is not trivial before touching code. Gathers context with engkit, explores without editing and writes a one-page spec with engkit new spec. Use it at the start of a task, a feature or a fix that touches several files.
---

# Plan a task

Do not edit code in this skill: the result is a reviewed spec.

1. **Context, without reading whole documents.** Run `engkit pending list` and `engkit log --since 30d`. Look at the ADR index (`docs/DECISIONS.md` or `docs/DECISIONES.md`) and open only the ADRs the task touches.
2. **Explore.** Read the code that changes and its tests. If the search spans many files, use a read-only subagent so this context stays small.
3. **Write the spec.** `engkit new spec "<title>" --ticket <ticket>` and fill in, in one page:
   - **Goal** and **scope** (what is out).
   - **Plan** in small steps; each one leaves the project working and can be checked on its own.
   - **Verification**: the concrete commands or tests that show it is done.
   - **Open questions**: what you cannot decide. Those that affect the whole project go to `engkit new pendiente`.
4. **Stop and ask for a review.** Show the spec and wait for an OK before implementing. In a team, if the change is big, the spec goes first in its own pull request.

Then implement in a new session that reads only the spec, step by step, one commit per step. At the end, use the `task-done` skill.
