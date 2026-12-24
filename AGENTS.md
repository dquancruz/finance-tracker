# Finance Tracker (becoming "Rumbo")

> Personal finance tracking application — web-first, scalable to mobile (iOS/Android).

This file is the single source of truth for AI agents. `CLAUDE.md`, `GEMINI.md` and
`.github/copilot-instructions.md` are symlinks to it: edit only `AGENTS.md`.
The work plan, including the rename to Rumbo, lives in `docs/PLAN.md`; the code
still uses the `finance-tracker` name until that plan says otherwise.

## Tech Stack
- Runtime: Node.js 24 LTS (`.nvmrc`; CI and Docker images)
- Monorepo: Turborepo + npm workspaces (`apps/web`, `apps/api`, `packages/shared`, `packages/finance-utils`)
- Web: Next.js 16 App Router, React 19, TypeScript, Tailwind CSS v4, TanStack Query
- API: NestJS 11, TypeScript, Socket.io (WebSockets)
- Database: MongoDB Atlas + Mongoose 8
- Web auth: NextAuth.js v5 (credentials + Google OAuth)
- API auth: Passport JWT + argon2id
- Validation: class-validator (API DTOs and env)
- Charts: Recharts
- Testing: Jest (API, finance-utils), Vitest (web), Playwright (web E2E)
- Deploy: nothing is deployed right now. Target is Railway (web + API, declared in `.railway/railway.ts` with each app's `Dockerfile`; secrets are typed in the dashboard) + MongoDB Atlas

## Commands
- Build:       `npm run build`        → `turbo run build`
- Test:        `npm test`             → `turbo run test`
- Lint:        `npm run lint`         → `turbo run lint`
- Type check:  `npm run type-check`   → `turbo run type-check`
- Railway file: `npm run type-check:railway` (checks `.railway/railway.ts`; also in CI)
- Dev:         `npm run dev`          → `turbo run dev` (starts only the web app; for the API use
  `npm run start:dev --workspace=@finance-tracker/api`, after `npm run build`)
- Web E2E:     `npm run test:e2e --workspace=@finance-tracker/web` (build first), and
  `npm run test:e2e:realtime --workspace=@finance-tracker/web` (real API on an in-memory MongoDB; builds itself)
- Cursor rules: `npm run rules:sync` (generate) / `npm run rules:check` (verify) / `npm run test:scripts`
  (sync overwrites every `.mdc` and deletes those without a source; subfolders of `.claude/rules/` are not supported)
- Auto-commit: `npm run auto-commit -- --help`
- Auto-PR:     `npm run auto-pr -- --help`

## Architecture

```
finance-tracker/
├── apps/
│   ├── web/              → Next.js 16 (src/app/, src/components/, src/lib/, src/middleware.ts; e2e/)
│   └── api/              → NestJS (src/accounts, analytics, auth, categories, common, debts, goals, recurring-rules, simulations, transactions, config, exchange-rates,
│                             notifications, realtime, scripts, users)
├── packages/
│   ├── shared/           → TypeScript types (user, category, schedule, analytics, notification, account, pagination, transaction, debt, realtime, goal, simulation)
│   └── finance-utils/    → Pure financial logic: interest, amortization, recurrence, currency, projections
├── docs/                 → PLAN.md, deployment notes, assets; adr/, pending/, log/, specs/ (engkit)
└── scripts/              → auto-commit.js, auto-pr.js, dashboard.js, sync-cursor-rules.js
```

API routes have no global prefix: `/accounts`, `/debts`, `/transactions`, `/recurring-rules`, `/auth`, `/categories`, `/analytics`,
`/goals`, `/simulations`, `/notifications`, `/exchange-rates`, `/health`.

## Accounts
`type`: cash|checking|savings|credit_card|investment. `currency` is fixed at creation. `balanceMinor` is derived (not stored) and signed: what a credit card owes is negative. `GET /accounts` uses cursor pagination (`cursor`, `limit`, `includeArchived`).

## Transactions and recurring rules
`Transaction` (income|expense|transfer) is the movement model; the old `expenses` model was retired without migration (`docs/adr/0002-retire-the-expenses-model-without-migrating-it.md`). `/analytics` reads accounts, transactions, debts and recurring rules (`docs/adr/0001-analytics-reads-accounts-movements-and-debts-on-a-cash-basis.md`). `amountMinor` is positive and always in its account's currency; a transfer between currencies also carries `toAmountMinor`. Dates are `YYYY-MM-DD`. `GET /transactions` pages by cursor, newest first. A daily job creates one transaction per due date of each `RecurringRule` (at most 100 per rule per run), unique on `(recurringRuleId, dueDate)`; creating or resuming a rule does the same at once for that rule, so the web asks for confirmation when the start date is past. Categories have `kind: income|expense`, fixed at creation. An account with transactions or rules can only be archived.

## Debts
`interestRate` is an annual fraction (0.18 = 18%); web forms take and show percentages. `interestType`: none|simple|compound.
`kind`: loan|card_installment (only the latter has an `accountId`, a credit card). In one `currency`. `POST /debts/:id/pay` creates an expense `Transaction` with `debtId` and marks the installment paid; deleting that transaction reopens it. `amountMinor` may differ from the schedule (the row keeps `paidMinor`). With `paidExternally` it creates no transaction, only marks the row (`POST /debts/:id/unpay` reopens those); `paidInstallments` does the same at creation for a debt already started. Deleting a debt leaves its payments as ordinary expenses. `GET /debts/summary` reports outstanding principal, this month's installments and the share of income committed. The hourly notification job sends one overdue alert per debt (how many installments and their total), and again only when a later installment falls behind.

## Goals and the installment simulator
A `Goal` is in one `currency`, fixed at creation. `currentMinor` is updated by hand (no linked account). `status`: active|achieved|paused; clients set only `active` or `paused`, and a goal that is not paused is `achieved` exactly while `currentMinor >= targetMinor`. `GET /goals` uses cursor pagination; `GET /goals/:id/projection` saves the monthly contribution from today, without interest. `POST /simulations/installment` (200, writes nothing) compares a new installment plan, in `currency` (default GTQ), with the income average and this month's installments of `DebtSummaryService`, and with the active goals; what cannot be converted is left out and counted.

## Conventions
- Path-scoped rules live in `.claude/rules/` (source); `.cursor/rules/` is generated from them
- Server Components by default in Next.js; `'use client'` only when necessary
- Soft deletes — never physically delete records (`deletedAt` instead of DELETE)
- Models have `createdAt`, `updatedAt`, `deletedAt?` (exception today: `CategoryBudgetOverride` has no `deletedAt`)
- New collection endpoints use cursor pagination
- Conventional Commits (see `semantic-versioning` skill)
- Money is stored and sent as integers in the currency's ISO 4217 minor unit, in `*Minor` fields (`amountMinor`, `budgetLimitMinor`, …). Use `packages/finance-utils` to convert and format; an amount that cannot be converted is excluded visibly, never counted as zero
- Default currency for new users and documents is `GTQ`
- Calendar dates (`YYYY-MM-DD`) are stored as UTC midnight: group and move them with the UTC methods, never the local ones. "Today" comes from `calendarToday()`, which reads the server clock (`TZ`); in the web, a form's default date is `todayInputValue()` (the person's clock). Tests run in `America/Guatemala`
- No explicit `any` — TypeScript strict mode

