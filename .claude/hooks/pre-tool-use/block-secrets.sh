#!/usr/bin/env bash
# PreToolUse hook: blocks Write/Edit/MultiEdit calls that contain secrets.
# The detection lives in scripts/check-hook-secrets.js (shared with auto-commit).
exec node "$(dirname "$0")/../../../scripts/check-hook-secrets.js"
