# Deployment pipeline (GitHub Actions)

`.github/workflows/deploy.yml`: build the image → push to the stack's ECR repository →
`aws cloudformation deploy` of `ott-app.yaml` with the new `ImageTag` (all other parameters keep
their values) → wait for the ECS rollout (the circuit breaker rolls back a bad image) → check
`/api/health?deep=1` on the stack's `AppUrl`.

| Trigger | Deploys to |
|---|---|
| push to `master` (app changes; docs, load test and other stacks' files are ignored) | dev |
| release tag `v*` (GitHub Releases) | prod, after approval in the `prod` environment |
| Actions → Deploy → Run workflow, *Use workflow from* = branch/tag | dev (`master`, `hotfix/*`, `v*`) or prod (`v*` only) |

A `plan` job refuses anything else (e.g. prod from a branch). The ref is never a free-text input,
so the GitHub environment rules always apply to what is actually deployed. Team workflow, releases,
hotfixes and rollback: `CONTRIBUTING.md`. PR checks: `.github/workflows/ci.yml`.

The app stack (`vyoma-ott-<env>-app`) must already exist; create it by hand first (`README.md`).

## Access model

No AWS keys are stored in GitHub. Stack `vyoma-ott-cicd` (`ott-cicd.yaml`) creates:

| Identity | Can do |
|---|---|
| GitHub OIDC provider | lets GitHub Actions jobs sign in to AWS |
| `vyoma-ott-github-deploy` | assumed only by jobs in the GitHub environments `dev`/`prod` of this repository (matched by the repo's immutable OIDC subject, which includes the org and repo IDs: `GitHubOwnerId`/`GitHubRepoId`); pushes to `vyoma-ott-*` ECR repositories, creates/executes change sets on `vyoma-ott-*-app` stacks, passes the role below to CloudFormation |
| `vyoma-ott-cfn-deploy` | what CloudFormation uses to change the app stack. It can manage the app's AWS services, but for IAM only the `vyoma-ott-*-ecs-execution` roles, and only while they carry the boundary below |
| `vyoma-ott-app-role-boundary` | permissions boundary for those roles: pull `vyoma-ott-*` images, write `/ecs/vyoma-ott-*` logs, read secrets tagged `project=ott`. No IAM rights |

Because a workflow run controls the template, the pipeline must not be able to raise its own
permissions. The CloudFormation role is denied all IAM changes to the two pipeline roles, the
boundary policy and the OIDC provider, cannot remove boundaries, and can only create or touch
secrets tagged `project=ott` (it cannot tag other secrets or share secrets outside the account).

`infra/cicd-policy-check.sh` verifies this with the IAM policy simulator: escalation attempts
must be denied, the actions a deploy needs must be allowed.

**Secrets must carry the tag `project=ott`** to be readable by the app. The app stack tags the
secrets it creates; for prod's existing database, tag the `DATABASE_URL` secret yourself
(Secrets Manager → secret → Tags → `project` = `ott`).

## One-time setup

1. **AWS**: create (or update) stack `vyoma-ott-cicd` from `ott-cicd.yaml`, tick the IAM box. If
   IAM → Identity providers already lists `token.actions.githubusercontent.com`, put its ARN in
   `ExistingOidcProviderArn`; otherwise leave it empty.
2. **Check**: in CloudShell, upload and run `bash cicd-policy-check.sh`; it must end with
   `All checks passed.`
3. **GitHub** (repo Settings → Environments, needs repo admin):
   - `dev`: deployment branches and tags → `master`, `hotfix/*`, tags `v*`
   - `prod`: deployment tags → `v*` only, plus required reviewers Optional environment variables:
   - `APP_BASE_URL`: public site URL compiled into the app (links, sitemap, emails). Default: the
     stack's `AppUrl` output (the load balancer URL until a domain is set).
   - `VAPID_PUBLIC_KEY`: web push public key (`NEXT_PUBLIC_VAPID_PUBLIC_KEY`).

## Not automated

Database schema changes (`prisma db push`, see `README.md` step 4), the storage stacks and this
stack itself are changed by hand.

## Testing

- Templates: `cfn-lint infra/ott-cicd.yaml`
- Permissions: `infra/cicd-policy-check.sh` (needs the stack in AWS)
- Workflow: create the app stack, then Actions → Deploy → Run workflow → `dev`; the run summary
  shows the deployed tag and URL.
