#!/usr/bin/env node

/**
 * Auto-Commit Script
 * 
 * Crea commits automáticamente siguiendo Conventional Commits format
 * Valida: tests, lint, types, secrets
 * Soporta GPG signing
 * 
 * Usage:
 *   node scripts/auto-commit.js --message "feat(reports): add filter" --files src/api.ts
 *   npm run auto-commit -- --message "fix(api): null handling" --files src/api.ts
 */

const { execSync, execFileSync } = require('child_process');
const path = require('path');
const fs = require('fs');
const minimist = require('minimist');

// ============================================================================
// CONFIGURATION
// ============================================================================

const config = {
  validateTests: true,
  validateLint: true,
  validateTypes: true,
  validateSecrets: true,
  signCommits: process.env.GPG_KEY_ID ? true : false,
  maxCommitMessageLength: 72,
  gitAuthorName: process.env.GIT_AUTHOR_NAME || 'Auto Agent',
  gitAuthorEmail: process.env.GIT_AUTHOR_EMAIL || 'agent@company.com',
};

// ============================================================================
// LOGGING
// ============================================================================

function log(message, type = 'info') {
  const colors = {
    info: '\x1b[36m',    // Cyan
    success: '\x1b[32m', // Green
    warning: '\x1b[33m', // Yellow
    error: '\x1b[31m',   // Red
    reset: '\x1b[0m'
  };

  const icon = {
    info: 'ℹ',
    success: '✅',
    warning: '⚠️',
    error: '❌'
  };

  const color = colors[type] || colors.info;
  console.log(`${icon[type]} ${color}${message}${colors.reset}`);
}

// ============================================================================
// VALIDATION FUNCTIONS
// ============================================================================

function validateTests() {
  log('Running tests...', 'info');
  try {
    execSync('npm test', {
      stdio: 'inherit',
      cwd: process.cwd()
    });
    log('Tests passed', 'success');
    return true;
  } catch (error) {
    log('Tests failed', 'error');
    return false;
  }
}

function validateLint() {
  log('Running linter...', 'info');
  try {
    execSync('npm run lint', {
      stdio: 'inherit',
      cwd: process.cwd()
    });
    log('Linting passed', 'success');
    return true;
  } catch (error) {
    log('Linting failed', 'error');
    return false;
  }
}

function validateTypes() {
  log('Running type check...', 'info');
  try {
    execSync('npm run type-check', {
      stdio: 'inherit',
      cwd: process.cwd()
    });
    log('Type check passed', 'success');
    return true;
  } catch (error) {
    log('Type check failed', 'error');
    return false;
  }
}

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