## Real-time (Socket.io)
- Auth on handshake: `socket.auth.token` (JWT Bearer)
- Each user joins room `user:{userId}`
- What changed: `transaction:*`, `debt:*` (and `debt:paid`), `recurring-rule:*`, `account:*`, `goal:*` (`created|updated|deleted`), payload `{ change, ids }` only. Emit with `RealtimeGateway.emitChange` after the write, for its owner; it never throws. The recurring job sends one event per user and kind
- The web maps each event to the query keys it makes stale (`apps/web/src/lib/realtime.ts`), batches bursts, and refetches everything on reconnecting
- Alerts: `budget:alert`, `recurring:due_soon`

## Environment Variables
Copy each app's example file; never commit real values.

`apps/api/.env` (from `apps/api/.env.example`, validated in `src/config/env.validation.ts`):
```
MONGODB_URI=
JWT_SECRET=
GOOGLE_CLIENT_ID=
PORT=3001
NODE_ENV=development
CORS_ORIGIN=
# Optional: omit the line entirely if unused (empty values fail validation)
# THROTTLE_TTL_MS=
# THROTTLE_LIMIT=
# ALLOWED_EMAILS=   (comma separated; only these may register or sign in)
# INTERNAL_API_SECRET=   (32+ chars, same in the web; per-visitor sign-in limits)
# ADMIN_EMAIL=
# ADMIN_PASSWORD=
# ADMIN_NAME=
# TZ=America/Guatemala   (whose calendar decides "today")
```

