#!/usr/bin/env node

/**
 * Claude Code PreToolUse hook: blocks Write/Edit/MultiEdit calls whose new
 * content contains a secret. Reads the hook payload (JSON) from stdin:
 *   { tool_name, tool_input: { file_path, content | new_string | edits[] } }
 * Exit code 2 blocks the call and shows stderr to Claude; anything else lets it
 * through. Malformed input is allowed, so a broken payload never halts work.
 */

const { findSecret } = require('./secret-patterns');

function contentsOf(toolInput = {}) {
  return [
    toolInput.content,
    toolInput.new_string,
    ...(Array.isArray(toolInput.edits) ? toolInput.edits.map((e) => e && e.new_string) : []),
  ].filter((value) => typeof value === 'string');
}

/** Returns a message when the call must be blocked, otherwise null. */
function check(payload) {
  const input = payload && payload.tool_input;
  if (!input) return null;
  const file = typeof input.file_path === 'string' ? input.file_path : '';
  if (file.endsWith('.example')) return null;

  for (const text of contentsOf(input)) {
    if (findSecret(text, file, { lenient: true })) {
      return `Possible secret in the content for ${file || 'this file'}. Use an environment variable (.env.local) or a placeholder.`;
    }
  }
  return null;
}

if (require.main === module) {
  let raw = '';
  process.stdin.setEncoding('utf-8');
  process.stdin.on('data', (chunk) => (raw += chunk));
  process.stdin.on('end', () => {
    let payload;
    try {
      payload = JSON.parse(raw);
    } catch {
      process.exit(0);
    }
    const message = check(payload);
    if (message) {
      console.error(`BLOCKED: ${message}`);
      process.exit(2);
    }
  });
}

module.exports = { check };
