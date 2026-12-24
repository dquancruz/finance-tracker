/**
 * The real API on a throwaway MongoDB, for the end-to-end tests that need a
 * backend. The database lives in a temporary directory and goes away with it.
 */
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { MongoMemoryServer } from 'mongodb-memory-server-core';

const mongo = await MongoMemoryServer.create();
// started away from the repo, so that no developer .env file is read
const cwd = mkdtempSync(join(tmpdir(), 'finance-tracker-e2e-'));
const api = spawn(
  process.execPath,
  [fileURLToPath(new URL('../../../api/dist/main.js', import.meta.url))],
  {
    cwd,
    stdio: 'inherit',
    env: {
      PATH: process.env.PATH,
      NODE_ENV: 'test',
      TZ: 'America/Guatemala',
      MONGODB_URI: mongo.getUri('e2e'),
      JWT_SECRET: 'e2e-only-jwt-secret-not-for-production-use',
      PORT: process.env.PORT,
      CORS_ORIGIN: process.env.CORS_ORIGIN,
    },
  },
);

let stopping = false;
async function stop(code) {
  if (stopping) return;
  stopping = true;
  api.kill('SIGTERM');
  await mongo.stop();
  rmSync(cwd, { recursive: true, force: true });
  process.exit(code);
}
api.on('exit', (code) => void stop(code ?? 1));
process.on('SIGTERM', () => void stop(0));
process.on('SIGINT', () => void stop(0));
