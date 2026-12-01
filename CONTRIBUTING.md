# Working on vyoma-ott-platform

One long-lived branch (`master`), short-lived work branches, pull requests for every change,
and release **tags** for production.

```
 feat/… fix/… ──PR + 1 approval + CI──▶ master ──auto──▶ DEV
                                           │
                       tag v2026.12.05 on a commit tested on dev
                                           ▼
                                   approval ──▶ PROD
```

| Environment | Runs | Deploys when |
|---|---|---|
| **dev** | the latest `master` | automatically after every merge (Actions → Deploy) |
| **prod** | a release tag (`v2026.12.05`) | a release is published **and** approved in the GitHub `prod` environment |

Nobody pushes to `master` directly - including admins. Production is never a branch.

## 1. Branches

- Start from the latest `master`, one branch per task, merged and deleted within days:
  ```bash
  git switch master && git pull
  git switch -c fix/offline-freeze        # feat/…  fix/…  infra/…  chore/…  docs/…
  ```
- Working on something for more than 2–3 days? Merge `master` into your branch daily
  (`git fetch origin && git merge origin/master`) so conflicts stay small.
- Unfinished features can be merged **switched off** behind a feature flag (admin settings,
  `FEATURE_*` in `SystemSetting`), so `master` stays releasable.

## 2. Commits

Small, focused commits with a clear message: `type(scope): what changed`, e.g.
`fix(offline): stop service worker caching JS chunks`. Types: `feat`, `fix`, `perf`, `refactor`,
`style`, `infra`, `ci`, `docs`, `test`, `chore`.

Set your own identity once: `git config --global user.name "…"` and `user.email "…"`.

## 3. Pull requests

```bash
git push -u origin fix/offline-freeze
gh pr create --base master --fill          # or "Compare & pull request" on GitHub
```

- **One topic per PR**, ideally under ~400 lines of real code (generated files and lockfiles
  aside). Large changes: split them (e.g. app / infrastructure / pipeline / tests).
- Description: **what** changed, **why**, **how you tested it**, anything risky.
- CI must be green: **Type check**, **Docker build**, **Infrastructure templates**.
- Review feedback: push fixes to the **same branch**, then "Re-request review".

## 4. Review and merge

- **1 approval** from someone else is required; you cannot approve your own PR.
- Reviewer: read **Files changed**, comment on lines, then **Review changes → Approve /
  Request changes**.
- Merge with **Squash and merge**, then **Delete branch**. Conflicts: the author merges
  `origin/master` into the branch and pushes.
- After merging, Actions → **Deploy** updates dev (~10–15 min). Check the run is green.

## 5. Releasing to production

1. Check the latest `master` on dev (QA; load test for performance-sensitive changes).
2. GitHub → **Releases → Draft a new release** → **Choose a tag** → type `vYYYY.MM.DD`
   (second release on a day: `vYYYY.MM.DD.1`) → **Create new tag on publish** → target `master`
   → **Generate release notes** → **Publish release**.
3. Actions → Deploy for the tag waits at **prod** → an approver clicks **Review deployments →
   Approve**.
4. Check the prod site and `/api/health?deep=1`.

Rules: only tag commits that ran on dev; never move or reuse a tag - fix forward with a new one.

## 6. Hotfixes

**`master` is releasable** (usual case): normal fix PR → merge → check on dev → new release tag.

**`master` has unreleased work that must not go to prod yet:**

```bash
git fetch --tags
git switch -c hotfix/payment-callback v2026.12.05     # from the tag prod is running
# fix, commit, push
```
1. Test on dev: Actions → **Deploy** → **Run workflow** → *Use workflow from*: `hotfix/payment-callback`,
   environment `dev`. (Dev now runs prod's version + the fix - tell the team.)
2. Release from the hotfix branch: Releases → new tag `v2026.12.05.1`, **target `hotfix/payment-callback`**
   → publish → approve.
3. **Open a PR from the hotfix branch into `master`** so the fix is in the next release too.

## 7. Rollback

Actions → **Deploy** → **Run workflow** → *Use workflow from*: the previous tag (e.g. `v2026.12.01`),
environment `prod` → approve. Faster in an emergency: CloudFormation → `vyoma-ott-prod-app` →
update with the previous `ImageTag` (ECR keeps the last 30 images).

## 8. Testing your change

| When | Where |
|---|---|
| While developing | locally: `npm run dev` (local Postgres, `.env`) |
| After merge | **dev** (always the latest `master`) |
| Before merge, if it really needs AWS | merge it behind a feature flag (switched off), then switch it on in **dev's** admin panel to test. Only real hotfixes (`hotfix/…`) are deployed to dev from a branch. |
| Performance | Gatling in `loadtest/` (see its README; size the service first) |

## 9. Changes that are not just code

| Change | How |
|---|---|
| Database schema (`prisma/schema.prisma`) | must work with old **and** new code (rolling deploys run both): add first, remove in a later release. Run `npx prisma db push` against each environment **before** its deploy. |
| Secrets (Razorpay, SMTP, …) | Secrets Manager, per environment (stack output `AppConfigSecretArn`), then redeploy |
| Feature flags, theme, prices | admin panel of that environment |
| Build-time settings (`APP_BASE_URL`, `VAPID_PUBLIC_KEY`) | GitHub → Settings → Environments → dev/prod → Variables, then redeploy |
| Infrastructure (`infra/ott-app.yaml`) | PR; applied to dev on merge and to prod with the next release |
| Stack parameters (task counts, DB size) | CloudFormation → stack → Update → *Use existing template*; mention it in the team chat |
| Storage / pipeline stacks | PR, then a **change set** by hand (see `infra/storage.md`, `infra/cicd.md`) |

Never change resources the stacks manage (ECS service, task definitions, alarms…) directly in the
console - the next deploy overwrites it.

## 10. Repository settings (admins)

- **Branches → `master`**: require a PR with 1 approval; require status checks **Type check**,
  **Docker build**, **Infrastructure templates**; ☑ *Do not allow bypassing the above settings*.
- **General → Pull Requests**: allow squash merging; ☑ *Automatically delete head branches*.
- **Environments**:
  - `dev`: deployment branches and tags → `master`, `hotfix/*`, tags `v*`
  - `prod`: deployment tags → `v*` only; ☑ *Required reviewers* (lead + manager)
- **Tags → rulesets**: restrict creating/updating/deleting `v*` tags to maintainers.
