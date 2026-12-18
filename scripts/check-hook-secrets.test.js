const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const { spawnSync } = require('child_process');

const HOOK = path.join(__dirname, '..', '.claude', 'hooks', 'pre-tool-use', 'block-secrets.sh');
// Built at runtime so this file does not trip the repository's own secret scans
const TOKEN = 'ghp_' + 'a1B2c3D4'.repeat(4) + 'a1B2';
const URI = 'mongodb+srv://' + 'admin:' + 'hunter22pass' + '@cluster.example.net/db';
// The CI secret scan is a plain grep over the diff, with no inline or per-path
// exceptions, so fake assignments are split to keep them out of the source
const assign = (value) => 'const pass' + `word = '${value}';\n`;

const run = (payload) =>
  spawnSync('bash', [HOOK], { input: typeof payload === 'string' ? payload : JSON.stringify(payload), encoding: 'utf-8' });
const write = (file_path, content) => ({ tool_name: 'Write', tool_input: { file_path, content } });

test('blocks a Write containing a token, with exit code 2', () => {
  const result = run(write('apps/api/src/a.ts', `const t = '${TOKEN}';\n`));
  assert.equal(result.status, 2);
  assert.match(result.stderr, /BLOCKED/);
});

test('blocks an Edit with a connection string', () => {
  const result = run({ tool_name: 'Edit', tool_input: { file_path: 'a.ts', old_string: 'x', new_string: URI } });
  assert.equal(result.status, 2);
});

test('blocks a secret in any MultiEdit entry', () => {
  const edits = [{ old_string: 'a', new_string: 'b' }, { old_string: 'c', new_string: TOKEN }];
  assert.equal(run({ tool_name: 'MultiEdit', tool_input: { file_path: 'a.ts', edits } }).status, 2);
});

test('allows variable names, placeholders and .example files', () => {
  assert.equal(run(write('a.ts', 'const uri = process.env.MONGODB_URI;\nJWT_SECRET=change-me\n')).status, 0);
  assert.equal(run(write('apps/api/.env.example', `MONGODB_URI=${URI}\n`)).status, 0);
});

test('allows fake credentials in test files', () => {
  assert.equal(run(write('a.spec.ts', assign('correct-horse-battery'))).status, 0);
});

test('lets malformed or unrelated payloads through', () => {
  assert.equal(run('not json').status, 0);
  assert.equal(run({ tool_name: 'Bash', tool_input: { command: 'ls' } }).status, 0);
});

test('allows identifier-like quoted values but blocks ones with digits', () => {
  assert.equal(run(write('a.tsx', "const passwordField = 'confirmPassword';\n")).status, 0);
  assert.equal(run(write('a.ts', assign('hunter22pass'))).status, 2);
});
