<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/assets/rumbo-logo-dark.svg">
    <img src="docs/assets/rumbo-logo-light.svg" alt="Rumbo logo" width="96" height="96">
  </picture>
</p>

<h1 align="center">Rumbo</h1>

<p align="center"><em>Tus finanzas, con dirección.</em></p>

A full-stack personal finance app: expenses, recurring payments, installments,
budgets and real-time analytics.

> **Status:** Rumbo is the new name of `finance-tracker`. The repository, packages
> and UI still use the old name; the rebrand is planned in [docs/PLAN.md](./docs/PLAN.md).
> Nothing is deployed right now, so there is no live demo.

---

## What it does today

- Email/password and Google sign-in.
- Simple, recurring and installment expenses (with optional simple or compound interest).
- Categories with monthly or yearly budgets.
- Dashboard with net worth, income vs. expenses, category breakdown, budget status and upcoming payments.
- Multiple currencies, converted using fetched exchange rates.
- Live updates over WebSockets, in-app notifications and opt-in browser notifications while the app is open but not focused.
- Installable PWA with an offline fallback page.

---

Amounts are stored and sent as integers in each currency's ISO 4217 minor unit
(`amountMinor`, `budgetLimitMinor`, …), and new users default to `GTQ`. If your
database has older decimal amounts, run the
[money migration](docs/deployment/money-migration.md) before starting the API.

## Tech Stack

| Layer            | Technology                                              |
| ---------------- | ------------------------------------------------------- |
| Monorepo         | Turborepo + npm workspaces                              |
| Web              | Next.js 16 (App Router), React 19, Tailwind CSS v4      |
| Web data         | TanStack Query v5                                       |
| Web auth         | NextAuth.js v5 (credentials + Google OAuth)             |
| API              | NestJS 11, Passport JWT, argon2id                       |
| Database         | MongoDB Atlas (Mongoose 8)                              |
| Real-time        | Socket.io                                               |
| Charts           | Recharts                                                |
| Testing          | Jest (API, finance-utils), Vitest and Playwright (web)  |
| CI/CD            | GitHub Actions                                          |
| Deploy target    | Railway (web + API) + MongoDB Atlas                     |

---

## Monorepo Structure

```
finance-tracker/
├── apps/
│   ├── api/                    # NestJS API (port 3001)
│   │   └── src/
│   │       ├── accounts/       # Accounts and their derived balance
│   │       ├── analytics/      # Summaries, trends, budgets, upcoming payments
│   │       ├── auth/           # Register, login, Google, JWT + Passport
│   │       ├── categories/     # Categories and budgets
│   │       ├── config/         # Environment validation
│   │       ├── debts/          # Loans and card installments
│   │       ├── exchange-rates/ # Currency rates
│   │       ├── expenses/       # Expenses and the recurring processor
│   │       ├── notifications/  # Budget, due-date and overdue-installment alerts
│   │       ├── realtime/       # Socket.io gateway
│   │       ├── recurring-rules/ # Recurring transactions and their daily job
│   │       ├── scripts/        # Maintenance scripts (index sync)
│   │       ├── transactions/   # Income, expenses and transfers
│   │       ├── users/          # User model and service
│   │       └── main.ts         # Bootstrap (see also app.module.ts)
│   └── web/                    # Next.js frontend (port 3000)
│       ├── e2e/                # Playwright tests
│       └── src/
│           ├── app/
│           │   ├── (auth)/      # Login and register
│           │   ├── (dashboard)/ # Protected pages
│           │   └── (marketing)/ # Public landing page
│           ├── components/      # Shared React components
│           └── lib/             # Auth, API client, hooks, helpers
├── packages/
│   ├── shared/                 # @finance-tracker/shared — TypeScript types
│   └── finance-utils/          # @finance-tracker/finance-utils — interest,
│                               #   amortization, recurrence, currency
├── docs/                       # Plan, deployment notes, assets
└── scripts/                    # auto-commit, auto-pr, dashboard, rules sync
```

---

## Getting Started

### Prerequisites

- Node.js 24 (see `.nvmrc`; used by CI and Docker)
- npm >= 11
- A MongoDB database (an Atlas free cluster works)
- A Google OAuth app (optional, for Google sign-in)

### Installation

```bash
git clone https://github.com/dquancruz/finance-tracker.git
cd finance-tracker
npm install
```

### Environment Setup

Copy the example files, then replace the placeholder values.

```bash
cp apps/api/.env.example apps/api/.env
cp apps/web/.env.example apps/web/.env.local
```

At minimum set `MONGODB_URI` and `JWT_SECRET` (32+ characters) for the API, and
`NEXTAUTH_SECRET` for the web app. Change or remove the example `ADMIN_*` values:
when set, the API creates that admin on startup.

Google sign-in needs `GOOGLE_CLIENT_ID` in both files and `GOOGLE_CLIENT_SECRET`
in the web one. Remove those placeholder lines if you do not use it (the button
stays visible but will not work).

### Running Locally

```bash
# Build everything once, including the shared packages both apps import
npm run build

# Terminal 1: API at http://localhost:3001
npm run start:dev --workspace=@finance-tracker/api

# Terminal 2: web at http://localhost:3000
npm run dev --workspace=@finance-tracker/web
```

`npm run dev` at the root starts only the web app today. Rebuild after changing
anything in `packages/`.

---

## Available Scripts

Run from the monorepo root:

| Script                 | Description                                      |
| ---------------------- | ------------------------------------------------ |
| `npm run build`        | Build all apps and packages                      |
| `npm test`             | Run the workspace test suites                    |
| `npm run lint`         | Lint all workspaces (run `build` first on a fresh clone) |
| `npm run type-check`   | Type-check all workspaces                        |
| `npm run test:scripts` | Test the automation scripts                      |
| `npm run rules:sync`   | Generate Cursor rules from `.claude/rules/`      |
| `npm run rules:check`  | Verify the generated rules are up to date        |
| `npm run auto-commit`  | Commit helper that runs the checks first         |
| `npm run auto-pr`      | Open a pull request (see note below)             |
| `npm run dashboard`    | Show recent commits and open PRs (see note)      |

`auto-pr` and `dashboard` need `GITHUB_TOKEN`, `GITHUB_OWNER` and `GITHUB_REPO`
in the shell. The dashboard's test status is not reliable yet.

Web end-to-end tests (after `npm run build`):

```bash
cd apps/web
npx playwright install chromium   # first time only
npm run test:e2e
```

---

## Roadmap

v0 is complete. Next up, per [docs/PLAN.md](./docs/PLAN.md): a Node 24 and
dependency upgrade with the fixes found in Phase 0, then money as integers,
accounts, income and debts, goals and projections, mobile-ready auth, the Rumbo
rebrand, an iOS app and, later, investments. Details in [PHASES.md](./PHASES.md).

---

## Contributing

### Branch Naming

```
feat/short-description
fix/short-description
chore/short-description
docs/short-description
```

Example: `feat/expense-crud`

### Commit Format

This project uses [Conventional Commits](https://www.conventionalcommits.org/):

```
<type>(<scope>): <short description>

feat(api): add expense CRUD endpoints
fix(web): correct pagination offset calculation
chore: update turbo pipeline configuration
```

Scopes: `api`, `web`, `shared`, `finance-utils`, `ci`, `docs`.

### Pull Request Process

1. Create a feature branch from `main`.
2. Implement your changes with passing tests and lint.
3. Push and open a PR — the CI pipeline runs automatically.
4. Request a review. The PR will be merged after approval and green checks.

Never push directly to `main`.

---

## License

All rights reserved. No license is granted to use, copy, modify or distribute this code.
