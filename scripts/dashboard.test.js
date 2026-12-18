const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

// getTestResults runs `npm test` in the cwd, so each case runs in a temp project
function statusWith(testScript) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dashboard-'));
  try {
    fs.writeFileSync(path.join(dir, 'package.json'), JSON.stringify({ scripts: { test: testScript } }));
    const code = `console.log(require(${JSON.stringify(path.join(__dirname, 'dashboard.js'))}).getTestResults().status)`;
    const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => !/^npm_/.test(key)));
    return spawnSync(process.execPath, ['-e', code], { cwd: dir, encoding: 'utf-8', env }).stdout.trim();
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

test('reports passing tests', () => {
  assert.equal(statusWith('exit 0'), 'passing');
});

test('reports failing tests instead of passing', () => {
  assert.equal(statusWith('exit 1'), 'failing');
});
