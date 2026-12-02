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
python3 bunny-storage-to-s3.py --list-only                      # inventory -> bunny-inventory-<zone>.tsv
python3 bunny-storage-to-s3.py vyoma-ott-prod-media-source --prefix Videos/ --workers 8   # large files: few workers (CloudShell RAM)
python3 bunny-storage-to-s3.py vyoma-ott-prod-media-source --prefix Flipbooks/ --workers 32
python3 bunny-storage-to-s3.py vyoma-ott-prod-media-source      # everything else
```

**Other Bunny zones** (e.g. the Storyline games on `vyomalabs-lms.b-cdn.net`, which belong to a
separate Bunny account) go into the same bucket under their own folder, so keys cannot collide:

```bash
export BUNNY_STORAGE_ZONE=<zone name> BUNNY_STORAGE_HOST=<region host of that zone>
read -s -p "Bunny storage zone password: " BUNNY_STORAGE_KEY; echo; export BUNNY_STORAGE_KEY
python3 bunny-storage-to-s3.py --list-only
python3 bunny-storage-to-s3.py vyoma-ott-prod-media-source --dest-prefix vyomalabs-lms/
```

**3. List the files the app uses** (`migration/needed-keys.py`, run locally against the database):

```bash
cd infra/migration
python3 needed-keys.py bunny-inventory-ott-files.tsv -o ott-files-needed-keys.txt \
  --psql "docker exec -i vyoma-ott-postgres psql -U vyoma -d vyoma_ott"
# a zone copied with --dest-prefix: same host and prefix
python3 needed-keys.py bunny-inventory-<zone>.tsv --host vyomalabs-lms.b-cdn.net \
  --key-prefix vyomalabs-lms/ -o lms-needed-keys.txt --psql "..."
```

Referenced `.html` files and URLs ending in `/` pull in their whole folder (flipbooks, games).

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
returns 200 with the right `content-type` (dev; prod needs a signed cookie). The site's origin must
be in the storage stack's `AppOrigins` (CORS), or the browser blocks HLS/audio requests.

**6. Point the database at CloudFront** (`migration/rewrite-media-urls.py`): replaces the Bunny
hosts in every text column (episode URLs, `<iframe>` HTML, thumbnails, settings). Dry run first;
`--apply` writes everything in one transaction. Back up / snapshot the database before applying.

```bash
CF=https://<CloudFrontDomain>
python3 rewrite-media-urls.py --map digitalsanskrit.b-cdn.net=$CF \
  --map vyomalabs-lms.b-cdn.net=$CF/vyomalabs-lms --psql 'psql "$DATABASE_URL"'          # dry run
python3 rewrite-media-urls.py ... --apply
```

Paths stay the same (S3 keys = Bunny storage paths); repeated slashes after the host
(`b-cdn.net//Audio/...`, which Bunny tolerates) are collapsed, since on S3 they would be a different key.

## Production: signed media

The prod distribution rejects anything outside `public/*` and `u/*` without a CloudFront signature.
The app signs only media the visitor may play (same access check as the watch page,
`src/lib/access.ts`):

- **Single files** (mp4/mp3): the watch page returns a signed URL (`src/lib/cloudfront-signing.ts`),
  valid 6-7 hours. Locked episodes get no URL at all.
- **Flipbooks and Storyline games** (an HTML page loading hundreds of files by relative path): the
  player opens `/media/<episodeId>/<path>`, which checks access, sets CloudFront signed cookies
  limited to that package's folder and redirects to it. Browsers only send those cookies to a
  subdomain of the site, so prod media needs its own domain next to the site, e.g. site
  `digitalsanskrit.com`, media `media.digitalsanskrit.com`, cookie domain `.digitalsanskrit.com`.

Setup, in order:

1. **Certificate:** ACM (us-east-1) → request a public certificate for `media.<domain>`, DNS
   validation; add the CNAME it shows at the DNS provider and wait for *Issued*.
2. **Storage stack** `vyoma-ott-prod-storage` → Update: `MediaDomain` = `media.<domain>`,
   `MediaCertificateArn` = that certificate, `AppOrigins` = the site URL(s) (`https://<domain>`).
3. **DNS:** CNAME `media.<domain>` → the stack's `CloudFrontDomain` output.
4. **App stack** (prod): `MediaCdnUrl` = the storage stack's `MediaBaseUrl` output,
   `CloudFrontKeyPairId` = the public key ID in the key group (CloudFront → Key management →
   Public keys), `MediaCookieDomain` = `.<domain>`. Then paste the private key PEM into the secret
   from the `MediaSigningKeySecretArn` output (Secrets Manager → Retrieve → Edit → Plaintext) and
   redeploy. Until the secret holds a real key, the app does not sign and prod media returns 403.
5. **Database:** fill prod `media-delivery`, then run `rewrite-media-urls.py` with
   `--map digitalsanskrit.b-cdn.net=https://media.<domain>`.

Check: a signed episode URL from the watch page returns 200/206; the same URL without its query
string returns 403 `MissingKey`; opening a flipbook as a user without access returns 403.
Images that should load without signing (thumbnails, promos) belong under `public/`.

## Testing the scripts without AWS

Both copy scripts run against a local S3 mock, e.g. [moto](https://github.com/getmoto/moto)
(`pip install "moto[s3]"`, wrap a run in `mock_aws()`); `s3-copy-keys.py --multipart-mb 8` exercises
the multipart path with small files.
