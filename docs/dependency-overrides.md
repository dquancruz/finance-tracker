# Dependency overrides

Entries in the `overrides` field of the root `package.json`. JSON has no
comments, so the reason and the exit condition for each one live here.

## `ws`: `^8.23.0`

- **Why:** advisory GHSA-37g9-w4hg-h9qr (memory exhaustion in `ws` before 8.23.0)
  fails `npm audit --omit=dev`. `engine.io-client` (via `socket.io-client`, used
  by the web app) pins `ws` to `~8.21.0`, so the advisory cannot be resolved by
  updating the lockfile alone.
- **Remove when:** a release of `engine.io-client` accepts `ws` 8.23 or newer
  (check `npm view engine.io-client dependencies.ws`). Then delete the override,
  run `npm install`, confirm `npm ls ws` shows only 8.23 or newer and that
  `npm audit --omit=dev --audit-level=high` passes.
- **Tracking:** https://github.com/dquancruz/finance-tracker/issues/67
