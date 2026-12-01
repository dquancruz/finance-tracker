const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const readJson = (file) =>
  JSON.parse(fs.readFileSync(path.join(__dirname, '..', file), 'utf-8'));

// release-please computes the next version from the manifest. If it drifts from
// package.json it would try to reuse a version that is already tagged.
test('release manifest, package.json and lockfile agree on the version', () => {
  const { version } = readJson('package.json');
  const lock = readJson('package-lock.json');

  assert.equal(readJson('.release-please-manifest.json')['.'], version);
  assert.equal(lock.version, version);
  assert.equal(lock.packages[''].version, version);
});
