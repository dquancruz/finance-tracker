const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync, spawnSync } = require('child_process');

const SCRIPT = path.join(__dirname, 'auto-pr.js');

// Preloaded into the script: replaces https so nothing reaches the network
const STUB = `
const https = require('https');
const { EventEmitter } = require('events');
const fs = require('fs');
https.request = (options, callback) => {
  const req = new EventEmitter();
  let body = '';
  req.write = (chunk) => { body += chunk; };
  req.end = () => {
    fs.appendFileSync(process.env.STUB_LOG,
      JSON.stringify({ path: options.path, body: JSON.parse(body) }) + '\\n');
    const res = new EventEmitter();
    res.statusCode = Number(process.env.STUB_STATUS);
    callback(res);
    res.emit('data', JSON.stringify({ number: 7, html_url: 'https://example.invalid/7', message: 'no' }));
    res.emit('end');
  };
  return req;
};
`;

function run(t, status) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'auto-pr-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const env = Object.fromEntries(
    Object.entries(process.env).filter(([key]) => !/^(GIT_|GITHUB_|npm_)/.test(key)),
  );
  const git = (...args) => execFileSync('git', args, { cwd: dir, env, stdio: 'pipe' });
  const commit = (message) =>
    git('-c', 'user.name=Test', '-c', 'user.email=test@example.invalid', '-c', 'commit.gpgsign=false',
      '-c', 'core.hooksPath=no-hooks', 'commit', '-q', '--allow-empty', '-m', message);
  git('init', '-q', '-b', 'feature');
  commit('chore: init');
  git('update-ref', 'refs/remotes/origin/main', 'HEAD');
  commit('feat: change');
  git('update-ref', 'refs/remotes/origin/feature', 'HEAD');
  git('remote', 'add', 'origin', dir);

  fs.writeFileSync(path.join(dir, 'stub.js'), STUB);
  const log = path.join(dir, 'requests.log');
  const result = spawnSync(
    process.execPath,
    ['-r', path.join(dir, 'stub.js'), SCRIPT, '--title', 'feat: change', '--description', 'Body'],
    {
      cwd: dir,
      encoding: 'utf-8',
      env: { ...env, GITHUB_TOKEN: 'x', GITHUB_OWNER: 'o', GITHUB_REPO: 'r', STUB_LOG: log, STUB_STATUS: String(status) },
    },
  );
  const requests = fs.existsSync(log)
    ? fs.readFileSync(log, 'utf-8').trim().split('\n').map((line) => JSON.parse(line))
    : [];
  return { result, requests };
}

test('creates the PR against main and applies the default metadata', (t) => {
  const { result, requests } = run(t, 201);
  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.deepEqual(requests[0], {
    path: '/repos/o/r/pulls',
    body: { title: 'feat: change', body: 'Body', head: 'feature', base: 'main', draft: false },
  });
  assert.deepEqual(requests[1].body, { labels: ['enhancement'] });
  assert.equal(requests.length, 2);
});

test('exits 1 and adds no metadata when PR creation fails', (t) => {
  const { result, requests } = run(t, 422);
  assert.equal(result.status, 1);
  assert.equal(requests.length, 1);
});

test('requests no reviewer unless asked to', (t) => {
  const { requests } = run(t, 201);
  assert.ok(!requests.some((r) => r.path.endsWith('/requested_reviewers')));
});
