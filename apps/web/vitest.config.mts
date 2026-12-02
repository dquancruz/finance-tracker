import { defineConfig } from 'vitest/config';

// Behind UTC, so that code mixing up the local and the stored calendar fails here
process.env.TZ = 'America/Guatemala';

export default defineConfig({
  test: {
    // `e2e/` holds Playwright specs (see playwright.config.ts) — they import
    // from '@playwright/test', not vitest, and must not be picked up here.
    exclude: ['e2e/**', 'node_modules/**'],
  },
});
