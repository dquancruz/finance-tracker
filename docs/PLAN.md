# Plan: finance-tracker → Rumbo

> Plan de trabajo para ejecutar con Claude Code en `dquancruz/finance-tracker`.
> Este archivo es la **única fuente de verdad** del plan: se edita aquí, por PR, y no se reemplaza con copias de fuera del repo.
> Pídele a Claude Code: *"Lee docs/PLAN.md y ejecuta la Fase N. Un PR por cada ítem marcado como PR."*

## Cómo usar este plan (instrucciones para Claude Code)

- Trabaja **una fase a la vez** y **un PR por cada ítem `PR-x`**. No adelantes fases.
- Sigue las reglas del repo (`AGENTS.md`): nunca push a `main`, Conventional Commits, `npm run lint`, `npm test`, `npm run type-check` y `npm run build` en verde antes de cada PR, y pasa por `pr-review-gate`.
- Pipeline por PR: solutions-expert (solo si hay diseño abierto) → backend-expert / frontend-expert → test-engineer → code-reviewer-pro → pr-manager. Escala a **security-expert** en todo lo de la Fase 4 y en cualquier cambio de auth.
- Convenciones que se mantienen: soft deletes (`deletedAt`), `createdAt`/`updatedAt` en todos los modelos, sin `any`, TypeScript strict, Server Components por defecto.
- Paginación por cursor en los endpoints nuevos.
- **Alternativa si los subagentes especializados o `pr-review-gate` no están instalados:** implementa en la sesión principal y usa subagentes genéricos con contexto limpio como revisores (tests, código y, cuando toque, seguridad), con el criterio de `AGENTS.md`: cero hallazgos BLOCKER y cero cobertura faltante del camino crítico antes de abrir el PR. Anota en cada PR que no se usaron los agentes especializados ni `pr-review-gate`.
- Si algo del plan choca con el código real, **para y pregunta**; no improvises un cambio de alcance.
- Los puntos marcados **🛑 DECISIÓN** requieren confirmación de Daniel antes de empezar.

## Decisiones ya tomadas

| Tema | Decisión |
| --- | --- |
| Repo | **Se queda como monorepo** (Turborepo). La app móvil irá en `apps/mobile`. |
| Nombre | **Rumbo**, con el lema "Tus finanzas, con dirección." (falta confirmar disponibilidad en App Store y dominio) |
| Logo | Trayectoria: un punto de origen, una caída leve y una subida que termina en flecha. Misma forma en ambos modos. |
| Modo claro | Paleta **Bosque y ocre** |
| Modo oscuro | Paleta **Índigo y lima** |
| Tipografía | Space Grotesk (montos y títulos) + Inter (UI). En iOS nativo: SF Pro para la UI. |
| Moneda por defecto | GTQ (`Q`) |
| Despliegue | Hoy **no hay nada desplegado** (estuvo en Railway y se bajó al quedar parado el proyecto). Destino: Railway (web y API) + MongoDB Atlas. Sin link de demo por ahora. |
| Licencia | **All rights reserved**: sin archivo `LICENSE` y `"license": "UNLICENSED"` en todos los `package.json`. |
| `packages/ui` | Se elimina en la Fase 0; se recrea solo si la app móvil lo necesita. |
| Jira | Se quita por completo (script, MCP, CI, hooks y opciones `--jira`). |
| Referencia visual | Canvas "Propuesta de marca y pantallas — app de finanzas" (hoja de marca + 5 pantallas) |

### Tokens de diseño

```css
/* Modo claro — Bosque y ocre */
--background: #F7F4EE;   /* arena */
--surface:    #FFFFFF;   /* papel */
--foreground: #1E2420;
--muted-foreground: #5C625D;
--border:     #E6E0D4;
--primary:    #1F5C45;   /* bosque: acciones */
--primary-foreground: #FFFFFF;
--accent:     #C7843A;   /* ocre: cuotas, avisos */
--positive:   #1F7A4F;   /* ingresos */
--negative:   #B4412F;   /* egresos */

/* Modo oscuro — Índigo y lima */
--background: #0E0D1A;   /* noche */
--surface:    #1A192D;   /* tinta */
--foreground: #F2F1FA;
--muted-foreground: #A3A1BC;
--border:     #2A2942;
--primary:    #8C86FF;   /* índigo: acciones */
--primary-foreground: #0E0D1A;
--accent:     #BEF264;   /* lima: progreso hacia metas */
--warning:    #FBBF24;   /* cuotas, avisos */
--positive:   #4ADE80;
--negative:   #FB7185;
```

