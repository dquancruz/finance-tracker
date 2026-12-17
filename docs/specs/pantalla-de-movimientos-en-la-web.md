---
id: SPEC-pantalla-de-movimientos-en-la-web
owner: Daniel Quan Cruz
date: 2026-12-17
ticket: PR-B
---

# Pantalla de Movimientos en la web

<!--
A temporary document: it guides one task while it lasts and is deleted at the end with `engkit spec close pantalla-de-movimientos-en-la-web`.
Keep it short (one page): whoever carries it out, a person or an agent, starts a new session reading only this.
Do not copy the ticket: link it. Do not repeat the ADRs: link them.
-->

## Goal

Registrar desde la web ingresos, egresos, transferencias y movimientos recurrentes sobre las cuentas reales, con la API `/transactions` y `/recurring-rules` que ya existe (paso 4 del orden vigente en `docs/PLAN.md`).

## Scope

- In: pantalla `/movements` ("Movements") y su enlace en el menú. "Expenses" e "Installments" salen del menú (las rutas quedan). El Dashboard avisa que todavía muestra los gastos anteriores y que los movimientos nuevos aparecerán con PR-2.5.
  - Lista del más nuevo al más viejo, con "Load more" (cursor) y filtros por cuenta, tipo y mes.
  - Alta y edición: tipo (egreso, ingreso, transferencia), cuenta, monto en la moneda de la cuenta, fecha (hoy), categoría según el tipo, nota. Si la transferencia cruza monedas, pide también el monto recibido. El tipo no cambia al editar.
  - Borrado con confirmación. Un pago de deuda solo permite cambiar fecha, categoría y nota; borrarlo reabre la cuota.
  - "Repeat" en el alta: frecuencia, descripción y fecha final opcional; crea una `RecurringRule` que empieza en la fecha elegida. Si esa fecha ya pasó, el formulario dice cuántos movimientos va a crear y pide confirmación antes de crearlos.
  - Sección "Recurring": próximas fechas, pausar, reanudar, editar (la fecha de inicio no cambia) y borrar (lo ya generado se queda).
  - El egreso, ingreso o recurrente genera saldo: se invalidan `accounts`, `transactions` y `recurring-rules`.
  - API: generar al momento lo vencido (hasta 100) al crear o reanudar una regla. Si la generación falla, la regla queda guardada y la toma el job diario.
- Out: cuotas y préstamos (PR de Deudas), dashboard y analytics sobre `Transaction` (PR-2.5), migración de `expenses` (PR-2.4), eventos de Socket.io, búsqueda por texto, categorías nuevas desde este formulario.

## Plan

1. API: `RecurringRulesService` usa el procesador al crear y al reanudar; tests.
2. Web: clientes de API (`transactions`, `recurring-rules`) y lógica pura del formulario y de la lista, con tests.
3. Web: lista, filtros y formulario de movimientos (desplegado tras un botón, como en Cuentas).
4. Web: recurrentes; menú y aviso del Dashboard; E2E de la redirección sin sesión.
5. Recorrido sin capturas contra API y base temporales, escritorio y 360 px.

## Verification

- [x] lint, type-check, test, build y E2E web pasan en Node 24
- [x] Contra una API real: crear, editar y borrar los tres tipos cambia los saldos de Cuentas
- [ ] Una regla que empieza hoy crea su movimiento al momento y el job diario no lo duplica (al momento: visto contra una API real; la no duplicación solo por pruebas unitarias e índice único)
- [x] Pausar, reanudar, editar y borrar una regla funciona
- [ ] Sin desbordes a 360 px; claro, oscuro y móvil revisados por Daniel

## Open questions

- [x] **Recurrentes al momento:** sí, al crear y al reanudar, con confirmación si el inicio está en el pasado (Daniel).
- [x] **Menú:** salen "Expenses" e "Installments" y el Dashboard lleva un aviso (Daniel).

## On closing

- [ ] New decisions are in an ADR (`engkit new adr`).
- [ ] Changes to components or boundaries are in the current design.
- [ ] Questions still open are in the pending items (`engkit new pendiente`).
