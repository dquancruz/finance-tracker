---
id: SPEC-pantalla-de-cuentas-en-la-web
owner: Daniel Quan Cruz
date: 2026-12-17
ticket: PR-A
---

# Pantalla de Cuentas en la web

<!--
A temporary document: it guides one task while it lasts and is deleted at the end with `engkit spec close pantalla-de-cuentas-en-la-web`.
Keep it short (one page): whoever carries it out, a person or an agent, starts a new session reading only this.
Do not copy the ticket: link it. Do not repeat the ADRs: link them.
-->

## Goal

The web gets an /accounts screen on top of the existing `/accounts` API, so real accounts can be registered before Movements and Debts screens.

## Scope

- In: list with derived balance in the account currency, create, edit, archive/restore, delete, nav link, new order in `docs/PLAN.md`.
- Out: API changes, color/icon, totals and net worth (PR-2.5), rebrand.

## Plan

<!-- Small steps; each one leaves the project working and can be checked on its own. -->

1. PLAN.md: new order.
2. API client, hooks and pure form/view logic with tests.
3. Page, components and nav link.
4. Headless run against a real API and database (no screenshots).

## Verification

<!-- How to show it is done: tests, commands or criteria someone can observe. -->

- [ ] lint, type-check, test, build and web E2E pass on Node 24
- [ ] Create, edit, archive, restore and delete work against a real API
- [ ] Looks right in light, dark and mobile width (Daniel: no screenshots without permission)

## Open questions

<!-- Tick each one when it is answered and write the answer. If it affects the whole project, move it to `engkit new pendiente`. -->

- [x] Credit card opening balance: asked as "what you owe" and stored negative.

## On closing

<!-- What has to outlive the spec. `engkit spec close` does not delete it while a box is unticked. -->

- [ ] New decisions are in an ADR (`engkit new adr`).
- [ ] Changes to components or boundaries are in the current design.
- [ ] Questions still open are in the pending items (`engkit new pendiente`).
