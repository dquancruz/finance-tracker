# Releases and protection of `main`

## How a release happens

1. A PR with Conventional Commits is merged into `main`.
2. `.github/workflows/release-please.yml` opens or updates a release PR with the
   next version in `package.json`, `package-lock.json`,
   `.release-please-manifest.json` and `CHANGELOG.md`.
3. Merging the release PR creates the `vX.Y.Z` tag and the GitHub release.

Nothing is pushed to `main` directly. Only `feat`, `fix`, `deps` and breaking
changes (`!` or `BREAKING CHANGE`) open a release; `chore`, `docs`, `ci` and
similar commits wait for the next one. A breaking change bumps the major version.

Do not edit the version by hand: `npm run test:scripts` fails if the manifest,
`package.json` and the lockfile disagree.

## One-time setup: `RELEASE_PLEASE_TOKEN`

PRs opened with the workflow's own `GITHUB_TOKEN` do not trigger other
workflows, so the required checks would never run on the release PR.

1. GitHub → Settings → Developer settings → Fine-grained personal access tokens.
2. Repository access: only `finance-tracker`.
3. Repository permissions: **Contents** read and write, **Pull requests** read
   and write.
4. Set an expiration date and note it; releases stop when the token expires.
5. In the repository: Settings → Secrets and variables → Actions → new secret
   `RELEASE_PLEASE_TOKEN`. Or run `gh secret set RELEASE_PLEASE_TOKEN`, which
   prompts for the value.

## Protection of `main`

Apply it after release-please is on `main`; the previous release workflow pushed
to `main` and would fail.

The rules require a PR with the three CI checks, apply to administrators and
block force pushes and branch deletion:

```bash
gh api -X PUT repos/dquancruz/finance-tracker/branches/main/protection --input - <<'JSON'
{
  "required_status_checks": {
    "strict": false,
    "contexts": ["Validate PR", "E2E Tests (web)", "Automated Code Review"]
  },
  "enforce_admins": true,
  "required_pull_request_reviews": { "required_approving_review_count": 0 },
  "restrictions": null,
  "allow_force_pushes": false,
  "allow_deletions": false
}
JSON
```

Renaming a job in `pr-validation.yml` requires updating the check names here and
in the repository settings, or every PR stays blocked.
