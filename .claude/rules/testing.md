---
description: Testing conventions
paths: ["apps/*/src/**/*.test.*", "apps/*/src/**/*.spec.*", "packages/*/src/**/*.test.*", "apps/api/test/**", "apps/web/e2e/**"]
---
# Testing Conventions

- No `.only()` or `.skip()` in committed tests.
- Minimum coverage: 80% (target: 90%).
- Integration tests must NOT mock the database — use a real or test instance.
- One test per business case, not per line of code.
- Test names in the format: `describe("what") → it("does what when condition")`.
