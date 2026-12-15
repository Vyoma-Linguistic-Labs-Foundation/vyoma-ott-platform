import { NextResponse } from 'next/server';
import crypto from 'crypto';
import { requireStaff } from '@/lib/auth';
import { checkMicroUpload, microObjectKey, type MicroUploadKind } from '@/lib/micro-learning';
import { presignMicroUpload } from '@/lib/micro-learning-storage';

/**
 * POST { kind: 'video' | 'thumbnail', fileName, contentType, size }
 * -> { uploadUrl, publicUrl }: the browser PUTs the file to uploadUrl, then saves publicUrl on the clip.
 * Admins and Managers (content staff) only.
 */
export async function POST(req: Request) {
  try {
    await requireStaff('content');
  } catch {
    return NextResponse.json({ error: 'You do not have access to upload Micro Learning clips.' }, { status: 403 });
  }

  let body: { kind?: string; fileName?: string; contentType?: string; size?: number };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid request.' }, { status: 400 });
  }
  const kind: MicroUploadKind = body.kind === 'thumbnail' ? 'thumbnail' : 'video';
  const contentType = String(body.contentType || '');
  const size = Number(body.size);
  const problem = checkMicroUpload({ kind, contentType, size });
  if (problem) return NextResponse.json({ error: problem }, { status: 400 });

  const key = microObjectKey(kind, String(body.fileName || 'clip'), contentType, crypto.randomBytes(5).toString('hex'));
  try {
    const signed = await presignMicroUpload(key, contentType);
    if (!signed) {
      return NextResponse.json(
        { error: 'File upload is not available on this server. Paste a link to the video instead.' },
        { status: 501 },
      );
    }
    return NextResponse.json(signed, { headers: { 'Cache-Control': 'no-store' } });
  } catch (e) {
    console.error('Micro Learning upload URL failed:', e);
    return NextResponse.json({ error: 'Could not prepare the upload. Please try again.' }, { status: 500 });
  }
}
