const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync, spawnSync } = require('child_process');

const SCRIPT = path.join(__dirname, 'auto-commit.js');

// Drop variables that would redirect git or change how commits are made
const ENV = Object.fromEntries(
  Object.entries(process.env).filter(([key]) => !/^(GIT_|GPG_|npm_)/.test(key)),
);

/** Temporary repo whose npm scripts record their run and fail on demand. */
function fixture(t, { branch = 'feature', failing } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'auto-commit-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const git = (...args) => execFileSync('git', args, { cwd: dir, env: ENV, encoding: 'utf-8' }).trim();

  const scripts = Object.fromEntries(
    ['test', 'lint', 'type-check'].map((name) => [
      name,
      `echo ${name} >> ran.log && exit ${name === failing ? 1 : 0}`,
    ]),
  );
  fs.writeFileSync(path.join(dir, 'package.json'), JSON.stringify({ scripts }));
  git('init', '-q', '-b', branch);
  git('config', 'user.name', 'Test');
  git('config', 'user.email', 'test@example.invalid');
  git('config', 'commit.gpgsign', 'false');
  git('config', 'core.hooksPath', 'no-hooks');
  git('add', 'package.json');
  git('commit', '-q', '-m', 'chore: init');

  const write = (file, content) => {
    fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
    fs.writeFileSync(path.join(dir, file), content);
  };
  const runWith = ({ cwd = dir, env = ENV }, ...args) =>
    spawnSync(process.execPath, [SCRIPT, ...args], { cwd, env, encoding: 'utf-8' });
  const run = (...args) => runWith({}, ...args);
  const commits = () => Number(git('rev-list', '--count', 'HEAD'));
  return { dir, git, write, run, runWith, commits };
}

test('commits the files after running test, lint and type-check', (t) => {
  const repo = fixture(t);
  repo.write('a.txt', 'hello\n');
  const result = repo.run('-m', 'feat: add a', '-f', 'a.txt');
  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.equal(repo.git('log', '-1', '--format=%s'), 'feat: add a');
  assert.equal(fs.readFileSync(path.join(repo.dir, 'ran.log'), 'utf-8'), 'test\nlint\ntype-check\n');
});

for (const failing of ['test', 'lint', 'type-check']) {
  test(`does not commit when ${failing} fails`, (t) => {
    const repo = fixture(t, { failing });
    repo.write('a.txt', 'hello\n');
    assert.equal(repo.run('-m', 'feat: add a', '-f', 'a.txt').status, 1);
    assert.equal(repo.commits(), 1);
  });
}

// Samples are assembled at runtime so this file holds no secret-shaped text
const digits = '1234567890abcdef1234';
const secrets = {
  'API key assignment': `API_KEY=${digits}`,
  'quoted password': `const password = "${'hunter'}${'-hunter'}";`,
  'YAML secret': `aws_secret_access_key: ${digits}`,
  'GitHub token': `x ghp_${'a1'.repeat(18)}`,
  'AWS key id': `AKIA${'ABCD1234'.repeat(2)}`,
  'Mongo URI with credentials': `mongodb+srv://${'user'}:${'pass'}@cluster.example.net/db`,
  'private key': `-----BEGIN ${'PRIVATE'} KEY-----`,
  'quoted JSON secret': `"clientSecret": "${'abc'}-defghij"`,
  'line that looks like a diff header': `++ API_KEY=${digits}`,
};

for (const [name, content] of Object.entries(secrets)) {
  test(`blocks a new file containing: ${name}`, (t) => {
    const repo = fixture(t);
    repo.write('leak.txt', `${content}\n`);
    const result = repo.run('-m', 'feat: add leak', '-f', 'leak.txt');
    assert.equal(result.status, 1);
    assert.match(result.stdout, /Potential secret found in leak\.txt/);
    assert.equal(repo.commits(), 1);
  });
}

test('allows mentions of variable names, placeholders and example files', (t) => {
  const repo = fixture(t);
  repo.write(
    'doc.md',
    'MONGODB_URI=\nJWT_SECRET=<random string>\nmongodb+srv://<user>:<password>@host\ntoken: config.githubToken\n',
  );
  repo.write('.env.example', `API_KEY=${digits}\n`);
  const result = repo.run('-m', 'docs: add notes', '-f', 'doc.md,.env.example');
  assert.equal(result.status, 0, result.stdout + result.stderr);
});

test('commits as the git-configured author unless GIT_AUTHOR_* is set', (t) => {
  const repo = fixture(t);
  repo.write('a.txt', 'hello\n');
  assert.equal(repo.run('-m', 'feat: add a', '-f', 'a.txt').status, 0);
  assert.equal(repo.git('log', '-1', '--format=%an <%ae>'), 'Test <test@example.invalid>');

  repo.write('b.txt', 'hello\n');
  const env = { ...ENV, GIT_AUTHOR_NAME: 'Someone', GIT_AUTHOR_EMAIL: 'someone@example.invalid' };
  assert.equal(repo.runWith({ env }, '-m', 'feat: add b', '-f', 'b.txt').status, 0);
  assert.equal(repo.git('log', '-1', '--format=%an <%ae>'), 'Someone <someone@example.invalid>');
});

