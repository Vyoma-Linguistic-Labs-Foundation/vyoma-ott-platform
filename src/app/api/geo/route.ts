import { NextRequest, NextResponse } from 'next/server';
import { resolveGeoFromHeaders } from '@/lib/geo-region';

export const dynamic = 'force-dynamic';

/**
 * First-party geo currency lookup backed by CDN/edge country headers.
 * Eliminates third-party client `ipapi.co` 429 rate-limit errors.
 */
export async function GET(request: NextRequest) {
  const geo = resolveGeoFromHeaders(request.headers);
  return NextResponse.json(geo, {
    status: 200,
    headers: {
      'Cache-Control': 'private, max-age=300',
    },
  });
}
