import { NextResponse } from 'next/server';
import { getSessionIdentity } from '@/lib/auth';
import { syncWpOrdersChunk } from '@/lib/wp-orders-sync';

const ALLOWED_ROLES = ['SUPER_ADMIN', 'ADMIN', 'FINANCE'];

export async function POST(req: Request) {
  try {
    const actor = await getSessionIdentity();
    if (!actor || !ALLOWED_ROLES.includes(actor.role)) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await req.json().catch(() => ({}));
    const startPage = Number(body?.startPage || 1);
    const pageCount = Number(body?.pageCount || 12);

    const result = await syncWpOrdersChunk({ startPage, pageCount });
    return NextResponse.json(result);
  } catch (err: any) {
    console.error('[WP Order Sync Error]', err);
    return NextResponse.json(
      { error: err?.message || 'Failed to sync WordPress orders.' },
      { status: 500 }
    );
  }
}