test('does not evaluate the message or paths in a shell', (t) => {
  const repo = fixture(t);
  repo.write('app/(auth)/a b.txt', 'hello\n');
  const message = 'docs: keep `echo X` and $(echo Y) "quoted"';
  const result = repo.run('-m', message, '-f', 'app/(auth)/a b.txt');
  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.equal(repo.git('log', '-1', '--format=%s'), message);
});

test('rejects a message that is not a Conventional Commit', (t) => {
  const repo = fixture(t);
  repo.write('a.txt', 'hello\n');
  assert.equal(repo.run('-m', 'add a', '-f', 'a.txt').status, 1);
  assert.equal(repo.commits(), 1);
});

test('blocks an already staged secret that is outside --files and the cwd', (t) => {
  const repo = fixture(t);
  repo.write('leak.txt', `API_KEY=${digits}\n`);
  repo.git('add', 'leak.txt');
  repo.write('sub/a.txt', 'hello\n');
  const result = repo.runWith({ cwd: path.join(repo.dir, 'sub') }, '-m', 'feat: add a', '-f', 'a.txt');
  assert.equal(result.status, 1);
  assert.match(result.stdout, /Potential secret found in leak\.txt/);
  assert.equal(repo.commits(), 1);
});

test('scans the whole repository even with diff.relative enabled', (t) => {
  const repo = fixture(t);
  repo.git('config', 'diff.relative', 'true');
  repo.write('leak.txt', `API_KEY=${digits}\n`);
  repo.git('add', 'leak.txt');
  repo.write('sub/a.txt', 'hello\n');
  const result = repo.runWith({ cwd: path.join(repo.dir, 'sub') }, '-m', 'feat: add a', '-f', 'a.txt');
  assert.equal(result.status, 1);
  assert.equal(repo.commits(), 1);
});

test('allows fake credentials in test files, plus paths and version ranges', (t) => {
  const repo = fixture(t);
  const fake = `const dto = { password: '${'password'}12' };\n`;
  repo.write('src/auth.spec.ts', fake);
  repo.write('src/a b.test.tsx', fake);
  repo.write('config.json', '{ "jsonwebtoken": "^10.0.10", "tokenUrl": "/api/auth/token" }\n');
  const result = repo.run('-m', 'test: add fixtures', '-f', 'src/auth.spec.ts,src/a b.test.tsx,config.json');
  assert.equal(result.status, 0, result.stdout + result.stderr);
});

test('still blocks high-confidence secrets in test files', (t) => {
  const repo = fixture(t);
  repo.write('auth.spec.ts', `const t = 'ghp_${'a1'.repeat(18)}';\n`);
  assert.equal(repo.run('-m', 'test: add fixture', '-f', 'auth.spec.ts').status, 1);
  assert.equal(repo.commits(), 1);
});

test('does not commit when the secret scan itself fails', (t) => {
  const repo = fixture(t);
  repo.write('a.txt', 'hello\n');
  // A git wrapper on PATH that fails only for "git diff"
  const realGit = execFileSync('sh', ['-c', 'command -v git'], { encoding: 'utf-8' }).trim();
  repo.write('bin/git', `#!/bin/sh\n[ "$1" = diff ] && exit 2\nexec "${realGit}" "$@"\n`);
  fs.chmodSync(path.join(repo.dir, 'bin/git'), 0o755);
  const env = { ...ENV, PATH: `${path.join(repo.dir, 'bin')}${path.delimiter}${ENV.PATH}` };
  const result = repo.runWith({ env }, '-m', 'feat: add a', '-f', 'a.txt');
  assert.equal(result.status, 1);
  assert.match(result.stdout, /Secret validation failed/);
  assert.equal(repo.commits(), 1);
});

for (const branch of ['main', 'master']) {
  test(`refuses to push ${branch}, without committing`, (t) => {
    const repo = fixture(t, { branch });
    repo.write('a.txt', 'hello\n');
    const result = repo.run('-m', 'feat: add a', '-f', 'a.txt', '--push');
    assert.equal(result.status, 1);
    assert.match(result.stdout, /Cannot push to main/);
    assert.equal(repo.commits(), 1);
  });
}

test('pushes a feature branch when asked', (t) => {
  const repo = fixture(t);
  const remote = fs.mkdtempSync(path.join(os.tmpdir(), 'auto-commit-remote-'));
  t.after(() => fs.rmSync(remote, { recursive: true, force: true }));
  repo.git('init', '-q', '--bare', remote);
  repo.git('remote', 'add', 'origin', remote);
  repo.write('a.txt', 'hello\n');
  const result = repo.run('-m', 'feat: add a', '-f', 'a.txt', '--push');
  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.equal(repo.git('--git-dir', remote, 'rev-parse', 'feature'), repo.git('rev-parse', 'HEAD'));
});