/** Scans the lines added by the staged changes. Blocks if it cannot scan. */
function validateSecrets() {
  log('Checking for secrets...', 'info');

  try {
    const diff = execFileSync(
      'git',
      ['diff', '--cached', '--unified=0', '--no-color', '--no-ext-diff', '--no-textconv',
        '--no-relative',
        '--text', '--', ':(top)', ':(top,exclude)*.example'],
      { encoding: 'utf-8', stdio: 'pipe', maxBuffer: 64 * 1024 * 1024 }
    );

    let file = '';
    let inHeader = false;
    for (const line of diff.split('\n')) {
      // "+++ " names a file only in the header; inside a hunk it is content
      if (line.startsWith('diff --git ')) {
        inHeader = true;
      } else if (line.startsWith('@@')) {
        inHeader = false;
      } else if (inHeader) {
        if (line.startsWith('+++ ')) file = line.slice(4).replace(/^b\//, '');
      } else if (line.startsWith('+') &&
        (SECRET_PATTERNS.some((p) => p.test(line)) ||
          (!TEST_FILE.test(file) && QUOTED_LITERAL.test(line)))) {
        log(`Potential secret found in ${file}`, 'error');
        return false;
      }
    }

    log('No secrets found', 'success');
    return true;
  } catch (error) {
    log(`Secret validation failed: ${error.message}`, 'error');
    return false;
  }
}

function validateCommitMessage(message) {
  // Conventional Commits format: type(scope): subject

  // Check format
  const regex = /^(feat|fix|refactor|perf|test|docs|style|chore|ci)(\(.+\))?!?: .+/;
  if (!regex.test(message)) {
    log(
      'Invalid commit message format\n' +
      'Expected: <type>(<scope>): <subject>\n' +
      'Example: feat(reports): add date filter',
      'error'
    );
    return false;
  }

  // Check length
  const firstLine = message.split('\n')[0];
  if (firstLine.length > config.maxCommitMessageLength) {
    log(
      `Commit message too long (${firstLine.length}/${config.maxCommitMessageLength} chars)`,
      'error'
    );
    return false;
  }

  return true;
}

function validateFiles(files) {
  if (!files || files.length === 0) {
    log('No files specified', 'error');
    return false;
  }

  for (const file of files) {
    if (!fs.existsSync(file)) {
      log(`File not found: ${file}`, 'error');
      return false;
    }
  }

  return true;
}

// ============================================================================
// COMMIT FUNCTIONS
// ============================================================================

function stageFiles(files) {
  log('Staging files...', 'info');
  try {
    execFileSync('git', ['add', '--', ...files], {
      stdio: 'inherit',
      cwd: process.cwd()
    });
    log(`Staged ${files.length} file(s)`, 'success');
    return true;
  } catch (error) {
    log('Failed to stage files', 'error');
    return false;
  }
}

function createCommit(message) {
  log('Creating commit...', 'info');

  try {
    // Arguments are passed without a shell, so the message is never evaluated
    const gitArgs = [
      '-c', `user.name=${config.gitAuthorName}`,
      '-c', `user.email=${config.gitAuthorEmail}`
    ];

    if (config.signCommits) {
      gitArgs.push('-c', `user.signingkey=${process.env.GPG_KEY_ID}`);
    }

    gitArgs.push('commit');

    if (config.signCommits) {
      gitArgs.push('-S');
    }

    gitArgs.push('-m', message);

    execFileSync('git', gitArgs, {
      stdio: 'inherit',
      cwd: process.cwd()
    });

    // Get SHA
    const sha = execSync('git rev-parse HEAD', {
      encoding: 'utf-8',
      stdio: 'pipe'
    }).trim();

    log(`Commit created: ${sha.slice(0, 7)}`, 'success');
    return { success: true, sha, message };
  } catch (error) {
    log(`Commit failed: ${error.message}`, 'error');
    return { success: false, error: error.message };
  }
}

function pushBranch(branch) {
  log(`Pushing to origin/${branch}...`, 'info');

  try {
    execFileSync('git', ['push', 'origin', branch], {
      stdio: 'inherit',
      cwd: process.cwd()
    });
    log(`Pushed to origin/${branch}`, 'success');
    return true;
  } catch (error) {
    log(`Push failed: ${error.message}`, 'error');
    return false;
  }
}

// ============================================================================
// MAIN EXECUTION
// ============================================================================

async function main() {
  const args = minimist(process.argv.slice(2), {
    alias: {
      m: 'message',
      f: 'files',
      p: 'push',
      h: 'help'
    }
  });

  // Show help
  if (args.help) {
    console.log(`
Auto-Commit Script

Usage:
  node scripts/auto-commit.js [options]

Options:
  --message, -m    Commit message (Conventional Commits format)
  --files, -f      Files to stage (comma-separated or multiple)
  --push, -p       Push to origin after commit (default: false)
  --help, -h       Show this help

Examples:
  node scripts/auto-commit.js \\
    --message "feat(reports): add date filter" \\
    --files src/api.ts,src/utils.ts \\
    --push

  npm run auto-commit -- \\
    --message "fix(api): handle null dates" \\
    --files "src/api.ts"
    `);
    process.exit(0);
  }

  // Validate inputs
  if (!args.message) {
    log('Missing required option: --message', 'error');
    process.exit(1);
  }

  const files = Array.isArray(args.files)
    ? args.files.flatMap(f => f.split(','))
    : (args.files ? args.files.split(',') : []);

  log('Auto-Commit Script Starting...', 'info');
  log(`Branch: ${execSync('git rev-parse --abbrev-ref HEAD', { encoding: 'utf-8' }).trim()}`, 'info');

  const currentBranch = execSync('git rev-parse --abbrev-ref HEAD', { encoding: 'utf-8' }).trim();
  if (args.push && (currentBranch === 'main' || currentBranch === 'master')) {
    log('Cannot push to main/master branch', 'error');
    process.exit(1);
  }

  // ========================================================================
  // VALIDATION PHASE
  // ========================================================================

  log('\n=== VALIDATION PHASE ===', 'info');

  if (!validateCommitMessage(args.message)) {
    process.exit(1);
  }

  if (!validateFiles(files)) {
    process.exit(1);
  }

  if (config.validateTests && !validateTests()) {
    log('Aborting: tests failed', 'error');
    process.exit(1);
  }

  if (config.validateLint && !validateLint()) {
    log('Aborting: linting failed', 'error');
    process.exit(1);
  }

  if (config.validateTypes && !validateTypes()) {
    log('Aborting: type check failed', 'error');
    process.exit(1);
  }

  // ========================================================================
  // COMMIT PHASE
  // ========================================================================

  log('\n=== COMMIT PHASE ===', 'info');

  if (!stageFiles(files)) {
    process.exit(1);
  }

  // Runs after staging so that new files passed with --files are scanned too
  if (config.validateSecrets && !validateSecrets()) {
    log('Aborting: secrets detected (changes remain staged)', 'error');
    process.exit(1);
  }

  const commitResult = createCommit(args.message);
  if (!commitResult.success) {
    process.exit(1);
  }

  // ========================================================================
  // PUSH PHASE
  // ========================================================================

  if (args.push) {
    log('\n=== PUSH PHASE ===', 'info');
    const branch = execSync('git rev-parse --abbrev-ref HEAD', {
      encoding: 'utf-8'
    }).trim();

    if (!pushBranch(branch)) {
      process.exit(1);
    }
  }

  // ========================================================================
  // SUCCESS
  // ========================================================================

  log('\n=== SUCCESS ===', 'success');
  log(`Commit: ${commitResult.sha.slice(0, 7)}`, 'success');
  log(`Message: ${commitResult.message}`, 'success');
  if (args.push) {
    log('Pushed: Yes', 'success');
  }

  process.exit(0);
}

// ============================================================================
// ENTRY POINT
// ============================================================================

main().catch((error) => {
  log(`Fatal error: ${error.message}`, 'error');
  process.exit(1);
});
