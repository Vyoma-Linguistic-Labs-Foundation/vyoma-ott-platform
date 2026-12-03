import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

/**
 * Enterprise request interceptor (Next.js 16 proxy convention).
 * Captures incoming paths and geolocation currency headers downstream for Server Components.
 */
export function proxy(request: NextRequest) {
  const requestHeaders = new Headers(request.headers);

  requestHeaders.set('x-pathname', request.nextUrl.pathname);

  // GEO Engine: Detect country (AWS CloudFront, Cloudflare, or Vercel) and map currency
  const country = (
    request.headers.get('cloudfront-viewer-country') ||
    request.headers.get('cf-ipcountry') ||
    request.headers.get('x-vercel-ip-country') ||
    'IN'
  ).toUpperCase();

  const currency = country === 'IN' ? 'INR' : 'USD';
  requestHeaders.set('x-user-currency', currency);

  return NextResponse.next({
    request: {
      headers: requestHeaders,
    },
  });
}

export const config = {
  matcher: ['/((?!api|_next/static|_next/image|favicon.ico).*)'],
};