Logo (SVG, viewBox 0 0 64 64). Las variables de color cambian por modo:

```svg
<rect width="64" height="64" rx="15" fill="{bg}"/>
<path d="M14 46 L26 33 L34 40 L47 19" stroke="{stroke}" stroke-width="5" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
<path d="M37 18 L48 17 L49 28" stroke="{stroke}" stroke-width="5" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
<circle cx="14" cy="46" r="4" fill="{dot}"/>
```

- **Claro:** bg `#1F5C45`, stroke `#FFFFFF`, dot `#C7843A`
- **Oscuro:** bg `#0E0D1A` (o `#8C86FF` sobre fondo oscuro), stroke `#8C86FF` (o `#0E0D1A`), dot `#BEF264`
- En tamaños de 60 px o menos: stroke-width 6–7 y radio del punto 5–6.

---

## Orden vigente: desplegar y usar (desde 2026-12-17)

Aprobado por Daniel. La prioridad es usar la app en producción con datos reales. Este orden manda sobre el de las fases; el alcance de cada PR sigue siendo el de su sección. Un PR por paso.

| # | Paso | Estado |
| --- | --- | --- |
| 1 | **Registro restringido:** `ALLOWED_EMAILS` en registro y login, y límite de login por cliente | Hecho (#82, #83) |
| 2 | **Deploy** en Railway + Atlas (lo hace Daniel, ver `docs/deployment/railway.md`) | Pendiente |
| 3 | **Pantalla de Cuentas** (lista y CRUD), estilo actual | Hecho (#84) |
| 4 | **Pantalla de Movimientos**, con recurrentes | Hecho (#90) |
| 5 | **Pantalla de Deudas**, incluido registrar un préstamo ya empezado | Hecho (#91) |
| 6 | **PR-2.5** analytics y dashboard sobre el modelo nuevo | Hecho (#101) |
| 7 | **PR-2.4** retiro de `expenses`, sin migración ([ADR-0002](adr/0002-retire-the-expenses-model-without-migrating-it.md)), y eventos en tiempo real | Hecho (#112 y el PR de eventos) |

- Las pantallas 3–5 adelantan una parte de PR-5.3 sin el rebrand. Los montos viajan en unidades menores y se muestran en la moneda de la cuenta.
- Préstamo ya empezado (paso 5): las cuotas anteriores a la app se marcan como pagadas sin crear un egreso (p. ej. `paidExternally: true` en el `schedule`). No cuentan como egreso en analytics y sí descuentan del saldo pendiente.
- PR-2.4 va al final porque retira `expenses`: antes, las pantallas nuevas y el dashboard tenían que cubrirlo.
- Esperan: rebrand (Fase 5), Fase 3, Fase 4 e iOS.

---

## Fase 0: Orden y documentación

**PR-0.1 · docs: poner al día los archivos de contexto**
- `CLAUDE.md` todavía es la **plantilla genérica** (`<Project Name>`, `<Next.js 15 / FastAPI>`…). Reemplázalo con el contenido real del proyecto.
- Usa `AGENTS.md` como fuente única. `CLAUDE.md`, `GEMINI.md` y `.github/copilot-instructions.md` quedan como symlinks a `AGENTS.md`.
- `.claude/rules/*` es la fuente de las reglas; `.cursor/rules/*` se genera con `npm run rules:sync` y el CI lo verifica con `npm run rules:check`. Las rutas apuntan a `apps/*/src/**`.
- Corrige las versiones: el repo usa Next.js **16**, aunque los docs dicen 15 en varios lugares.
- Saca `GIT_AUTHOR_EMAIL` y los datos personales de `AGENTS.md`.

**PR-0.2 · chore: limpieza**
- Quita Jira de todos lados: `scripts/auto-jira.js`, el servidor `jira` de `.mcp.json` y `.cursor/mcp.json`, el paso de `on-merge.yml`, el hook `prepare-commit-msg`, las opciones `--jira` de `auto-commit` y `auto-pr`, la sección de `dashboard`, el hook de secretos y la documentación. Verifica que `auto-commit`, `auto-pr` y el workflow sigan funcionando.
- Elimina los SVG de plantilla en `apps/web/public/` (`next.svg`, `vercel.svg`, `globe.svg`, `window.svg`, `file.svg`) si no se usan.
- Elimina `packages/ui` (estaba vacío) y limpia sus referencias.
- Licencia: sin archivo `LICENSE`; deja README y `package.json` coherentes con "All rights reserved" / `UNLICENSED`.

**PR-0.3 · docs: README y roadmap**
- README con nombre, logo, stack real (destino Railway + Atlas, sin nada desplegado hoy; sin "AWS + CDK") y la estructura real de `apps/api/src`. Las capturas van después del rebrand (Fase 5) y el link al demo cuando exista.
- Reescribe `PHASES.md`: lo que hoy dice "Complete" pasa a "v0 (completado)", y las fases nuevas son las de este plan.

**PR-0.4 · chore: runtime y dependencias antes de la Fase 1** (un PR por tema)
- **Node 24 LTS:** Node 20 llegó a fin de vida el 30/04/2026. Actualiza `engines`, `.nvmrc`, `actions/setup-node`, los Dockerfiles y Railway.
- Después de Node 24, rehaz `google-auth-library` 11 (el antiguo #44, que exige Node 22 o superior).
- `mongoose` 9 en su propio PR (cambiar `FilterQuery` por `QueryFilter`), **antes** de los scripts de migración de las Fases 1–2.
- `vite` y `vitest` se actualizan juntos, y se elimina `@vitejs/plugin-react`.
- `@types/node` alineado a 24 en `packages/shared` y `packages/finance-utils`.
- Autorizar en `package.json` (`allowScripts`) los scripts de instalación de npm que hagan falta.
- Cambiar el release a **release-please**: un PR de release con la versión y el CHANGELOG, sin push directo a `main`. El release commitea también `package-lock.json`.
- Protección de `main`, también para administradores: CI obligatorio, sin push directo y sin force push. Se activa cuando release-please ya esté en `main`.

**PR-0.5 · fix: bugs encontrados en la Fase 0**
- `PATCH` parcial de categoría devuelve 500; cambiar solo el presupuesto de una categoría del sistema devuelve 403.
- `.claude/hooks/pre-tool-use/block-secrets.sh` no bloquea nada.
- `npm run lint` falla en un checkout limpio.
- Scripts: `dashboard` reporta tests en verde aunque fallen, `auto-pr` pide un revisor inexistente y `auto-commit` usa `agent@company.com` como autor por defecto (debe usar `git config`).

---

## Fase 1: El dinero como enteros

Hoy los montos son `number` en coma flotante (`amount`, `totalAmount`, `principal`, `interest`, `totalDue`, `paidAmount`…). Eso causa errores de redondeo.

**PR-1.1 · feat(finance-utils): utilidades de dinero**
- Tipo `Money = { amountMinor: number; currency: string }`, donde `amountMinor` es un entero en la **unidad mínima de la moneda según ISO 4217**: centavos para GTQ y USD, unidades enteras para JPY (exponente 0), milésimas para KWD (exponente 3). Una tabla de exponentes por moneda vive en `finance-utils`. Funciones `toMinor`, `fromMinor`, `addMoney`, `formatMoney(locale = 'es-GT')` y división de un total en cuotas que cuadre al centavo (el residuo va en la última cuota).
- Adapta `interest`, `amortization` y `recurrence` para trabajar en minor units. Los tests existentes deben seguir pasando y hay que agregar casos de redondeo.
- Adapta `currency.ts`: `convertCurrency` y `sumConvertedAmounts` reciben y devuelven minor units. Las tasas de cambio siguen siendo decimales; se redondea una vez a entero después de convertir cada monto, y las sumas se hacen sobre enteros.
- Revisa los consumidores de los tipos de cambio (`apps/api/src/exchange-rates/` y `apps/web/src/lib/exchange-rates.ts`).

**PR-1.2 · refactor(api,web): migrar montos a minor units**
- Renombra en schemas y DTOs `amount` → `amountMinor` (y lo análogo en los demás campos, incluidos `Category.budgetLimit` y `CategoryBudgetOverride.budgetLimit`, que vive en su propia colección). Valida que sean enteros con `@IsInt()`.
- Ajusta analytics, notificaciones y los totales multimoneda de la web para usar `currency.ts` en minor units.
- Default de moneda `GTQ` en `User.defaultCurrency` y en los nuevos documentos.
- (Retirado en PR-2.4) Script `apps/api/src/scripts/migrate-money-to-minor.ts`: **idempotente**, con flag `--dry-run`, que multiplique cada monto por `10^exponente` de su moneda según ISO 4217 (nunca un ×100 fijo: JPY ×1, GTQ y USD ×100, KWD ×1000) y redondee. Incluye `Category.budgetLimit` y la colección `category_budget_overrides`. Documenta en el PR que se debe hacer `mongodump` antes de correrlo.

---

## Fase 2: Modelo de dominio (cuentas, ingresos, deudas)

**Terminada** (2026-12-24).

Al empezar la fase solo existía `Expense` (simple, recurrente o en cuotas). La app necesita cuentas, ingresos y deudas como entidades propias.

**PR-2.1 · feat(shared,api): Accounts**
```ts
Account {
  userId; name; type: 'cash' | 'checking' | 'savings' | 'credit_card' | 'investment';
  currency; openingBalanceMinor; creditLimitMinor?; institution?; color?; icon?;
  archivedAt?; createdAt; updatedAt; deletedAt?
}
```
- CRUD `/accounts`. El saldo actual es **derivado**: el saldo inicial más las transacciones. Se puede cachear después, pero no en el primer PR.

**PR-2.2 · feat(shared,api): Transactions (reemplaza a Expense simple)**
```ts
Transaction {
  toAmountMinor?; dueDate?;                        // dueDate: vencimiento de la regla que la creó
  userId; accountId; type: 'income' | 'expense' | 'transfer';
  amountMinor; currency; date; categoryId?; toAccountId?;   // toAccountId solo en transfer
  recurringRuleId?; debtId?; notes?; createdAt; updatedAt; deletedAt?
}
```
- La transacción usa siempre la moneda de su cuenta; una transferencia entre monedas lleva además `toAmountMinor`.
- Las tarjetas de doble moneda se modelan como dos cuentas, una por moneda.
- Las categorías ahora tienen `kind: 'income' | 'expense'`.
- `RecurringRule` (sale del `RecurringExpense` actual): guarda la plantilla de la transacción, `frequency`, `startDate`, `nextDueDate`, `endDate?` e `isActive`. Un processor crea una `Transaction` por cada vencimiento de una `RecurringRule`, atrasados incluidos (con un tope por ejecución y aviso), idempotente con un índice único sobre `(recurringRuleId, dueDate)`.
- `/transactions` con filtros (tipo, cuenta, categoría, rango de fechas) y paginación por cursor.

**PR-2.3 · feat(shared,api): Debts (préstamos y visacuotas)**
```ts
Debt {
  userId; kind: 'loan' | 'card_installment';     // card_installment = visacuota
  name; lender?; accountId?;                     // tarjeta asociada, en visacuotas
  currency;                                        // la de la tarjeta, si la hay
  principalMinor; interestRate?; interestType: 'none' | 'simple' | 'compound';
  numInstallments; startDate;
  schedule: { n; dueDate; principalMinor; interestMinor; totalDueMinor; paidAt?; transactionId? }[];
  closedAt?; createdAt; updatedAt; deletedAt?
}
```
- `POST /debts/:id/pay` crea una `Transaction` de tipo expense con `debtId` y marca la cuota como pagada.
- `GET /debts/summary` devuelve el saldo pendiente, el total de cuotas del mes y el **% del ingreso mensual comprometido** (ingreso promedio de los últimos 3 meses).

**PR-2.4 · chore: retiro de Expense** ([ADR-0002](adr/0002-retire-the-expenses-model-without-migrating-it.md))
- Sin script de migración: producción empieza con una base vacía. La colección `expenses` no se borra.
- Se quitan el módulo de la API, su job, las pantallas, hooks y tipos sin uso, y los scripts que solo servían a datos anteriores. `/expenses` redirige a `/movements` y `/installments` a `/debts`.
- En un PR aparte, eventos de Socket.io: `transaction:*`, `debt:*`, `debt:paid`, `recurring-rule:*` y `account:*`, emitidos después de guardar y solo al dueño, incluidos los cambios del job de recurrentes. La web vuelve a pedir los datos al reconectarse. Sustituyen a `analytics:refresh`.

**PR-2.5 · feat(api): analytics sobre el nuevo modelo**
- Patrimonio neto = suma de los saldos de las cuentas − saldo pendiente de las deudas.
- Ingresos vs egresos por mes, gasto por categoría y próximos pagos (cuotas de deudas + recurrentes en los próximos 30 días).

---

## Fase 3: Metas y proyecciones

**Terminada** con PR-3.2 (solo API y tipos; las pantallas van en PR-5.3).

**PR-3.1 · feat(finance-utils): proyecciones (funciones puras con tests)**
- `projectGoal({ currentMinor, targetMinor, monthlyContributionMinor, annualRate? })` devuelve `{ months, reachDate, series[] }`.
- `simulateNewInstallment({ amountMinor, numInstallments, interestRate?, interestType }, context)`. Recibe en `context` el ingreso mensual, las cuotas actuales y las metas activas. Devuelve la cuota nueva, el % de ingreso comprometido antes y después, y cuántos meses se atrasa cada meta.

**PR-3.2 · feat(shared,api): Goals**
```ts
Goal {
  userId; name; targetMinor; targetDate?; currentMinor;   // o linkedAccountId?
  monthlyContributionMinor; icon?; color?;
  status: 'active' | 'achieved' | 'paused'; createdAt; updatedAt; deletedAt?
}
```
- CRUD `/goals` y `GET /goals/:id/projection`.
- **Decidido (2026-12-24):** la meta lleva `currency`, y `currentMinor` se actualiza a mano; sin `linkedAccountId` por ahora.
- `status`: `achieved` al llegar al objetivo y `active` si baja. Una meta en pausa no cambia sola ni cuenta en el simulador. Eventos `goal:*` como los demás.
- `POST /simulations/installment`: el simulador de "¿y si saco otra visacuota?".

---

## Fase 4: Auth lista para móvil (escalar a security-expert)

**Requisitos previos (los hace Daniel, no Claude Code):** cuenta de Apple Developer Program, App ID con la capacidad *Sign in with Apple*, un Services ID para web, una key `.p8` y el Team ID.

**PR-4.1 · feat(api): refresh tokens**
- Access token corto (~15 min) y refresh token rotativo, guardado hasheado y con revocación.
- Endpoints `POST /auth/refresh` y `POST /auth/logout`. La web sigue funcionando con NextAuth.

**PR-4.2 · feat(api): Sign in with Apple**
- `POST /auth/apple` con `{ identityToken, nonce?, fullName? }`. Verifica la firma con las llaves públicas de Apple (`jose` + `createRemoteJWKSet('https://appleid.apple.com/auth/keys')`), y además `iss`, `aud` (bundle ID **y** Services ID) y `exp`.
- Agrega `'apple'` al enum de `OAuthProvider`. El usuario se identifica por `sub`, no por email.
- Apple solo manda nombre y correo en el **primer** login: hay que guardarlos esa vez. El correo puede ser un relay (`@privaterelay.appleid.com`), así que no se usa para fusionar cuentas automáticamente.
- Reutiliza la lógica de `emailVerified` que ya existe para Google.
- Variables nuevas: `APPLE_TEAM_ID`, `APPLE_KEY_ID`, `APPLE_PRIVATE_KEY`, `APPLE_BUNDLE_ID`, `APPLE_SERVICES_ID`, en `env.validation.ts` y en los `.env.example`.

**PR-4.3 · feat(api,web): vincular cuentas y borrar cuenta**
- Desde el perfil: vincular o desvincular Google y Apple, sin permitir quedarse sin ningún método de login.
- `DELETE /me`: soft delete del usuario y sus datos, más la revocación del token de Apple (`https://appleid.apple.com/auth/revoke`). La App Store exige que se pueda borrar la cuenta desde la app.

**PR-4.4 · feat(web): botón "Continuar con Apple"**
- Provider de Apple en NextAuth usando el Services ID, siguiendo el mismo patrón que `exchangeGoogleToken` (cambiar el token del provider por el JWT de la API).

**PR-4.5 · feat(api): contrato de API**
- `@nestjs/swagger` con el OpenAPI publicado en `/docs`, prefijo `/v1` en todas las rutas y un cliente tipado generado (por ejemplo `openapi-typescript`) que reemplace a `apps/web/src/lib/api/*`.

---

## Fase 5: Rebrand de la web a Rumbo

**PR-5.1 · feat(web): tokens y tema**
- Reemplaza el preset "quiet" (teal) de `globals.css` por los tokens de arriba: claro con `prefers-color-scheme: light` y oscuro con `dark`.
- Agrega `--positive`, `--negative` y `--warning` al bloque `@theme inline`.
- Actualiza `.claude/rules/design.md` con el preset `rumbo`.
- Carga Space Grotesk + Inter con `next/font`.
- Las variables de los charts (`--chart-*`) salen de los nuevos tokens.

**PR-5.2 · feat(web): logo e íconos**
- Componente `<RumboLogo variant="light|dark" size />`.
- Regenera `icon.tsx`, `apple-icon.tsx`, `icons/icon-192`, `icon-512`, `favicon.ico` y `manifest.ts` (name "Rumbo", `theme_color` por modo).

**PR-5.3 · feat(web): pantallas nuevas**, según el canvas
- **Inicio:** patrimonio neto con sparkline, ingresos y egresos del mes, próximos pagos.
- **Deudas:** resumen (saldo pendiente, cuotas del mes, % del ingreso), lista de préstamos y visacuotas con progreso, y simulador.
- **Metas:** meta destacada con proyección (dos escenarios), metas secundarias y la tarjeta "Inversiones · próximamente".
- **Nuevo movimiento:** egreso, ingreso o transferencia; monto grande; chips de categoría; cuenta; fecha; tipo único, recurrente o en cuotas (este último crea una `Debt`).
- **Cuentas:** lista y CRUD.
- Navegación: en móvil o PWA, tab bar con Inicio, Cuentas, botón **+**, Deudas y Metas. En desktop, sidebar.
- Accesibilidad: contraste 4.5:1, targets de 44 px o más, labels reales. Actualiza los E2E de Playwright.

---

## Fase 6: App iOS 🛑 DECISIÓN antes de empezar

Opciones:
- **Expo (React Native) en `apps/mobile`.** Recomendada: reutiliza `shared`, `finance-utils` y el cliente OpenAPI. `expo-apple-authentication` + `@react-native-google-signin/google-signin`, tokens en `expo-secure-store`.
- **SwiftUI nativo.** Encaja mejor si el objetivo es mostrar desarrollo iOS nativo. Usa `AuthenticationServices` + GoogleSignIn-iOS, un cliente Swift generado desde el OpenAPI y Keychain. No reutiliza el código TypeScript.

Alcance del MVP en cualquiera de los dos casos:
- Login con Apple y Google.
- Inicio, nuevo movimiento, deudas y metas.
- Notificaciones de próximos pagos vía APNs (agrega en la API el registro de device tokens).

**Zona horaria por usuario** (la necesita la app, que no puede depender del reloj del servidor):
- `User.timezone` (IANA, por defecto `America/Guatemala`).
- "Hoy", "este mes", los vencimientos y las alertas se calculan con la zona del usuario. Las fechas siguen guardadas como días de calendario (medianoche UTC).
- Hasta entonces decide el reloj del servidor (`TZ=America/Guatemala` en Railway).

---

## Fase 7 (futuro): Inversiones

- `Holding { accountId, assetType: 'crypto' | 'stock' | 'etf', symbol, quantity, costBasisMinor }`.
- Un proveedor de precios detrás de una interfaz (por ejemplo CoinGecko para BTC y otro para la bolsa), con cache.
- Las inversiones se suman al patrimonio neto.

---

## Definición de "terminado" para cada PR

- Lint, tipos, tests y build en verde. Cobertura del camino crítico agregada por test-engineer.
- Sin `any` y sin secretos commiteados. Los `.env.example` se actualizan si hay variables nuevas.
- Si el PR toca un modelo: script de migración idempotente con `--dry-run`, documentado en el PR.
- Si toca UI: probado en modo claro y oscuro y en ancho de móvil.
- Si cambia el contrato o la arquitectura: `AGENTS.md` y el README actualizados.
- Si cambian las reglas de `.claude/rules`: `npm run rules:sync` ejecutado.
