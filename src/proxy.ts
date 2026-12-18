import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import {
  ATTRIBUTION_COOKIE,
  ATTRIBUTION_MAX_AGE_SECONDS,
  buildAttribution,
  encodeAttribution,
} from '@/lib/attribution';
import { detectAttackVector } from '@/lib/security-shield';
import { mediaTypePathForSlug } from '@/lib/media-type-paths';
import { resolveGeoFromHeaders } from '@/lib/geo-region';

/**
 * Enterprise request interceptor (Next.js 16 proxy convention).
 * Captures incoming paths, blocks attack vectors, hardens headers, and resolves geo currency.
 */
export function proxy(request: NextRequest) {
  // "/genre/Video", "/genre/E-books" … are media types, not genres: real 308 to the media page
  // (done here, before rendering, so it is a proper permanent redirect for browsers and Google)
  if (request.nextUrl.pathname.startsWith('/genre/')) {
    const mediaPath = mediaTypePathForSlug(request.nextUrl.pathname.slice('/genre/'.length).split('/')[0]);
    if (mediaPath) return NextResponse.redirect(new URL(mediaPath, request.url), 308);
  }

  const wafCheck = detectAttackVector(request.nextUrl.pathname, request.nextUrl.search);
  if (wafCheck.blocked) {
    return NextResponse.json(
      {
        error: 'Blocked by Vyoma Security Shield',
        vector: wafCheck.vector,
      },
      {
        status: 403,
        headers: {
          'Cache-Control': 'no-store',
          'X-Content-Type-Options': 'nosniff',
        },
      }
    );
  }

  const requestHeaders = new Headers(request.headers);

  requestHeaders.set('x-pathname', request.nextUrl.pathname);

  // GEO Engine: Detect country (AWS CloudFront, Cloudflare, or Vercel) and map currency
  const { currency } = resolveGeoFromHeaders(request.headers);
  requestHeaders.set('x-user-currency', currency);

  const response = NextResponse.next({
    request: {
      headers: requestHeaders,
    },
  });

  // Security & Performance Response Hardening Headers
  response.headers.set('X-Content-Type-Options', 'nosniff');
  response.headers.set('X-Frame-Options', 'SAMEORIGIN');
  response.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  // 'same-origin-allow-popups' (not 'same-origin'): Razorpay opens bank / 3-D Secure / UPI pages in a
  // popup and needs window.opener to report back and close it. Plain 'same-origin' cuts that
  // link, leaving a blank popup open after the payment succeeds.
  response.headers.set('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
  response.headers.set('X-DNS-Prefetch-Control', 'on');

  // Sign-up source tracking: remember where a visitor first came from (first visit wins).
  // Only real page loads count, not Next.js prefetches/RSC requests or admin pages.
  const isPrefetchOrRsc =
    request.headers.has('rsc') ||
    request.headers.has('next-router-prefetch') ||
    request.headers.get('purpose') === 'prefetch' ||
    request.headers.get('sec-purpose')?.includes('prefetch');
  if (
    request.method === 'GET' &&
    !isPrefetchOrRsc &&
    !request.nextUrl.pathname.startsWith('/admin') &&
    !request.cookies.has(ATTRIBUTION_COOKIE)
  ) {
    const attribution = buildAttribution(request.nextUrl, request.headers.get('referer'));
    response.cookies.set(ATTRIBUTION_COOKIE, encodeAttribution(attribution), {
      maxAge: ATTRIBUTION_MAX_AGE_SECONDS,
      httpOnly: true,
      sameSite: 'lax',
      secure: request.nextUrl.protocol === 'https:',
      path: '/',
    });
  }

  return response;
}

export const config = {
  matcher: ['/((?!api|_next/static|_next/image|favicon.ico).*)'],
};
