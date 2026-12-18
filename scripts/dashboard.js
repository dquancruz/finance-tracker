#!/usr/bin/env node

/**
 * Dashboard Script
 * 
 * Muestra progreso en tiempo real del agente-orchestrator
 * Estado de GitHub PRs y commits
 * Resultado de los tests
 * 
 * Usage:
 *   node scripts/dashboard.js --watch
 *   npm run dashboard
 */

const fs = require('fs');
const path = require('path');
const https = require('https');
const minimist = require('minimist');
const { execSync } = require('child_process');

// ============================================================================
// CONFIGURATION
// ============================================================================

const config = {
  refreshInterval: 5000, // 5 seconds
  githubToken: process.env.GITHUB_TOKEN,
  githubOwner: process.env.GITHUB_OWNER || 'org',
  githubRepo: process.env.GITHUB_REPO || 'repo'
};

// ============================================================================
// COLORS & FORMATTING
// ============================================================================

const colors = {
  reset: '\x1b[0m',
  bold: '\x1b[1m',
  dim: '\x1b[2m',
  red: '\x1b[31m',
  green: '\x1b[32m',
  yellow: '\x1b[33m',
  blue: '\x1b[34m',
  cyan: '\x1b[36m',
  white: '\x1b[37m',
  bgBlue: '\x1b[44m',
  bgGreen: '\x1b[42m'
};

const icons = {
  success: '✅',
  error: '❌',
  warning: '⚠️',
  info: 'ℹ',
  clock: '⏱️',
  rocket: '🚀',
  git: '📦',
  test: '🧪',
  bug: '🐛',
  feature: '✨',
  doc: '📚'
};

function colorize(text, color) {
  return `${colors[color]}${text}${colors.reset}`;
}

function bold(text) {
  return `${colors.bold}${text}${colors.reset}`;
}

// ============================================================================
// GITHUB API
// ============================================================================

function makeGitHubRequest(path) {
  return new Promise((resolve, reject) => {
    const options = {
      hostname: 'api.github.com',
      path,
      method: 'GET',
      headers: {
        'Authorization': `token ${config.githubToken}`,
        'Accept': 'application/vnd.github.v3+json',
        'User-Agent': 'Dashboard'
      }
    };

    const req = https.request(options, (res) => {
      let body = '';
      res.on('data', (chunk) => (body += chunk));
      res.on('end', () => {
        try {
          resolve(JSON.parse(body));
        } catch (e) {
          reject(e);
        }
      });
    });

    req.on('error', reject);
    req.end();
  });
}

async function getGitHubPRs() {
  try {
    const path = `/repos/${config.githubOwner}/${config.githubRepo}/pulls?state=open`;
    return await makeGitHubRequest(path);
  } catch {
    return [];
  }
}

// ============================================================================
// GIT FUNCTIONS
// ============================================================================

function getRecentCommits(branch = 'HEAD', count = 5) {
  try {
    const output = execSync(`git log ${branch} --oneline -${count}`, {
      encoding: 'utf-8'
    });

    return output.split('\n').filter(Boolean).map(line => {
      const [sha, ...messageParts] = line.split(' ');
      return {
        sha: sha.slice(0, 7),
        message: messageParts.join(' ').slice(0, 50)
      };
    });
  } catch {
    return [];
  }
}

function getTestResults() {
  // execSync throws on a non-zero exit code, which means failing tests
  try {
    execSync('npm test --silent', { stdio: 'ignore' });
    return { status: 'passing' };
  } catch {
    return { status: 'failing' };
  }
}

// ============================================================================
// DASHBOARD RENDERING
// ============================================================================

function clearScreen() {
  console.clear();
}

function renderHeader() {
  console.log(colorize('╔════════════════════════════════════════════════════════════╗', 'cyan'));
  console.log(colorize('║', 'cyan') + bold('  AGENT-ORCHESTRATOR PROGRESS DASHBOARD') + colorize('  ║', 'cyan'));
  console.log(colorize('╚════════════════════════════════════════════════════════════╝', 'cyan'));
  console.log();
}

