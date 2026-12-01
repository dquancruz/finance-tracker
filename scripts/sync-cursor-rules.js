#!/usr/bin/env node

/**
 * Generates .cursor/rules/*.mdc from .claude/rules/*.md (the source).
 *
 *   npm run rules:sync    write the Cursor rules
 *   npm run rules:check   exit 1 if they are out of sync
 *
 * Source frontmatter: `description: <text>` and `paths: <JSON array>`.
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
  let paths;
  try {
    paths = JSON.parse(field('paths'));
  } catch (error) {
    throw new Error(`${name}: "paths" must be a one-line JSON array (${error.message})`);
  }
  if (!Array.isArray(paths) || paths.length === 0) {
    throw new Error(`${name}: "paths" must be a non-empty array`);
  }

  return [
    '---',
    `description: ${description}`,
    `globs: ${JSON.stringify(paths)}`,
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
  const check = process.argv.includes('--check');
  try {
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
