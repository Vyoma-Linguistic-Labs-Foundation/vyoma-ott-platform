import { NextRequest, NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import prisma from '@/lib/prisma';
import { extractMediaUrl, isOwnMediaUrl, isSigningEnabled, signMediaUrl } from '@/lib/cloudfront-signing';
import { isEbookContent, isNonDownloadableMedia, withoutSignature } from '@/lib/mediaTypes';
import { getAllowedCdnHosts, isUrlInsideFlipbookFolder } from '@/lib/offline-ebook';
import { hasAccess } from '@/lib/access';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  // 1. Strict Authentication Gate: Downloads strictly require logged-in user
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json(
      { error: 'Unauthorized: You must be logged in to download content for offline viewing.' },
      { status: 401 }
    );
  }

  const url = request.nextUrl.searchParams.get('url');
  if (!url) {
    return new NextResponse('Missing URL parameter', { status: 400 });
  }

  // 2. Validate URL and block SSRF attacks against internal or unauthorized hosts (Bug #22 fix)
  let parsedUrl: URL;
  try {
    parsedUrl = new URL(url, request.nextUrl.origin);
  } catch {
    return NextResponse.json({ error: 'Invalid URL parameter format' }, { status: 400 });
  }

  const allowedHostnames = getAllowedCdnHosts(request.nextUrl.hostname);
  if (!allowedHostnames.has(parsedUrl.hostname.toLowerCase())) {
    console.warn(`[SSRF Prevention] Refused offline proxy request to untrusted host: ${parsedUrl.hostname}`);
    return NextResponse.json(
      { error: 'Forbidden: Media downloads are strictly restricted to authorized Vyoma CDN sources.' },
      { status: 403 }
    );
  }

  // 3. Entitlement: only an episode's own media (or flipbook folder asset for an E-Book), and only for authorized users
  const episodeId = request.nextUrl.searchParams.get('episodeId');
  if (!episodeId) {
    return NextResponse.json({ error: 'Missing episode for this download.' }, { status: 400 });
  }
  const episode = await prisma.episode.findUnique({
    where: { id: episodeId },
    select: {
      videoUrl: true,
      audioUrl: true,
      accessLevel: true,
      course: { select: { id: true, accessLevel: true, contentType: true, category: true } },
    },
  });

  // Reject interactive games and non-ebook embedded web modules gracefully
  const contentType = episode?.course?.contentType;
  const category = episode?.course?.category;
  if (isNonDownloadableMedia(url, contentType, category)) {
    return NextResponse.json(
      { error: 'Interactive games and embedded web modules are played live in the browser and cannot be downloaded offline.' },
      { status: 400 }
    );
  }

  const requested = withoutSignature(parsedUrl.toString());
  const isEbook = isEbookContent(episode?.videoUrl || url, contentType, category);
  const belongsDirectly = !!episode && [episode.videoUrl, episode.audioUrl].some((raw) => {
    const u = extractMediaUrl(raw);
    return !!u && withoutSignature(new URL(u, request.nextUrl.origin).toString()) === requested;
  });
  const belongsToFlipbookPackage =
    !!episode && isEbook && isUrlInsideFlipbookFolder(parsedUrl.toString(), episode.videoUrl);

  if (!episode || (!belongsDirectly && !belongsToFlipbookPackage)) {
    return NextResponse.json({ error: 'This file does not belong to the selected episode.' }, { status: 403 });
  }
  const episodeCourseId = episode.course?.id;
  if (!hasAccess(user, episode.course?.accessLevel, episodeCourseId) || !hasAccess(user, episode.accessLevel, episodeCourseId)) {
    return NextResponse.json({ error: 'Your plan does not include this episode, so it cannot be downloaded.' }, { status: 403 });
  }

  // 4. Audit Telemetry: Record who downloaded which video/course/episode
  const courseId = request.nextUrl.searchParams.get('courseId') || episodeCourseId || null;
  const courseTitle = request.nextUrl.searchParams.get('courseTitle');
  const episodeTitle = request.nextUrl.searchParams.get('episodeTitle');
  const skipAudit = request.nextUrl.searchParams.get('audit') === '0';

  const rangeHeader = request.headers.get('range');
  const isInitialRequest = !skipAudit && (!rangeHeader || rangeHeader.startsWith('bytes=0-'));

  if (isInitialRequest) {
    try {
      await prisma.telemetryEvent.create({
        data: {
          eventType: 'OFFLINE_DOWNLOAD',
          sourceId: episodeId || courseId || 'offline_media',
          userId: user.id,
          metadata: JSON.stringify({
            userId: user.id,
            userEmail: user.email,
            userName: user.name || 'Learner',
            userPlan: user.plan || 'FREE',
            courseId: courseId || null,
            episodeId: episodeId || null,
            courseTitle: courseTitle || null,
            episodeTitle: episodeTitle || null,
            url: url,
            ip: request.headers.get('x-forwarded-for') || request.headers.get('x-real-ip') || 'unknown',
            userAgent: request.headers.get('user-agent') || 'unknown',
            downloadedAt: new Date().toISOString()
          })
        }
      });
    } catch (e) {
      console.error('Failed to log offline download audit:', e);
    }
  }

  // 3. Forward request to upstream media source
  try {
    const upstreamHeaders: Record<string, string> = {
      'User-Agent': 'Vyoma-Offline-Proxy/1.0',
      'Accept': '*/*'
    };
    if (rangeHeader) {
      upstreamHeaders['range'] = rangeHeader;
    }

    const rawTargetUrl = url.startsWith('http://') || url.startsWith('https://')
      ? url
      : `${request.nextUrl.origin}${url.startsWith('/') ? '' : '/'}${url}`;
    const targetUrl =
      isSigningEnabled() && isOwnMediaUrl(rawTargetUrl) && !new URL(rawTargetUrl).searchParams.has('Signature')
        ? signMediaUrl(rawTargetUrl)
        : rawTargetUrl;

    const response = await fetch(targetUrl, {
      method: 'GET',
      headers: upstreamHeaders
    });

    const headers = new Headers();
    const headersToCopy = [
      'content-type',
      'content-length',
      'content-range',
      'accept-ranges',
      'etag',
      'last-modified'
    ];

    headersToCopy.forEach(h => {
      const val = response.headers.get(h);
      if (val) headers.set(h, val);
    });

    // Same-origin fetch from DownloadButton: no CORS headers needed
    headers.set('Cache-Control', 'private, no-cache, no-store, must-revalidate');

    return new NextResponse(response.body, {
      status: response.status,
      statusText: response.statusText,
      headers
    });
  } catch (error) {
    console.error('Offline proxy failed:', error);
    return new NextResponse('Failed to proxy resource', { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json().catch(() => ({}));
    const { url, courseId, episodeId, courseTitle, episodeTitle } = body;

    await prisma.telemetryEvent.create({
      data: {
        eventType: 'OFFLINE_DOWNLOAD',
        sourceId: episodeId || courseId || 'offline_media',
        userId: user.id,
        metadata: JSON.stringify({
          userId: user.id,
          userEmail: user.email,
          userName: user.name || 'Learner',
          userPlan: user.plan || 'FREE',
          courseId: courseId || null,
          episodeId: episodeId || null,
          courseTitle: courseTitle || null,
          episodeTitle: episodeTitle || null,
          url: url || null,
          ip: request.headers.get('x-forwarded-for') || request.headers.get('x-real-ip') || 'unknown',
          userAgent: request.headers.get('user-agent') || 'unknown',
          downloadedAt: new Date().toISOString()
        })
      }
    });

    return NextResponse.json({ ok: true });
  } catch (e: any) {
    console.error('Failed to log offline audit event:', e);
    return NextResponse.json({ ok: false, error: e?.message }, { status: 500 });
  }
}

export async function OPTIONS() {
  return new NextResponse(null, {
    status: 200,
    headers: {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization, Range',
    }
  });
}
