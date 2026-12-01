#!/usr/bin/env node

/**
 * Generates .cursor/rules/*.mdc from .claude/rules/*.md (the source).
 *
 *   npm run rules:sync    write the Cursor rules
 *   npm run rules:check   exit 1 if they are out of sync
 *
 * Source frontmatter: `description: <text>` and `paths: <JSON array>`.
 * Cursor expects `globs` as a comma-separated, unquoted list.
 * Subfolders of the source directory are not supported.
 */

const fs = require('fs');
const path = require('path');

const SOURCE_DIR = path.join('.claude', 'rules');
const TARGET_DIR = path.join('.cursor', 'rules');

function convert(source, name) {
  const match = source.replace(/\r\n/g, '\n').match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);
  if (!match) throw new Error(`${name}: missing frontmatter`);
  const [, frontmatter, body] = match;

  const field = (key) => {
    const line = frontmatter.split('\n').find((l) => l.startsWith(`${key}:`));
    if (!line) throw new Error(`${name}: missing "${key}" in frontmatter`);
    return line.slice(key.length + 1).trim();
  };

  const description = field('description');
  // Emitted as a plain YAML scalar, so reject anything YAML would reinterpret.
  if (!/^[A-Za-z0-9]/.test(description) || /: | #|:$/.test(description)) {
    throw new Error(`${name}: "description" must be plain text (no ": " or " #")`);
  }
  let paths;
  try {
    paths = JSON.parse(field('paths'));
  } catch (error) {
    throw new Error(`${name}: "paths" must be a one-line JSON array (${error.message})`);
  }
  const isGlob = (p) => typeof p === 'string' && p.length > 0 && !p.includes(',');
  if (!Array.isArray(paths) || paths.length === 0 || !paths.every(isGlob)) {
    throw new Error(`${name}: "paths" must be a non-empty array of globs without commas`);
  }

  return [
    '---',
    `description: ${description}`,
    `globs: ${paths.join(', ')}`,
    'alwaysApply: false',
    '---',
    `<!-- Generated from .claude/rules/${name}. Do not edit; run: npm run rules:sync -->`,
    body,
  ].join('\n');
}

/** Writes (or, with `check`, only compares) the rules. Returns the stale files. */
function sync(root, { check = false } = {}) {
  const sourceDir = path.join(root, SOURCE_DIR);
  const targetDir = path.join(root, TARGET_DIR);

  const expected = new Map(
    fs
      .readdirSync(sourceDir)
      .filter((file) => file.endsWith('.md'))
      .map((file) => [
        file.replace(/\.md$/, '.mdc'),
        convert(fs.readFileSync(path.join(sourceDir, file), 'utf-8'), file),
      ]),
  );

  if (!check) fs.mkdirSync(targetDir, { recursive: true });
  const existing = fs.existsSync(targetDir)
    ? fs.readdirSync(targetDir).filter((file) => file.endsWith('.mdc'))
    : [];

  const stale = [];
  for (const [file, content] of expected) {
    const target = path.join(targetDir, file);
    const current = fs.existsSync(target)
      ? fs.readFileSync(target, 'utf-8').replace(/\r\n/g, '\n')
      : null;
    if (current === content) continue;
    stale.push(file);
    if (!check) fs.writeFileSync(target, content);
  }
  for (const file of existing) {
    if (expected.has(file)) continue;
    stale.push(file);
    if (!check) fs.unlinkSync(path.join(targetDir, file));
  }
  return stale.sort();
}

if (require.main === module) {
  const args = process.argv.slice(2);
  const check = args.includes('--check');
  try {
    const unknown = args.filter((arg) => arg !== '--check');
    if (unknown.length > 0) throw new Error(`Unknown argument: ${unknown.join(' ')}`);
    const stale = sync(path.resolve(__dirname, '..'), { check });
    if (check && stale.length > 0) {
      console.error(`Cursor rules out of sync: ${stale.join(', ')}\nRun: npm run rules:sync`);
      process.exit(1);
    }
    console.log(stale.length ? `Updated: ${stale.join(', ')}` : 'Cursor rules are in sync.');
  } catch (error) {
    console.error(error.message);
    process.exit(1);
  }
}

module.exports = { convert, sync };
