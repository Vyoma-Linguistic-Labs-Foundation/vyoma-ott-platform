# Storage, CDN and media migration

Region **us-east-1**. One CloudFormation stack per environment from `ott-storage.yaml`:
`vyoma-ott-dev-storage` and `vyoma-ott-prod-storage`.

| Resource | Purpose |
|---|---|
| `vyoma-ott-<env>-media-source` | original media copied from Bunny (archive, intelligent tiering) |
| `vyoma-ott-<env>-media-delivery` | files the site serves, through CloudFront |
| `vyoma-ott-<env>-user-uploads` | browser uploads (CORS for `AppOrigins`) |
| `vyoma-ott-<env>-backups` | database dumps |
| CloudFront distribution | reads S3 through Origin Access Control; `public/*` and `u/*` are open, everything else needs a signed cookie/URL when `TrustedKeyGroupId` is set (required for prod) |
| `vyoma-ott-<env>-ecs-task` role | S3 access for the app containers; exported as `vyoma-ott-<env>-ecs-task-role-arn` for the app stack |

## Create or update a stack

CloudFormation → Create stack (or stack → **Update stack → Create a change set**) → upload
`ott-storage.yaml`. Parameters:

| Parameter | dev | prod |
|---|---|---|
| `Env` | `dev` | `prod` |
| `AppOrigins` | site URL(s) allowed by CORS | real site URL(s) |
| `TrustedKeyGroupId` | empty (no signing) | CloudFront key group ID (CloudFront → Key management → Key groups) |

Tick the IAM box. For updates, prefer a change set and check that no bucket or the distribution
shows **Replacement = True** before executing.

## Media migration (Bunny → S3)

Run in **CloudShell** (us-east-1, already signed in, boto3 installed). Upload the scripts with
Actions → Upload file (CloudShell won't overwrite: `rm` the old copy first).

**1. Bunny credentials** (per CloudShell session, never commit them):

```bash
export BUNNY_STORAGE_ZONE=ott-files BUNNY_STORAGE_HOST=uk.storage.bunnycdn.com
read -s -p "Bunny storage zone password: " BUNNY_STORAGE_KEY; echo; export BUNNY_STORAGE_KEY
```

**2. Copy the zone into media-source** (`bunny-storage-to-s3.py`). Resumable: files already in S3
with the same size are skipped, so re-run the same command after an interruption or failures.

```bash
python3 bunny-storage-to-s3.py --list-only                      # inventory -> bunny-inventory.tsv
python3 bunny-storage-to-s3.py vyoma-ott-prod-media-source --prefix Videos/ --workers 8   # large files: few workers (CloudShell RAM)
python3 bunny-storage-to-s3.py vyoma-ott-prod-media-source --prefix Flipbooks/ --workers 32
python3 bunny-storage-to-s3.py vyoma-ott-prod-media-source      # everything else
```

**3. List the files the app uses** (`migration/needed-keys.py`, run locally against the database):

```bash
cd infra/migration
python3 needed-keys.py bunny-inventory.tsv -o ott-files-needed-keys.txt \
  --psql "docker exec -i vyoma-ott-postgres psql -U vyoma -d vyoma_ott"
```

It also reports referenced files missing from Bunny and other Bunny hosts that need their own
migration. The output is generated data and is git-ignored.

**4. Fill media-delivery** with a server-side copy (`s3-copy-keys.py`, nothing is downloaded):

```bash
python3 s3-copy-keys.py vyoma-ott-prod-media-source vyoma-ott-prod-media-delivery --keys ott-files-needed-keys.txt
python3 s3-copy-keys.py vyoma-ott-prod-media-source vyoma-ott-dev-media-delivery  --keys ott-files-needed-keys.txt
```

Content-Type is preserved (also for multipart copies of large videos), so media streams in the
browser instead of downloading.

**5. Check through CloudFront** before switching URLs: `curl -I https://<CloudFrontDomain>/<key>`
returns 200 with the right `content-type` (dev; prod needs a signed cookie).

## Testing the scripts without AWS

Both copy scripts run against a local S3 mock, e.g. [moto](https://github.com/getmoto/moto)
(`pip install "moto[s3]"`, wrap a run in `mock_aws()`); `s3-copy-keys.py --multipart-mb 8` exercises
the multipart path with small files.
