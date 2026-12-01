/**
 * Secret detection shared by auto-commit (staged diffs) and the Claude Code
 * PreToolUse hook (content about to be written).
 */

// Match secret *values*, not mere mentions of variable names, so that code and
// docs referring to e.g. MONGODB_URI can still be committed.
const SECRET_PATTERNS = [
  /gh[pousr]_[A-Za-z0-9]{36}|github_pat_[A-Za-z0-9_]{22,}/,
  /AKIA[0-9A-Z]{16}/,
  /-----BEGIN [A-Z ]*PRIVATE KEY-----/,
  /mongodb(\+srv)?:\/\/[^\s:\/<>$]+:[^\s@<>$]+@/,
  // NAME=value / name: "value", where the value is long and contains a digit.
  /(api[_-]?key|secret|password|token)\w*["']?\s*[:=]\s*["']?(?=[A-Za-z0-9+\/_-]*\d)[A-Za-z0-9+\/_-]{16,}/i
];

// Any quoted literal assigned to such a name (code, JSON or YAML). Values that
// start like a path or a version range are not secrets. Test files are exempt
// because they are full of fake credentials; the patterns above still apply.
const QUOTED_LITERAL =
  /(api[_-]?key|secret|password|token)\w*["']?\s*[:=]\s*["'](?![\/^~])[^"'\s$<{]{8,}["']/i;
const TEST_FILE = /\.(spec|test)\.[cm]?[jt]sx?\t?$/;

/** Returns the first offending line of `text`, or null. */
function findSecret(text, file = '', { lenient = false } = {}) {
  for (const line of text.split('\n')) {
    // lenient (used while editing): a quoted value without digits, such as
    // 'confirmPassword', is an identifier or label rather than a credential
    const literal = QUOTED_LITERAL.exec(line);
    const isLiteral = literal && !(lenient && !/\d/.test(line.slice(literal.index)));
    if (SECRET_PATTERNS.some((p) => p.test(line)) ||
      (!TEST_FILE.test(file) && isLiteral)) {
      return line;
    }
  }
  return null;
}

module.exports = { SECRET_PATTERNS, QUOTED_LITERAL, TEST_FILE, findSecret };
