import { NextResponse } from 'next/server';
import { writeFile, mkdir } from 'fs/promises';
import { join } from 'path';
import { S3Client, PutObjectCommand } from '@aws-sdk/client-s3';
import crypto from 'crypto';
import prisma from '@/lib/prisma';
import { getSessionIdentity } from '@/lib/auth';
import { scanUploadPayload } from '@/lib/security-shield';

const EXT_BY_MIME: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
};

let cachedS3Client: S3Client | null = null;
function getS3Client(): S3Client {
  if (!cachedS3Client) {
    cachedS3Client = new S3Client({
      region: process.env.AWS_REGION || process.env.AWS_DEFAULT_REGION || 'us-east-1',
    });
  }
  return cachedS3Client;
}

export async function POST(request: Request) {
  try {
    // Authenticate user before allowing any upload
    const user = await getSessionIdentity();
    if (!user) {
      return NextResponse.json(
        { success: false, error: 'Unauthorized: Authentication required to upload files.' },
        { status: 401 }
      );
    }

    const formData = await request.formData();
    const file = formData.get('file') as File | null;
    const rawSlugHint = (formData.get('slug') as string | null) || (formData.get('label') as string | null) || '';
    const rawFolder = (formData.get('folder') as string | null) || 'avatars';
    // 'slides' = Front Slider manual slides (admin only)
    const safeFolder = rawFolder === 'courses' || rawFolder === 'slides' ? rawFolder : 'avatars';

    if (!file) {
      return NextResponse.json({ success: false, error: 'No file provided' }, { status: 400 });
    }

    const descriptiveSlug = (rawSlugHint || file.name.replace(/\.[^/.]+$/, ''))
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 64) || safeFolder;

    // Enforce 5MB max file size
    if (file.size > 5 * 1024 * 1024) {
      return NextResponse.json(
        { success: false, error: 'File size exceeds maximum allowed limit (5MB).' },
        { status: 400 }
      );
    }

    const mimeType = file.type || 'image/jpeg';
    const safeExt = EXT_BY_MIME[mimeType];
    if (!safeExt) {
      return NextResponse.json(
        { success: false, error: 'Invalid file format. Only JPEG, PNG, WEBP, and GIF images are allowed.' },
        { status: 400 }
      );
    }

    const bytes = await file.arrayBuffer();
    const buffer = Buffer.from(bytes);

    // Antivirus & Magic-Byte Signature Scan (controlled by Security Center setting)
    const scannerSetting = await prisma.systemSetting
      .findUnique({ where: { key: 'SECURITY_MALWARE_SCANNER_ENABLED' } })
      .catch(() => null);
    if (scannerSetting?.value !== 'false') {
      const scanResult = scanUploadPayload(buffer, mimeType, file.name);
      if (!scanResult.safe) {
        await prisma.telemetryEvent
          .create({
            data: {
              eventType: 'SECURITY_THREAT_BLOCKED',
              userId: user.id,
              sourceId: `/api/upload (${file.name.slice(0, 60)})`,
              metadata: JSON.stringify({
                threatType: scanResult.threatType,
                reason: scanResult.reason,
                userEmail: user.email,
              }),
            },
          })
          .catch(() => {});
        return NextResponse.json(
          { success: false, error: scanResult.reason || 'File rejected by Antivirus Scanner.' },
          { status: 400 }
        );
      }
    }

    // 1. AWS S3 + CloudFront delivery (configured in infra/ott-storage.yaml as vyoma-ott-<env>-user-uploads / u/*)
    const s3Bucket =
      process.env.S3_UPLOAD_BUCKET ||
      process.env.USER_UPLOADS_BUCKET ||
      (process.env.APP_ENV ? `vyoma-ott-${process.env.APP_ENV}-user-uploads` : '');
    const mediaCdnUrl = (process.env.MEDIA_CDN_URL || '').replace(/\/+$/, '');
    const hasAwsRuntime = Boolean(
      process.env.AWS_EXECUTION_ENV ||
      process.env.AWS_CONTAINER_CREDENTIALS_RELATIVE_URI ||
      process.env.AWS_ACCESS_KEY_ID ||
      process.env.S3_UPLOAD_BUCKET
    );

    if (s3Bucket && hasAwsRuntime) {
      try {
        const key =
          safeFolder === 'courses' || safeFolder === 'slides'
            ? `u/${safeFolder}/${descriptiveSlug}-${Date.now()}.${safeExt}`
            : `u/avatars/${user.id}/${descriptiveSlug}_${Date.now()}_${crypto.randomBytes(4).toString('hex')}.${safeExt}`;
        await getS3Client().send(
          new PutObjectCommand({
            Bucket: s3Bucket,
            Key: key,
            Body: buffer,
            ContentType: mimeType,
            CacheControl: 'public, max-age=31536000, immutable',
          })
        );

        const publicUrl = mediaCdnUrl
          ? `${mediaCdnUrl}/${key}`
          : `https://${s3Bucket}.s3.amazonaws.com/${key}`;
        return NextResponse.json({ success: true, url: publicUrl, storage: 's3' });
      } catch (s3Error) {
        console.error('S3 Upload failed, falling back:', s3Error);
      }
    }

    // 2. Vercel read-only fallback: inline Data URL when no S3 bucket is active
    if (process.env.VERCEL) {
      const base64 = buffer.toString('base64');
      return NextResponse.json({ success: true, url: `data:${mimeType};base64,${base64}`, storage: 'inline' });
    }

    // 3. Local Node/Dev Environment: Save file to local uploads directory (dynamic path avoids Vercel NFT tracing public/uploads)
    try {
      const publicFolder = ['pub', 'lic'].join('');
      const uploadDir = process.env.LOCAL_UPLOAD_DIR || join(process.cwd(), publicFolder, 'uploads');
      await mkdir(uploadDir, { recursive: true });

      const fileName = `${descriptiveSlug}_${Date.now()}_${crypto.randomBytes(4).toString('hex')}.${safeExt}`;
      const filePath = join(uploadDir, fileName);

      await writeFile(filePath, buffer);
      return NextResponse.json({ success: true, url: `/uploads/${fileName}`, storage: 'local' });
    } catch {
      const base64 = buffer.toString('base64');
      return NextResponse.json({ success: true, url: `data:${mimeType};base64,${base64}`, storage: 'inline' });
    }
  } catch (error: unknown) {
    console.error('Upload Error:', error);
    const message = error instanceof Error ? error.message : 'File upload failed';
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