`apps/web/.env.local` (from `apps/web/.env.example`):
```
NEXTAUTH_SECRET=        # AUTH_SECRET is also accepted
NEXTAUTH_URL=http://localhost:3000
# AUTH_TRUST_HOST=true  # required in production outside Vercel (e.g. Railway)
# INTERNAL_API_SECRET=  # server only, same as the API
NEXT_PUBLIC_API_URL=http://localhost:3001
NEXT_PUBLIC_WS_URL=http://localhost:3001
GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=
```

Automation scripts read these from the shell: `GITHUB_TOKEN`, `GITHUB_OWNER`,
`GITHUB_REPO`, and optionally `GIT_AUTHOR_NAME`, `GIT_AUTHOR_EMAIL`, `GPG_KEY_ID`.

## Agent Workflow (Claude Code)
Subagents live in `~/.claude/agents/`. In other tools, replicate the flow manually using the decision tree below.

If the specialized agents or the `pr-review-gate` skill are not installed, implement
in the main session and use generic subagents with a clean context as reviewers
(tests, code and, when escalation applies, security), holding them to the same gate
described below. State in the PR that neither the specialized agents nor
`pr-review-gate` were used.

### Decision tree: which agent to use
```
What do you need?
- Design architecture / decide approach        → solutions-expert
- Backend API (NestJS/MongoDB)                 → backend-expert
- Frontend (Next.js + a11y + design)           → frontend-expert
- AWS architecture                             → aws-architect
- Infrastructure as Code (CDK)                 → cdk-expert
- Write/strengthen unit tests                  → test-engineer
- Create a PR (project's standard format)      → pr-manager
- General review + light scanning              → code-reviewer-pro
- Deep security (auth/crypto/IAM)              → security-expert
- Docs + versioning + releases                 → documentation-generator
- Orchestrate several of the above             → agent-orchestrator
```

Typical pipeline: solutions-expert → (backend|frontend) → test-engineer → code-reviewer-pro → pr-manager.

> `test-engineer` = coverage and test quality for the code backend-expert/frontend-expert just wrote (always, before general review).
> `code-reviewer-pro` = general review with light scanning (always).
> `security-expert` = deep escalation: only when touching auth, sensitive data, crypto, secrets, network, or IaC.
> Before `pr-manager` opens a PR, the `pr-review-gate` skill gates it: zero BLOCKER findings from code-reviewer-pro (coherence, performance, reusability, security) and zero missing critical-path coverage from test-engineer, plus security-expert sign-off when escalated. `pr-manager` refuses `auto-pr` until that's clean, and batches any comments from the external AI reviewer into one fix instead of reacting one at a time.

## Way of working (engkit)
Documents are managed with [engkit](https://github.com/dquancruz/engineering-toolkit) ≥ 0.16.0 (`.engkit.json`). `docs/PLAN.md` stays the roadmap; this adds:
- A PLAN item that is not trivial starts with the `task-plan` skill (`engkit new spec "<title>"` in `docs/specs/`) and ends with `task-done` (`engkit spec close`), before `pr-manager`.
- New architecture decisions → `engkit new adr` (`docs/adr/`, index in `docs/DECISIONS.md`); the decisions already in PLAN.md stay there.
- Open project-wide questions → `engkit new pendiente`; facts checked outside the code → `engkit new entrada`. Query them with `engkit pending list` and `engkit log --since 30d` instead of reading the folders.
- `engkit check` must pass before a PR that touches `docs/`.

## Critical Rules
- NEVER push directly to `main`.
- NEVER commit `.env.local` or secrets.
- ALWAYS run lint + tests before opening a PR.
- Keep scope tight: investigations spanning >50 files → spawn a subagent, not the main context.
