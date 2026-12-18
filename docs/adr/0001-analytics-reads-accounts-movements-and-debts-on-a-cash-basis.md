---
id: ADR-0001
status: proposed
date: 2026-12-18
owner: Daniel Quan Cruz
source:
supersedes:
superseded_by:
---

# ADR-0001: Analytics reads accounts, movements and debts on a cash basis

## Context

`Transaction`, `Account`, `Debt` and `RecurringRule` replace `expenses`, but the data is not migrated until PR-2.4 ([PLAN](../PLAN.md)). The Dashboard had to show what is recorded on the new screens.

## Decision

`/analytics/*` reads only the new model, never mixed with `expenses`, on a cash basis: an installment counts as expense, in full, when it is paid; transfers are neither income nor expense; installments marked `paidExternally` add nothing. Net worth is every account balance minus the unpaid principal of the debts. What cannot be converted is left out and counted.

## Consequences

- Old expenses disappear from the Dashboard until PR-2.4 migrates them.
- Interest shows up as expense only as installments are paid.
- Net worth uses account balances, which include movements dated in the future; month figures stop at today.

## Alternatives considered

- **Add `expenses` to the new movements:** the same payment could be recorded in both and count twice.
- **Count an installment purchase when it is made:** it would not match the money leaving the accounts.

## Sources

| Fact | Source | Date | Owner |
|---|---|---|---|
| Old and new data are not mixed; an installment counts when paid; show the rates used | Daniel, in the PR-2.5 task spec | 2026-12-17 | Daniel Quan Cruz |
