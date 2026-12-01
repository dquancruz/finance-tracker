const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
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
  assert.match(out, /^---\ndescription: Demo\nglobs: \["apps\/\*\/src\/\*\*"\]\nalwaysApply: false\n---\n/);
  assert.ok(out.endsWith('# Demo\n\n- Rule.\n'));
});

test('rejects invalid frontmatter', () => {
  assert.throws(() => convert('# no frontmatter', 'a.md'), /missing frontmatter/);
  assert.throws(() => convert('---\ndescription: x\n---\n', 'a.md'), /missing "paths"/);
  assert.throws(() => convert('---\ndescription: x\npaths: src/**\n---\n', 'a.md'), /JSON array/);
  assert.throws(() => convert('---\ndescription: x\npaths: []\n---\n', 'a.md'), /non-empty/);
});

test('check reports a missing rule without writing it', (t) => {
  const root = fixture(t);
  assert.deepEqual(sync(root, { check: true }), ['demo.mdc']);
  assert.equal(fs.existsSync(target(root, 'demo.mdc')), false);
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
  sync(root);
  assert.equal(fs.existsSync(target(root, 'orphan.mdc')), false);
  assert.deepEqual(sync(root, { check: true }), []);
});

test('repository rules are in sync', () => {
  assert.deepEqual(sync(path.resolve(__dirname, '..'), { check: true }), []);
});
