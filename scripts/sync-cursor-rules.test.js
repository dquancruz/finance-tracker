const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
const { convert, sync } = require('./sync-cursor-rules');

const SOURCE = '---\ndescription: Demo\npaths: ["apps/*/src/**"]\n---\n# Demo\n\n- Rule.\n';

function fixture(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'rules-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  fs.mkdirSync(path.join(root, '.claude', 'rules'), { recursive: true });
  fs.writeFileSync(path.join(root, '.claude', 'rules', 'demo.md'), SOURCE);
  return root;
}

const target = (root, file) => path.join(root, '.cursor', 'rules', file);

test('converts paths to globs and keeps the body', () => {
  const out = convert(SOURCE, 'demo.md');
  assert.ok(out.startsWith('---\ndescription: Demo\nglobs: apps/*/src/**\nalwaysApply: false\n---\n'));
  assert.ok(out.endsWith('# Demo\n\n- Rule.\n'));
});

test('rejects invalid frontmatter', () => {
  assert.throws(() => convert('# no frontmatter', 'a.md'), /missing frontmatter/);
  assert.throws(() => convert('---\ndescription: x\n---\n', 'a.md'), /missing "paths"/);
  assert.throws(() => convert('---\ndescription: x\npaths: src/**\n---\n', 'a.md'), /JSON array/);
  assert.throws(() => convert('---\ndescription: x\npaths: []\n---\n', 'a.md'), /non-empty/);
  for (const paths of ['"src"', '[1]', '[""]', '["a,b"]']) {
    assert.throws(() => convert(`---\ndescription: x\npaths: ${paths}\n---\n`, 'a.md'), /non-empty/);
  }
  for (const description of ['', '>', '[x] y', 'Rules: auth', 'Design # note']) {
    const source = `---\ndescription: ${description}\npaths: ["a"]\n---\n`;
    assert.throws(() => convert(source, 'a.md'), /plain text/);
  }
});

test('joins several globs and normalizes CRLF', () => {
  const source = '---\r\ndescription: Demo\r\npaths: ["a/**", "b/**"]\r\n---\r\nBody\r\n';
  const out = convert(source, 'demo.md');
  assert.match(out, /^globs: a\/\*\*, b\/\*\*$/m);
  assert.equal(out.includes('\r'), false);
});

test('check reports a missing rule without writing it', (t) => {
  const root = fixture(t);
  assert.deepEqual(sync(root, { check: true }), ['demo.mdc']);
  assert.equal(fs.existsSync(path.join(root, '.cursor')), false);
});

test('sync writes rules and a second check is clean', (t) => {
  const root = fixture(t);
  assert.deepEqual(sync(root), ['demo.mdc']);
  assert.deepEqual(sync(root, { check: true }), []);
});

test('check detects edits and orphans; sync repairs them', (t) => {
  const root = fixture(t);
  sync(root);
  fs.appendFileSync(target(root, 'demo.mdc'), 'manual edit\n');
  fs.writeFileSync(target(root, 'orphan.mdc'), 'old\n');
  assert.deepEqual(sync(root, { check: true }), ['demo.mdc', 'orphan.mdc']);
  assert.match(fs.readFileSync(target(root, 'demo.mdc'), 'utf-8'), /manual edit/);
  assert.equal(fs.existsSync(target(root, 'orphan.mdc')), true);
  sync(root);
  assert.equal(fs.existsSync(target(root, 'orphan.mdc')), false);
  assert.deepEqual(sync(root, { check: true }), []);
});

test('command line: --check fails without writing, sync repairs, bad input exits 1', (t) => {
  const root = fixture(t);
  fs.mkdirSync(path.join(root, 'scripts'));
  const script = path.join(root, 'scripts', 'sync-cursor-rules.js');
  fs.copyFileSync(path.join(__dirname, 'sync-cursor-rules.js'), script);
  const run = (...args) => spawnSync(process.execPath, [script, ...args], { encoding: 'utf-8' });

  const stale = run('--check');
  assert.equal(stale.status, 1);
  assert.match(stale.stderr, /out of sync: demo\.mdc/);
  assert.equal(fs.existsSync(target(root, 'demo.mdc')), false);

  assert.equal(run('--chek').status, 1);
  assert.equal(fs.existsSync(target(root, 'demo.mdc')), false);

  assert.equal(run().status, 0);
  assert.equal(run('--check').status, 0);

  fs.writeFileSync(path.join(root, '.claude', 'rules', 'bad.md'), '# no frontmatter');
  assert.equal(run('--check').status, 1);
});

test('repository rules are in sync', () => {
  assert.deepEqual(sync(path.resolve(__dirname, '..'), { check: true }), []);
});
