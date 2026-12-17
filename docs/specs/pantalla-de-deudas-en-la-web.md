---
id: SPEC-pantalla-de-deudas-en-la-web
owner: Daniel Quan Cruz
date: 2026-12-17
ticket: PR-C
---

# Pantalla de Deudas en la web

<!--
A temporary document: it guides one task while it lasts and is deleted at the end with `engkit spec close pantalla-de-deudas-en-la-web`.
Keep it short (one page): whoever carries it out, a person or an agent, starts a new session reading only this.
Do not copy the ticket: link it. Do not repeat the ADRs: link them.
-->

## Goal

Registrar y seguir préstamos y visacuotas reales, incluidos los que ya van empezados, sobre la API `/debts` (paso 5 del orden vigente en `docs/PLAN.md`).

## Scope

- In, web (`/debts`, "Debts" en el menú):
  - Resumen arriba (`GET /debts/summary`, en la moneda preferida): saldo pendiente, cuotas del mes y % del ingreso comprometido ("—" sin ingresos en los 3 meses anteriores); avisa lo que no se pudo convertir.
  - Alta de préstamo (moneda, prestamista, tasa anual en %, tipo de interés) o visacuota (su tarjeta; la moneda es la de ella). Antes de guardar se ve la tabla de cuotas calculada. En préstamos el interés por defecto es `compound` (sistema francés: cuota nivelada, interés mensual `tasa/12` sobre saldo), rotulado "Fixed payment (amortized)"; en visacuotas, sin interés.
  - "Cuotas ya pagadas antes de usar la app": las primeras N, sugiriendo las que ya vencieron.
  - Lista con avance (K de N), próxima cuota y saldo; tabla de cuotas desplegable con el estado de cada una.
  - Pagar la siguiente cuota (cuenta, fecha, categoría opcional; el monto real que salió, prellenado con el de la tabla). La fila muestra la diferencia contra la tabla ("+Q 35.00 vs. schedule") cuando la cuenta está en la moneda de la deuda. En visacuotas la pantalla explica que la cuota se carga a la tarjeta y que el pago de la tarjeta es una transferencia en Movements. Marcar como pagada sin egreso, y desmarcar.
  - Editar nombre, prestamista e interés (recalcula lo no pagado) y borrar (los pagos se quedan en Movements).
  - Movements y Debts se invalidan entre sí.
- In, API: `paidExternally` en cada cuota (junto con `paidAt` = su vencimiento, así saldo, siguiente cuota y cierre ya la cuentan); `paidInstallments` al crear; `paidExternally: true` en `POST /debts/:id/pay` (sin transacción); `POST /debts/:id/unpay` solo para esas; `amountMinor` en `pay` admite también la misma moneda, y la cuota guarda `paidMinor`.
- Out: simulador, recordatorios, abonos a capital, dashboard y analytics (PR-2.5), migración de cuotas viejas (PR-2.4), cambiar montos o fechas de una deuda creada.

## Plan

1. API: campo, DTOs, `pay`/`unpay` y tests (sin transacción creada; resumen y cierre correctos).
2. Web: cliente, hooks y lógica pura (formulario, tabla, resumen) con tests.
3. Web: resumen, lista con tabla y alta con vista previa.
4. Web: pagar, marcar, desmarcar, editar, borrar; menú; E2E de redirección; `AGENTS.md`.
5. Recorrido sin capturas contra API y base temporales, escritorio y 360 px.

## Verification

- [ ] lint, type-check, test, build y E2E web pasan en Node 24
- [ ] Préstamo empezado: N cuotas pagadas, ninguna transacción, saldo pendiente descontado
- [ ] En el navegador: pagar una cuota la muestra en Movements y cambia el saldo de la cuenta; borrarla allí reabre la cuota
- [ ] Visacuota: el pago se carga a la tarjeta por defecto
- [ ] Sin desbordes a 360 px; claro, oscuro y móvil revisados por Daniel

## Open questions

- [x] **Cuota real distinta:** el egreso lleva el monto real; el saldo baja según el capital de la tabla y la fila muestra la diferencia (Daniel).
- [x] **Visacuota:** el pago se carga a la tarjeta, con la explicación en la pantalla (Daniel).

## On closing

- [ ] New decisions are in an ADR (`engkit new adr`).
- [ ] Changes to components or boundaries are in the current design.
- [ ] Questions still open are in the pending items (`engkit new pendiente`).
