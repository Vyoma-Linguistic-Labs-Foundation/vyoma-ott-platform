import { NextRequest, NextResponse } from 'next/server';
import { resolveDetailedGeoFromHeaders } from '@/lib/geo-region';

export const dynamic = 'force-dynamic';

/**
 * First-party geo currency & location lookup backed by CDN/edge headers.
 * Eliminates third-party client `ipapi.co` 429 rate-limit errors.
 */
export async function GET(request: NextRequest) {
  const geo = resolveDetailedGeoFromHeaders(request.headers);
  return NextResponse.json(geo, {
    status: 200,
    headers: {
      'Cache-Control': 'private, max-age=300',
    },
  });
}
