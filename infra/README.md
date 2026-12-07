# Vyoma OTT on AWS

Everything runs in **us-east-1**. Two CloudFormation stacks per environment:

| Stack | Template | Contains |
|---|---|---|
| `vyoma-ott-<env>-storage` | `ott-storage.yaml` | S3 buckets, CloudFront, ECS task role (see `storage.md`) |
| `vyoma-ott-<env>-app` | `ott-app.yaml` | VPC, load balancer, ECR, ECS Fargate service + auto scaling, RDS PostgreSQL (dev), Secrets Manager, CloudWatch logs/dashboard/alarms |

Create the storage stack first: the app stack imports its ECS task role
(export `vyoma-ott-<env>-ecs-task-role-arn`).

```
users ──▶ ALB (HTTP/HTTPS) ──▶ ECS Fargate tasks (Next.js, 2..10) ──▶ RDS PostgreSQL
                                     │
                                     ├──▶ S3 (via task role)          CloudFront ──▶ S3 media-delivery
                                     └──▶ CloudWatch logs / metrics ──▶ alarms ──▶ SNS email
```

## Prerequisites (your machine)

- Docker
- AWS CLI v2, signed in (`aws login` or `aws configure`); `aws sts get-caller-identity` shows the account

## 1. Create the app stack (no image yet)

CloudFormation → Create stack → With new resources → `ott-app.yaml`, stack name `vyoma-ott-dev-app`:

| Parameter | dev value |
|---|---|
| `Env` | `dev` |
| `ImageTag` | *(empty)* - the service starts with 0 tasks |
| `DbAdminCidr` | your public IP + `/32` (`curl -s https://checkip.amazonaws.com`) - for schema setup and data import |
| `AlarmEmail` | team email for alarms |
| others | defaults |

Takes ~15 minutes (the database is the slow part). Then **confirm the SNS subscription email**.

