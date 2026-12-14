import { NextResponse } from 'next/server';
import { clearSession } from '@/lib/auth';

/**
 * Logout as a plain endpoint (not a Server Action). A Server Action id changes with every build, so
 * a tab opened before a deploy got "Server Action not found" (404) and could not log out. This URL
 * never changes. Same-origin only, so other sites cannot log people out.
 */
export async function POST(req: Request) {
  const origin = req.headers.get('origin');
  const host = req.headers.get('x-forwarded-host') || req.headers.get('host');
  if (origin && host && new URL(origin).host !== host) {
    return NextResponse.json({ success: false, error: 'Forbidden' }, { status: 403 });
  }
  await clearSession();
  return NextResponse.json({ success: true }, { headers: { 'Cache-Control': 'no-store' } });
}
