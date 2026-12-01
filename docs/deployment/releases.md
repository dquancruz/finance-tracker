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

Merge PRs with **squash and merge**, using the PR title (a Conventional Commit)
as the commit subject. release-please reads the commits on `main`; a plain merge
commit ("Merge pull request #1 ...") is not a Conventional Commit. `perf` and
`revert` also open a release.

Do not edit the version by hand: `npm run test:scripts` fails if the manifest,
`package.json` and the lockfile disagree.

## One-time setup: `RELEASE_PLEASE_TOKEN`

Create the secret **before merging the release-please PR**: the workflow fails on
every push to `main` while it is missing.

PRs opened with the workflow's own `GITHUB_TOKEN` do not trigger other
workflows, so the required checks would never run on the release PR.

1. GitHub → Settings → Developer settings → Fine-grained personal access tokens.
2. Repository access: only `finance-tracker`.
3. Repository permissions: **Contents** read and write, **Pull requests** read
   and write.
4. Set an expiration date and put a reminder in your calendar: when the token expires, the release PR silently stops updating.
5. In the repository: Settings → Secrets and variables → Actions → new secret
   `RELEASE_PLEASE_TOKEN`. Or run `gh secret set RELEASE_PLEASE_TOKEN`, which
   prompts for the value.

### The token expires: how to renew it

Symptoms: the "Release PR" workflow fails with a 401/403 or the release PR stops
updating after a merge to `main`.

1. Generate a new fine-grained token with the same settings as above (only this
   repository; Contents and Pull requests read and write) and a new expiration date.
2. Replace the secret: `gh secret set RELEASE_PLEASE_TOKEN` (paste the new value
   when prompted).
3. Re-run the failed "Release Please" run from the Actions tab, or push any
   commit to `main`.
4. Delete the old token under Settings → Developer settings.
5. Update the calendar reminder to a few days before the new expiration.

## Protection of `main`

Apply it after release-please is on `main`; the previous release workflow pushed
to `main` and would fail.

The rules require a PR with the four CI checks (the audit is its own job so a new
advisory does not hide the test results, but it stays mandatory), apply to administrators and
block force pushes and branch deletion:

```bash
gh api -X PUT repos/dquancruz/finance-tracker/branches/main/protection --input - <<'JSON'
{
  "required_status_checks": {
    "strict": false,
    "contexts": ["Validate PR", "Audit production dependencies", "E2E Tests (web)", "Automated Code Review"]
  },
  "enforce_admins": true,
  "required_pull_request_reviews": { "required_approving_review_count": 0 },
  "restrictions": null,
  "allow_force_pushes": false,
  "allow_deletions": false
}
JSON
```

`strict` is `false` on purpose: a release PR opened against an older `main` can
merge without re-running the checks. With `enforce_admins` on, a release PR whose
checks fail cannot be bypassed; fix the cause or close and recreate the PR.

Renaming a job in `pr-validation.yml` requires updating the check names here and
in the repository settings, or every PR stays blocked.
