import { defineConfig, devices } from '@playwright/test';

/**
 * End-to-end tests that need the whole stack: the real API on a throwaway
 * MongoDB (see e2e/realtime/api-server.mjs) and the web built against it. Run
 * with `npm run test:e2e:realtime`, which builds the API first.
 */
const API_URL = 'http://127.0.0.1:39998';
const WEB_URL = 'http://127.0.0.1:3101';

export default defineConfig({
  testDir: './e2e/realtime',
  workers: 1,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? 'dot' : 'list',
  use: { baseURL: WEB_URL, trace: 'on-first-retry' },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: [
    {
      command: 'node e2e/realtime/api-server.mjs',
      url: `${API_URL}/health`,
      reuseExistingServer: false,
      // the first run downloads the MongoDB binary
      timeout: 300_000,
      // so that the database is stopped, not orphaned
      gracefulShutdown: { signal: 'SIGTERM', timeout: 10_000 },
      env: { PORT: '39998', CORS_ORIGIN: WEB_URL },
    },
    {
      // NEXT_PUBLIC_* are fixed when building, so this has its own build
      command: 'npm run build && npm run start -- -p 3101',
      url: `${WEB_URL}/login`,
      reuseExistingServer: false,
      timeout: 300_000,
      env: {
        NEXT_PUBLIC_API_URL: API_URL,
        NEXT_PUBLIC_WS_URL: API_URL,
        NEXTAUTH_URL: WEB_URL,
        AUTH_TRUST_HOST: 'true',
        NEXTAUTH_SECRET: 'e2e-test-secret-not-for-production-use',
      },
    },
  ],
});
