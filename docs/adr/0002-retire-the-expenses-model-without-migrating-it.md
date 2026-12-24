---
id: ADR-0002
status: accepted
date: 2026-12-24
owner: Daniel Quan Cruz
source:
supersedes:
superseded_by:
---

# ADR-0002: Retire the expenses model without migrating it

## Context

`Transaction`, `RecurringRule` and `Debt` replace `expenses`. [PLAN](../PLAN.md) PR-2.4 asked for a migration script and a read-only collection. Production starts on a new, empty database ([deploy guide](../deployment/deploy-guide.md)), and the owner has no data in `expenses` worth keeping.

## Decision

The `expenses` module, its screens and its maintenance scripts are removed. No migration script is written, and no `expenses` collection is dropped.

**Last commit on `main` with the module:** `fdba14454447574da2bbf6ab76c6198a2c78c819` (v0.21.0).

## Consequences

- Documents left in an `expenses` collection stay in the database and the app does not show them.
- To read or migrate old data, start from the commit above (`git show <commit>:<path>` or a worktree). It has the schemas in `apps/api/src/expenses/`.
- `migrate-money-to-minor.ts` goes too. Besides expenses, it turned decimal budgets of `categories` and `category_budget_overrides` into minor units: a database that old needs it, from that commit, before this version.
- `/expenses` redirects to `/movements` and `/installments` to `/debts`.

## Alternatives considered

- **Read-only, without a script:** keeps screens and code for data that will not exist.
- **The original plan (script and read-only):** work and tests for data nobody wants to keep.

## Sources

| Fact | Source | Date | Owner |
|---|---|---|---|
| Retire without migration or dropping the collection; no local data worth keeping | Daniel, in the task for this change | 2026-12-24 | Daniel Quan Cruz |