function renderCommitsSection(commits = []) {
  console.log(colorize(`${icons.git} RECENT COMMITS`, 'blue'));
  console.log(colorize('─'.repeat(60), 'dim'));

  if (!commits || commits.length === 0) {
    console.log(colorize('  No commits yet', 'dim'));
  } else {
    commits.forEach(commit => {
      console.log(`  ${colorize(commit.sha, 'cyan')} ${commit.message}`);
    });
  }
  console.log();
}

function renderTestsSection(testResults = {}) {
  console.log(colorize(`${icons.test} TESTS`, 'blue'));
  console.log(colorize('─'.repeat(60), 'dim'));

  const statusColor = testResults.status === 'passing' ? 'green' : 'red';
  const statusIcon = testResults.status === 'passing' ? icons.success : icons.error;

  console.log(
    `  ${statusIcon} Status: ${colorize(testResults.status, statusColor)}`
  );
  console.log();
}

function renderPRSection(prs = []) {
  console.log(colorize(`📤 PULL REQUESTS`, 'blue'));
  console.log(colorize('─'.repeat(60), 'dim'));

  if (!prs || prs.length === 0) {
    console.log(colorize('  No open PRs', 'dim'));
  } else {
    prs.slice(0, 3).forEach(pr => {
      const stateColor = pr.state === 'open' ? 'yellow' : 'green';
      console.log(
        `  #${pr.number} ${pr.title}\n` +
        `     State: ${colorize(pr.state, stateColor)} | Created: ${pr.created_at.slice(0, 10)}`
      );
    });
  }
  console.log();
}

function renderProgressBar(current, total) {
  const percentage = Math.round((current / total) * 100);
  const filled = Math.round((percentage / 100) * 20);
  const empty = 20 - filled;

  const bar = colorize('█'.repeat(filled), 'green') + '░'.repeat(empty);
  return `${bar} ${percentage}%`;
}

function renderFooter(lastUpdate) {
  console.log(colorize('─'.repeat(60), 'dim'));
  console.log(
    colorize('Last updated: ', 'dim') +
    lastUpdate.toLocaleTimeString() +
    colorize(' | Press Ctrl+C to exit', 'dim')
  );
}

// ============================================================================
// MAIN DASHBOARD
// ============================================================================

let cachedTestResults = null;

async function renderDashboard(watch = false) {
  clearScreen();
  renderHeader();

  // Load data
  let testResults = {};
  let commits = [];
  let prs = [];

  try {
    // The suite is slow: run it on the first render only, then reuse the result
    testResults = cachedTestResults || (cachedTestResults = getTestResults());
    commits = getRecentCommits('HEAD', 5);
    prs = await getGitHubPRs();
  } catch (error) {
    console.log(colorize(`Error loading data: ${error.message}`, 'red'));
  }

  // Render sections
  renderCommitsSection(commits);
  renderTestsSection(testResults);
  renderPRSection(prs);

  // Progress summary
  console.log(colorize(`${icons.rocket} PROGRESS SUMMARY`, 'blue'));
  console.log(colorize('─'.repeat(60), 'dim'));
  console.log(`  Total PRs: ${prs.length}`);
  console.log(`  Recent commits: ${commits.length}`);
  console.log(`  Tests: ${testResults.status}`);
  console.log();

  renderFooter(new Date());

  if (watch) {
    setTimeout(() => renderDashboard(watch), config.refreshInterval);
  }
}

// ============================================================================
// MAIN EXECUTION
// ============================================================================

async function main() {
  const args = minimist(process.argv.slice(2), {
    alias: {
      w: 'watch',
      h: 'help'
    },
    boolean: ['watch', 'help']
  });

  if (args.help) {
    console.log(`
Dashboard Script

Usage:
  node scripts/dashboard.js [options]

Options:
  --watch, -w     Watch mode (refresh every 5 seconds)
  --help, -h      Show this help

Examples:
  npm run dashboard
  npm run dashboard -- --watch
    `);
    process.exit(0);
  }

  const watch = args.watch || false;

  try {
    await renderDashboard(watch);
  } catch (error) {
    console.error(colorize(`Fatal error: ${error.message}`, 'red'));
    process.exit(1);
  }
}

// ============================================================================
// ENTRY POINT
// ============================================================================

if (require.main === module) {
  main();
}

module.exports = { getTestResults };
