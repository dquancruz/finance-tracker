# Changelog

## [0.22.2] - 2026-12-24

- ci: let the secret scan match values that contain the letter s (#115)


## [0.22.1] - 2026-12-24

- ci: commit the lockfile version with each release (#113)


## [0.22.0] - 2026-12-24

- feat(api,web): retire the expenses model (#112)


## [0.21.0] - 2026-12-24

- feat(finance-utils): goal projection and installment simulation (PR-3.1) (#111)


## [0.20.2] - 2026-12-24

- chore(deps): bump semver to 7.8.6 (GHSA-rfgr-cjwv-66j6) (#110)


## [0.20.1] - 2026-12-24

- chore: move the Railway config to .railway/railway.ts (#104)


## [0.20.0] - 2026-12-24

- feat(api): alert on overdue debt installments (#103)


## [0.19.1] - 2026-12-18

- chore: add .dockerignore and a one-sitting deploy guide (#102)


## [0.19.0] - 2026-12-18

- feat(api,web): analytics y dashboard sobre el modelo nuevo (#101)


## [0.18.7] - 2026-12-18

- chore(deps-dev): bump turbo from 2.10.11 to 2.11.14 (#99)


## [0.18.6] - 2026-12-18

- chore(deps-dev): bump typescript-eslint from 8.74.0 to 8.76.0 (#98)


## [0.18.5] - 2026-12-18

- chore(deps): bump the production-patches group with 6 updates (#95)


## [0.18.4] - 2026-12-18

- chore(deps-dev): bump @nestjs/testing (#94)


## [0.18.3] - 2026-12-18

- chore(deps): allow the argon2 0.45.3 install script (#96)


## [0.18.2] - 2026-12-18

- ci: group @nestjs updates and ignore their majors (#92)


## [0.18.1] - 2026-12-18

- chore(deps): bump the production-patches group with 5 updates (#85)


## [0.18.0] - 2026-12-17

- feat(api,web): pantalla de deudas (#91)


## [0.17.0] - 2026-12-17

- feat(api,web): pantalla de movimientos con recurrentes (#90)


## [0.16.1] - 2026-12-17

- fix(web): detalles de la pantalla de cuentas (#89)


## [0.16.0] - 2026-12-17

- feat(web): pantalla de cuentas (#84)


## [0.15.1] - 2026-12-17

- fix(api,web): límite de login por cliente y lista también en login (#83)


## [0.15.0] - 2026-12-17

- feat(api,web): registro restringido con ALLOWED_EMAILS (#82)


## [0.14.3] - 2026-12-17

- chore(deps-dev): bump globals from 17.11.0 to 17.15.0 (#79)


## [0.14.2] - 2026-12-17

- chore(deps-dev): bump tailwindcss from 4.3.3 to 4.3.5 (#78)
- chore(deps-dev): bump jest and @types/jest (#77)
- refactor(api): usar el día de calendario para la clave mensual de alertas (#76)


## [0.14.1] - 2026-12-08

- docs: manage ADRs, specs, pending items and the log with engkit (#81)


## [0.14.0] - 2026-12-02

- feat(shared,api): deudas con pagos y resumen (PR-2.3) (#75)


## [0.13.0] - 2026-12-02

- feat(shared,api): transacciones y reglas recurrentes (PR-2.2) (#74)


## [0.12.0] - 2026-12-02

- feat(shared,api): cuentas con saldo derivado (PR-2.1) (#73)


## [0.11.3] - 2026-12-02

- fix(web): pedir la tasa de interés en porcentaje (#72)


## [0.11.2] - 2026-12-02

- fix(api,web): tratar las fechas como días de calendario (#71)


## [0.11.1] - 2026-12-02

- refactor(api,web): migrar montos a minor units (PR-1.2) (#70)


## [0.11.0] - 2026-12-02

- feat(finance-utils): add money utilities in minor units (PR-1.1) (#69)


## [0.10.16] - 2026-12-02

- docs: restore plan decisions reverted by the last plan update (#59)


## [0.10.15] - 2026-12-02

- fix: resolve the bugs found in Phase 0 (PR-0.5) (#66)


## [0.10.14] - 2026-12-01

- chore: authorize npm install scripts explicitly (#65)


## [0.10.13] - 2026-12-01

- chore(deps): upgrade vite and vitest and drop plugin-react (#63)


## [0.10.12] - 2026-12-01

- chore(deps): upgrade mongoose to 9 (#62)


## [0.10.11] - 2026-12-01

- chore(deps): upgrade google-auth-library to 11 (#61)


## [0.10.10] - 2026-12-01

- chore(deps): align @types/node with Node 24 in every workspace (#64)


## [0.10.9] - 2026-12-01

- chore: upgrade the runtime to Node 24 LTS (#58)
- chore(release): v0.10.9 [skip ci]
- fix(deps): resolve the ws advisory and run the audit as its own job (#68)


## [0.10.9] - 2026-12-01

- fix(deps): resolve the ws advisory and run the audit as its own job (#68)


## [0.10.8] - 2026-12-01

- Merge pull request #45 from dquancruz/dependabot/npm_and_yarn/nestjs/cli-12.0.0
- chore(deps-dev): bump @nestjs/cli from 11.0.23 to 12.0.15


## [0.10.7] - 2026-12-01

- Merge pull request #55 from dquancruz/docs/readme-roadmap
- docs: align roadmap with the updated plan
- docs: correct README and roadmap claims found in review
- docs: rewrite README and roadmap for Rumbo


## [0.10.6] - 2026-12-01

- Merge pull request #54 from dquancruz/chore/phase-0-cleanup
- fix(ci): scan with diff.relative set and ease test-file false positives
- fix(ci): close gaps in the auto-commit secret scan
- fix(ci): scan staged secrets and test automation scripts
- fix(ci): make auto-commit use the workspace checks
- chore: remove jira integration
- chore: remove empty ui package and declare the code unlicensed
- chore(web): remove unused template svg files


## [0.10.5] - 2026-12-01

- Merge pull request #53 from dquancruz/docs/rumbo-context
- Merge remote-tracking branch 'origin/main' into docs/rumbo-context
- Merge remote-tracking branch 'origin/main' into docs/rumbo-context
- docs: replace plan with the updated version adding PR-0.4 and PR-0.5
- fix: address review findings on rules sync and context docs
- chore: generate cursor rules from claude rules
- docs: make AGENTS.md the single source of agent context
- docs: update plan with phase 0 decisions and money conversion scope
- docs: add Rumbo work plan


## [0.10.4] - 2026-12-01

- Merge pull request #57 from dquancruz/dependabot/npm_and_yarn/production-patches-caf4bed8c9
- chore(deps): bump the production-patches group across 1 directory with 8 updates


## [0.10.3] - 2026-12-01

- Merge pull request #56 from dquancruz/fix/audit-vulnerabilities
- fix(deps): resolve high and critical production advisories


## [0.10.2] - 2026-09-09

- Merge pull request #46 from dquancruz/chore/document-pr-review-gate
- docs: document the pr-review-gate quality gate before PR creation


## [0.10.1] - 2026-09-03

- chore(deps-dev): bump @types/supertest from 7.2.0 to 7.2.1 (#42)


## [0.10.0] - 2026-08-31

- feat(web): UX/UI improvements — currency, category colors, emoji picker, teal theme (#39)


## [0.9.1] - 2026-08-31

- chore(deps-dev): bump eslint-config-next from 16.2.9 to 16.3.2 (#38)


## [0.9.0] - 2026-08-31

- feat(api): bootstrap admin user from environment variables (#36)


## [0.8.9] - 2026-08-31

- chore(deps): bump softprops/action-gh-release from 2 to 3 (#25)
- fix(api): resolve Railway Docker build failure for argon2 (#37)


## [0.8.8] - 2026-08-27

- Merge pull request #33 from dquancruz/dependabot/npm_and_yarn/globals-17.11.0
- chore(deps-dev): bump globals from 17.7.0 to 17.11.0


## [0.8.7] - 2026-08-27

- chore(deps-dev): bump prettier from 3.9.4 to 3.9.6 (#32)


## [0.8.6] - 2026-08-27

- chore(deps-dev): bump turbo from 2.10.2 to 2.10.11 (#28)


## [0.8.5] - 2026-08-27

- chore(deps-dev): bump @playwright/test from 1.61.1 to 1.62.1 (#31)


## [0.8.4] - 2026-08-27

- chore(deps): bump the production-patches group with 7 updates (#26)
- Merge pull request #30 from dquancruz/dependabot/npm_and_yarn/tailwindcss/postcss-4.3.3
- chore(deps-dev): bump @tailwindcss/postcss from 4.3.2 to 4.3.3


## [0.8.3] - 2026-08-27

- chore(deps-dev): bump @nestjs/testing from 11.1.27 to 11.2.1 (#29)


## [0.8.2] - 2026-08-27

- fix(security): address QA review and restore public landing and login (#24)


## [0.8.1] - 2026-08-27

- fix(security): harden authentication boundaries (#19)


## [0.8.0] - 2026-08-06

- feat(installments): replace placeholder with a real payoff dashboard (#18)
- feat(categories): allow per-user budgets on system categories (#17)


## [0.7.0] - 2026-08-06

- feat(web): apply quiet-preset design pass across the app (#16)


## [0.6.3] - 2026-08-06

- fix(auth): return user object from login/register to match web's NextAuth authorize() (#15)


## [0.6.2] - 2026-08-05

- fix(deploy): point web healthcheck at /login instead of / (#14)


## [0.6.1] - 2026-08-05

- fix(deploy): give the web Railway service its own config file (#13)


## [0.6.0] - 2026-08-05

- feat(deploy): add Dockerfile for apps/web Railway deployment (#12)


## [0.5.1] - 2026-08-05

- fix(api): coerce string-typed numeric env vars + Railway deploy config (#11)


## [0.5.0] - 2026-08-05

- feat: Phase 5 — Polish & Production [PHASE-5] (#10)


## [0.4.1] - 2026-07-09

- fix(notifications): atomic dedupe guard for cron notifications (#9)


## [0.4.0] - 2026-07-02

- feat: Phase 4 — Real-time & Notifications [PHASE-4] (#8)


## [0.3.0] - 2026-07-02

- feat: Phase 3 — Analytics & Dashboard Data [PHASE-3] (#7)


## [0.2.1] - 2026-07-01

- Merge pull request #6 from dquancruz/feat/initial-setup
- Merge pull request #5 from dquancruz/fix/jira-workflow-and-changelog
- fix(ci): scope Jira key extraction and fix CHANGELOG header duplication


## [0.2.0] - 2026-07-01

- Merge pull request #4 from dquancruz/feat/phase-2-expense-category-crud
- feat(web): add expenses list, CRUD forms, and recurring wizard
- feat(web): add categories management page with budget configuration
- fix(web): wrap login page in a Suspense boundary
- feat(api): add expenses module with discriminated schema and recurring/installment engines
- feat(api): add categories CRUD module with budget limits
- chore: sync package-lock.json with finance-utils workspace dependency

## [0.1.1] - 2026-07-01

- Merge pull request #3 from dquancruz/docs/translate-instructions-to-english
- docs: translate instruction files to English

## [0.1.0] - 2026-06-30

- Merge pull request #2 from dquancruz/feat/phase-1-complete
- fix(ci): tighten secrets scan to exclude space-containing values
- fix(finance-utils): add shared dep and fix exhaustive switch in recurrence
- chore: add root config, web app foundation, and fix pre-commit hook
- docs: add PHASES.md roadmap, update README in English, update AGENTS.md
- feat(packages): scaffold ui package, add amortization tests, fix timezone test bug
- feat(web): add placeholder pages for expenses, categories, installments
- fix(web): rename middleware, add SessionProvider, fix auth API path
- feat(api): wire AppModule, implement auth module with JWT and argon2id
- Merge pull request #1 from dquancruz/feat/initial-setup
- chore: initial repo setup with claude automation tooling
- chore: initialize repository
