# Rumbo (finance-tracker) — Project Phases

The detailed scope of every upcoming item, and the open decisions (🛑), live in
[docs/PLAN.md](./docs/PLAN.md). If both disagree, the plan wins.

## Roadmap

| Phase | Goal | Items | Status |
| ----- | ---- | ----- | ------ |
| v0 | Expense tracker: auth, expenses, analytics, real-time, PWA | see below | Complete |
| 0 | Order and documentation | PR-0.1 context files, PR-0.2 cleanup, PR-0.3 README and roadmap | Complete |
| 0 | Runtime, dependencies and fixes | PR-0.4 Node 24, dependency upgrades, branch protection; PR-0.5 bugs found in Phase 0 | Next · before Phase 1 |
| 1 | Money as integer minor units | PR-1.1 utilities (incl. currency conversion), PR-1.2 migration | Planned |
| 2 | Domain model | PR-2.1 accounts, PR-2.2 transactions, PR-2.3 debts, PR-2.4 retire `expenses` (no migration), PR-2.5 analytics | Complete except the PR-2.4 real-time events |
| 3 | Goals and projections | PR-3.1 projections, PR-3.2 goals and simulator | PR-3.1 complete |
| 4 | Mobile-ready auth (security review) | PR-4.1 refresh tokens, PR-4.2 Sign in with Apple, PR-4.3 linking and account deletion, PR-4.4 web Apple button, PR-4.5 API contract | Planned · needs Apple Developer setup |
| 5 | Rumbo web rebrand | PR-5.1 tokens and theme, PR-5.2 logo and icons, PR-5.3 new screens | PR-5.1 and PR-5.2 complete; PR-5.3 home, accounts and debts done |
| 6 | iOS app | Expo or SwiftUI | Planned · 🛑 decision first |
| 7 | Investments | Holdings and price provider | Future |

---

## v0 (completed)

What v0 built. Its expense model was retired in PR-2.4
([ADR-0002](docs/adr/0002-retire-the-expenses-model-without-migrating-it.md)).

### v0.1 — Foundation & Authentication

**Goal:** Monorepo setup, shared packages, and full authentication flow.

#### Backend

- NestJS monorepo app with MongoDB Atlas connection
- User schema with soft deletes and OAuth provider support
- `POST /auth/register` — argon2id password hashing via RegisterDto
- `POST /auth/login` — Passport local strategy returns JWT
- JWT strategy for guarding protected routes
- ConfigModule + MongooseModule wired in AppModule

#### Frontend

- Next.js App Router with route groups `(auth)` and `(dashboard)`
- Login page — credentials sign-in and Google OAuth
- Registration page with client-side validation
- Route protection via NextAuth v5 middleware (`src/middleware.ts`)
- Dashboard layout with sidebar navigation
- Dashboard summary page with skeleton cards (real data in v0.3)
- Placeholder pages for Expenses, Categories, and Installments
- SessionProvider and QueryClientProvider wired in root Providers

#### Shared Packages

- `@finance-tracker/shared` — TypeScript types for User, Category, Expense, Analytics
- `@finance-tracker/finance-utils` — interest, recurrence, and amortization calculators with tests

#### Infrastructure

- Turborepo build pipeline with task dependency graph
- GitHub Actions: PR validation (lint + tests + secrets scan)
- GitHub Actions: on-merge release pipeline (semver bump, CHANGELOG, GitHub Release)
- Automation scripts: auto-commit, auto-pr, dashboard
- Husky pre-commit hooks

---

### v0.2 — Expense & Category CRUD

**Goal:** Full expense management with categories and recurring expenses.

#### Backend

- Expense schema (simple, recurring, installment — discriminated union)
- Category schema with budget limits
- CRUD endpoints: `/expenses`, `/categories`
- Recurring expense engine (driven by finance-utils recurrence logic)
- Installment payment tracking

#### Frontend

- Expenses list with filtering, sorting, and pagination
- Add/edit expense form with category selector
- Categories management page with budget configuration
- Recurring expense creation wizard

---

### v0.3 — Analytics & Dashboard Data

**Goal:** Real dashboard data, charts, and financial insights.

#### Backend

- Analytics aggregation endpoints
- Monthly/yearly spend by category
- Budget vs. actual comparison
- Upcoming payments (next 30 days)

#### Frontend

- Dashboard with real data (replace skeleton cards)
- Recharts: monthly trend line, category breakdown pie chart
- Budget status cards
- Upcoming payments list

---

### v0.4 — Real-time & Notifications

**Goal:** Live updates and proactive alerts.

#### Backend

- Socket.io integration for real-time expense updates
- Notification system for budget overruns and upcoming payments

#### Frontend

- Real-time dashboard updates via WebSocket
- In-app notification center
- Opt-in browser notifications while the app is open but not focused

---

### v0.5 — Polish & Production

**Goal:** Performance, accessibility, and production hardening.

- PWA support
- Accessibility pass targeting WCAG 2.1 AA (no audit report is kept in the repo)
- Production MongoDB Atlas configuration
- Rate limiting and API security hardening
- E2E tests (Playwright)
- Public product landing page with sanitized product previews
- Dashboard route moved to `/dashboard` with explicit failure and retry states
- Google OAuth identity exchange with canonical API users
- Dependency audit and full build gates in pull-request CI