For prod with an existing database, set `DatabaseUrlSecretArn` to a Secrets Manager secret whose
value is the full `DATABASE_URL`, tagged `project` = `ott` (all secrets this stack creates carry
that tag; the deploy pipeline's roles can only read tagged secrets). For HTTPS, set `CertificateArn` **and** `AppBaseUrl` (the
certificate's domain, with a DNS record pointing at the stack output `LoadBalancerDns`); the stack
refuses a certificate without `AppBaseUrl`.

**If the first create fails:** the stack rolls back and can be deleted and re-created. The ECR
repository is kept on delete (`DeletionPolicy: Retain`, generated name), so delete it by hand in
ECR if you no longer need it; nothing else blocks a retry.

## 2. Third-party keys

The stack creates a secret (output `AppConfigSecretArn`) with empty values for `RAZORPAY_*`,
`GEMINI_API_KEY`, `SMTP_*`, `GMAIL_*` and `VAPID_PRIVATE_KEY`/`VAPID_SUBJECT` (VAPID is no longer used:
push goes through OneSignal, keys in the admin settings; see `docs/PUSH_NOTIFICATIONS.md`). The app uses them when
the same setting is not stored in the admin settings (database). Fill in the ones you need:
Secrets Manager → the secret → Retrieve secret value → Edit. Running tasks read secrets at start,
so redeploy (or force a new deployment of the ECS service) after editing.

`NEXT_PUBLIC_*` values are compiled into the app at build time and are **build arguments**, not
stack settings (step 3).

**Media CDN:** set `MediaCdnUrl` to the storage stack's `MediaBaseUrl` output (dev too: it lets
offline downloads use the CDN). Prod also needs `CloudFrontKeyPairId` and `MediaCookieDomain`, and
the CloudFront private key in the `MediaSigningKeySecretArn` secret; see
[storage.md → Production: signed media](storage.md#production-signed-media).

## 3. Build and push the image

```bash
ENV=dev STACK=vyoma-ott-$ENV-app
out() { aws cloudformation describe-stacks --stack-name $STACK --query "Stacks[0].Outputs[?OutputKey=='$1'].OutputValue" --output text; }
REPO=$(out EcrRepositoryUri)
BASE_URL=$(out AppUrl)                     # site URL baked into links, sitemap, emails
TAG=$(git rev-parse --short HEAD)-$(date +%Y%m%d%H%M)

aws ecr get-login-password | docker login --username AWS --password-stdin ${REPO%%/*}
docker build --platform linux/amd64 \
  --build-arg NEXT_PUBLIC_BASE_URL=$BASE_URL \
  -t $REPO:$TAG .
docker push $REPO:$TAG
echo $TAG
```

## 4. Database schema and data (dev, first time)

```bash
DB_HOST=$(out DatabaseEndpoint)
DB_PASS=$(aws secretsmanager get-secret-value --secret-id "$(out DatabaseSecretArn)" --query SecretString --output text \
  | python3 -c 'import json,sys; print(json.load(sys.stdin)["password"])')
export DATABASE_URL="postgresql://vyoma:$DB_PASS@$DB_HOST:5432/vyoma_ott?schema=public&sslmode=require"

npx prisma db push                      # create tables

# copy data from the local database (docker container vyoma-ott-postgres)
docker exec vyoma-ott-postgres pg_dump -U vyoma -d vyoma_ott --data-only --no-owner \
  | docker run -i --rm postgres:17-alpine psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -q
unset DATABASE_URL DB_PASS
```

Afterwards, remove the admin access: update the app stack with `DbAdminCidr` empty.

## 5. Start the service

Update the app stack (Use existing template) with `ImageTag=<tag from step 3>`. ECS starts
`MinTasks` tasks; the stack completes when they pass health checks (`/api/health`). A failed
deployment rolls back automatically (deployment circuit breaker).

- Site: stack output `AppUrl`
- Deep health (includes DB): `<AppUrl>/api/health?deep=1`

**New version:** build + push a new tag (step 3), update the stack with the new `ImageTag`.
Normally the deploy workflow (`.github/workflows/deploy.yml`) does this, including the schema step below.

### Schema changes on deploy

The deploy workflow applies `prisma/schema.prisma` to the environment's database **before** it
rolls out the new app:

1. It builds a small second image, Dockerfile target `schema`: the Prisma CLI plus `prisma/apply-schema.mjs`.
2. It registers that image as the stack's `SchemaTaskDefinition`. `SchemaImageTag` changes; `ImageTag` stays the same, so the app isn't touched.
3. It runs the task once with `aws ecs run-task`, in the app's subnets and security group.
4. It prints the planned SQL and the result into the workflow log.
5. It rolls out the new app only if the task exits 0.

`prisma db push` runs **without** `--accept-data-loss`. Adding tables, columns or indexes applies
automatically. Anything that would drop or truncate data stops the deploy with the app unchanged:
- dropping a column or table
- narrowing a type
- adding a unique constraint on duplicate data

Such a change needs a planned manual migration.

Try it locally against a throwaway database:
`docker build --target schema -t vyoma-schema . && docker run --rm -e DATABASE_URL=... vyoma-schema`

The GitHub deploy role needs `ecs:RunTask` (schema task definitions only), `ecs:DescribeTasks`,
`logs:GetLogEvents` (schema log streams) and `iam:PassRole` (the app's ECS roles). These are in
`ott-cicd.yaml`. After changing that template, update the `vyoma-ott-cicd` stack and run
`infra/cicd-policy-check.sh`.

### Scheduled jobs

The app runs its daily jobs itself (`src/lib/scheduled-jobs.ts`), so there's no extra AWS scheduler.

| Job | Calls | Runs |
|---|---|---|
| `whatsapp-reminders` | `/api/cron/whatsapp-reminders` | daily after 10:00 IST |
| `lifecycle-emails` | `/api/cron/lifecycle-emails` | daily after 11:00 IST |
| `mailmodo-sync` | `/api/cron/mailmodo-sync` | daily after 03:00 IST (does nothing until Mailmodo is enabled; see `docs/MAILMODO.md`) |

- **Turn on:** stack parameter `ScheduledJobs`, comma-separated, empty by default (Update stack → Use existing template).
- **Once per day:** every task checks every 10 minutes, and one atomic `SystemSetting` row per job (`JOB_LAST_RUN_*`) lets exactly one task run it.
- **Results:** in the app log as JSON lines with `"event":"scheduled_job"`. Failures raise the `app-errors` alarm.

**These jobs message real users.** Turn them on for prod only after their content and the consent
rules (`AUDIT_MODULES.md` §4) are approved.

## 6. Monitoring

- Dashboard: stack output `DashboardUrl` - req/s, failure rate %, p50/p95/p99 latency, HTTP codes,
  healthy/running tasks, CPU/memory, database CPU/connections, recent error log lines.
- Logs: CloudWatch → Log groups → `/ecs/vyoma-ott-<env>-web` (or Logs Insights).
- Container Insights: CloudWatch → Container Insights → ECS cluster `vyoma-ott-<env>`.

### Alarms (email via SNS topic `vyoma-ott-<env>-alarms`)

| Alarm | Fires when |
|---|---|
| `failure-rate` | > `FailureRatePercent` (5) % of requests return 5xx (2 of 3 minutes, minutes with >= 20 requests) |
| `no-healthy-tasks` | no healthy task behind the load balancer for 2 minutes (site down) |
| `unhealthy-tasks` | any task failing health checks for 3 minutes |
| `latency-p95` | p95 response time > `LatencyP95Seconds` (2 s), 3 of 5 minutes |
| `cpu-high` / `memory-high` | service average > 85% for 5 minutes |
| `db-cpu-high` / `db-storage-low` | DB CPU > 80% for 10 min / free storage < 2 GB |
| `db-connections-high` | more than `DbConnectionsThreshold` (150) connections for 3 minutes |
| `app-errors` | more than `AppErrorsPerFiveMinutes` (10) server errors logged in 5 minutes: JSON log lines with `"level":"error"` from `src/instrumentation.ts` (pages, route handlers, server actions) and scheduled jobs |

## Sizing database connections

Each task opens up to `DbConnectionLimit` connections. During a deployment ECS can briefly run
twice the tasks (`MaximumPercent: 200`), so keep **2 × `MaxTasks` × `DbConnectionLimit`** well below
the database's `max_connections` (db.t4g.small ≈ 200). Defaults: 2 × 10 × 5 = 100. Raise
`DbInstanceClass` (or add RDS Proxy) before raising either limit.

## Costs (dev, approximate, per month)

ALB ~$18 + 2 Fargate tasks (1 vCPU / 2 GB) ~$72 + RDS db.t4g.small ~$25 + logs/metrics/Container
Insights ~$5-10 + Secrets Manager ~$2 + S3/CloudFront by usage. A load test scales tasks up
temporarily (pay per second).
