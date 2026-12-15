import { S3Client, PutObjectCommand, DeleteObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';

/**
 * S3 access for Micro Learning uploads. Files go to the user-uploads bucket
 * (vyoma-ott-<env>-user-uploads, same as /api/upload) under u/shorts/..., served by CloudFront at
 * MEDIA_CDN_URL/u/*. The ECS task role already has Put/Delete there (infra/ott-storage.yaml AppPolicy)
 * and the bucket's CORS allows browser PUTs from the AppOrigins list.
 */

let client: S3Client | null = null;
function s3(): S3Client {
  if (!client) client = new S3Client({ region: process.env.AWS_REGION || process.env.AWS_DEFAULT_REGION || 'us-east-1' });
  return client;
}

export function microMediaConfig(): { bucket: string; cdnUrl: string } | null {
  const bucket =
    process.env.S3_UPLOAD_BUCKET ||
    process.env.USER_UPLOADS_BUCKET ||
    (process.env.APP_ENV ? `vyoma-ott-${process.env.APP_ENV}-user-uploads` : '');
  const cdnUrl = (process.env.MEDIA_CDN_URL || '').replace(/\/+$/, '');
  const hasAws = Boolean(
    process.env.AWS_EXECUTION_ENV || process.env.AWS_CONTAINER_CREDENTIALS_RELATIVE_URI || process.env.AWS_ACCESS_KEY_ID,
  );
  return bucket && cdnUrl && hasAws ? { bucket, cdnUrl } : null;
}

/** A 15-minute link the browser uses to PUT the file directly to S3 (big videos skip the app server). */
export async function presignMicroUpload(key: string, contentType: string): Promise<{ uploadUrl: string; publicUrl: string } | null> {
  const cfg = microMediaConfig();
  if (!cfg) return null;
  const uploadUrl = await getSignedUrl(
    s3(),
    new PutObjectCommand({
      Bucket: cfg.bucket,
      Key: key,
      ContentType: contentType,
    }),
    { expiresIn: 15 * 60 },
  );
  return { uploadUrl, publicUrl: `${cfg.cdnUrl}/${key}` };
}

/** Best-effort removal of an uploaded file when its clip is deleted. */
export async function deleteMicroObject(key: string): Promise<void> {
  const cfg = microMediaConfig();
  if (!cfg) return;
  try {
    await s3().send(new DeleteObjectCommand({ Bucket: cfg.bucket, Key: key }));
  } catch (e) {
    console.error('Micro Learning: could not delete', key, e);
  }
}
