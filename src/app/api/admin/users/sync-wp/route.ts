import { NextResponse } from 'next/server';
import { getSessionIdentity } from '@/lib/auth';
import { syncWpUserPlansChunk, syncWpUsersChunk } from '@/lib/wp-users-sync';

const ALLOWED_ROLES = ['SUPER_ADMIN', 'ADMIN', 'FINANCE'];

export async function POST(req: Request) {
  try {
    const actor = await getSessionIdentity();
    if (!actor || !ALLOWED_ROLES.includes(actor.role)) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await req.json().catch(() => ({}));
    const mode = body?.mode === 'plans' ? 'plans' : 'users';
    const startPage = Number(body?.startPage || 1);

    if (mode === 'plans') {
      const pageCount = Number(body?.pageCount || 15);
      const result = await syncWpUserPlansChunk({ startPage, pageCount });
      return NextResponse.json(result);
    }

    const pageCount = Number(body?.pageCount || 10);
    const result = await syncWpUsersChunk({ startPage, pageCount });
    return NextResponse.json(result);
  } catch (err: any) {
    console.error('[WP User Sync Error]', err);
    return NextResponse.json(
      { error: err?.message || 'Failed to sync WordPress users & plans.' },
      { status: 500 }
    );
  }
}
