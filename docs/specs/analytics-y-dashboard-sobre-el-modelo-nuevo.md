---
id: SPEC-analytics-y-dashboard-sobre-el-modelo-nuevo
owner: Daniel Quan Cruz
date: 2026-12-17
ticket: PR-2.5
---

# Analytics y dashboard sobre el modelo nuevo

<!--
A temporary document: it guides one task while it lasts and is deleted at the end with `engkit spec close analytics-y-dashboard-sobre-el-modelo-nuevo`.
Keep it short (one page): whoever carries it out, a person or an agent, starts a new session reading only this.
Do not copy the ticket: link it. Do not repeat the ADRs: link them.
-->

## Goal

Que el Dashboard, los presupuestos y los avisos lean cuentas, movimientos, deudas y recurrentes, no `expenses`, y muestren patrimonio neto e ingresos contra egresos (paso 6 del orden vigente en `docs/PLAN.md`). Hoy lo que registras en Movements y Debts no aparece en el Dashboard.

## Scope

- In, API (`/analytics/*`, mismos endpoints; las formas cambian y las usa solo la web):
  - **Patrimonio neto** = saldos de todas las cuentas (con signo, archivadas incluidas) − capital pendiente de las deudas, convertido a la moneda de visualización. Lo que no se pueda convertir se excluye y se cuenta, nunca vale cero.
  - **Mes y tendencia:** ingresos y egresos por mes (6 meses). "Este mes" es del día 1 a hoy y se compara con el mismo tramo del mes anterior (día 1 al mismo día, recortado si ese mes es más corto); la tarjeta lo dice ("vs. Nov 1–17"). Presupuestos y categorías también cuentan hasta hoy. Las transferencias no cuentan; el pago de una cuota de deuda sí es egreso, por el monto real. Las cuotas marcadas `paidExternally` no tienen movimiento, así que no suman.
  - **Gasto por categoría** y **presupuestos**: egresos por categoría. Un pago de deuda sin categoría va en su propia fila "Debt payments"; con categoría, cuenta en ella. "Uncategorized" queda para lo demás.
  - **Tipos de cambio:** el servicio devuelve fuente, fecha y estado (`live`, `stale` si la fuente falló y se usan las últimas reales, `fallback` si solo hay la tabla fija) y reintenta a los 5 minutos. El resumen trae las tasas usadas ("USD → GTQ at 7.75"). Una moneda sin tasa se excluye y se cuenta.
  - **Próximos pagos** (30 días): cuotas sin pagar de las deudas y reglas recurrentes de egreso activas. `expenseId` pasa a `sourceId`, en las notificaciones también.
  - `analytics` deja de leer `expenses`. El resto de `/expenses` queda como está hasta PR-2.4.
- In, web:
  - Tarjetas de patrimonio neto, ingresos y egresos del mes con su comparación; gráfico de ingresos contra egresos; los demás widgets con los datos nuevos.
  - Bajo las tarjetas, las tasas usadas con su fuente y fecha, y un aviso ámbar si son aproximadas o viejas.
  - Se quita el aviso del Dashboard que puso #90.
  - Movements, Debts y Accounts invalidan `analytics` al escribir (hoy no lo hacen).
- Out: serie histórica del patrimonio y sparkline (PR-5.3), eventos de Socket.io `transaction:*` (PR-2.4), metas y proyecciones (Fase 3), rebrand.

## Plan

1. Shared: tipos del resumen, de próximos pagos y del patrimonio.
2. API: servicio de analytics sobre `Transaction`, `Debt`, `Account` y `RecurringRule`, con tests (conversión y estados de la tasa, tramo del mes anterior, transferencias, cuotas externas, pagos de deuda por categoría, archivadas).
3. API: notificaciones (presupuesto y pagos próximos) con los datos nuevos.
4. Web: tarjetas, gráfico y lista de próximos pagos; invalidación; quitar el aviso.
5. Recorrido sin capturas contra API y base temporales: los números del Dashboard coinciden con un caso calculado a mano.

## Verification

- [ ] lint, type-check, test, build y E2E web pasan en Node 24
- [ ] Caso calculado a mano (cuentas en dos monedas, ingreso, egreso, transferencia, préstamo empezado, cuota pagada con y sin categoría, recurrente): patrimonio, ingresos, egresos, comparación, categorías, "Debt payments", tasas y próximos pagos coinciden
- [ ] Registrar un movimiento o pagar una cuota actualiza el Dashboard sin recargar
- [ ] Un presupuesto superado y un pago próximo generan su aviso con los datos nuevos
- [ ] Sin desbordes a 360 px; claro, oscuro y móvil revisados por Daniel

## Open questions

- [x] **Datos viejos:** no se mezclan `expenses` y el modelo nuevo (Daniel).
- [x] **Criterio de caja:** la cuota cuenta completa como egreso al pagarla (Daniel).
- [x] **Tipos de cambio:** hoy fuente única `open.er-api.com`, sin fecha expuesta y con caída silenciosa a una tabla fija; se arregla aquí (Daniel pidió mostrarlo).

## On closing

- [ ] New decisions are in an ADR (`engkit new adr`).
- [ ] Changes to components or boundaries are in the current design.
- [ ] Questions still open are in the pending items (`engkit new pendiente`).
