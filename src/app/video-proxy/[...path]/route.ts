import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { getCurrentUser } from '@/lib/auth';
import { hasEpisodeAccess } from '@/lib/access';
import { isCourseAdminRole } from '@/lib/course-visibility';

/** Legacy media host still referenced by some episodes; the player rewrites it to /video-proxy/. */
const LEGACY_ORIGIN = 'https://d3a8qbwm8iliew.cloudfront.net';

function folderOf(url: string): string {
  return url.slice(0, url.lastIndexOf('/') + 1);
}

/**
 * Range-aware proxy for media on the legacy CloudFront host.
 * Streams a file only when it belongs to an episode the signed-in user may watch: the episode's own
 * media URL, or a file in the same folder or below it (HLS playlists and segments). Same-origin
 * only: the player loads it from this site, so no CORS headers are sent.
 */
export async function GET(
  request: NextRequest,
  props: { params: Promise<{ path: string[] }> }
) {
  const user = await getCurrentUser();

  const { path: pathParts } = await props.params;
  if (!pathParts?.length || pathParts.some(p => p === '..' || p === '.')) {
    return new NextResponse('Not found', { status: 404 });
  }
  const targetUrl = `${LEGACY_ORIGIN}/${pathParts.join('/')}`;

  // Episodes whose media lives under the same top-level folder, then the one this file belongs to
  const prefix = pathParts.length > 1 ? `${LEGACY_ORIGIN}/${pathParts[0]}/` : targetUrl;
  const candidates = await prisma.episode.findMany({
    where: {
      OR: [
        { videoUrl: { startsWith: prefix } },
        { audioUrl: { startsWith: prefix } },
      ],
    },
    select: {
      accessLevel: true,
      videoUrl: true,
      audioUrl: true,
      course: { select: { id: true, accessLevel: true, isPrivate: true } },
    },
    take: 200,
  });
  const episode = candidates.find(ep =>
    [ep.videoUrl, ep.audioUrl].some(u => {
      const url = (u || '').split('?')[0];
      return url && (url === targetUrl || targetUrl.startsWith(folderOf(url)));
    })
  );
  if (!episode || (episode.course?.isPrivate && !isCourseAdminRole(user?.role))) {
    return new NextResponse('Not found', { status: 404 });
  }
  const courseId = episode.course?.id;
  if (!hasEpisodeAccess(user, episode.course?.accessLevel, episode.accessLevel, courseId)) {
    if (!user) {
      return new NextResponse('Unauthorized: Authentication required to stream media.', { status: 401 });
    }
    return new NextResponse('This content needs a plan or purchase that includes it.', { status: 403 });
  }

  try {
    const requestHeaders: Record<string, string> = {
      'User-Agent': request.headers.get('user-agent') || 'Mozilla/5.0',
      'Accept': request.headers.get('accept') || '*/*',
    };

    const range = request.headers.get('range');
    if (range) {
      requestHeaders['Range'] = range;
    }

    const response = await fetch(targetUrl, {
      method: 'GET',
      headers: requestHeaders,
    });

    const headers = new Headers();
    const headersToCopy = [
      'content-type',
      'content-length',
      'content-range',
      'accept-ranges',
      'etag',
      'last-modified',
    ];

    headersToCopy.forEach(h => {
      const val = response.headers.get(h);
      if (val) headers.set(h, val);
    });
    // Per-user decision above: never let a shared cache serve this to someone else
    headers.set('Cache-Control', 'private, no-store');

    return new NextResponse(response.body, {
      status: response.status,
      statusText: response.statusText,
      headers
    });
  } catch (error) {
    console.error('Video proxy error:', error);
    return new NextResponse('Internal Server Error', { status: 500 });
  }
}
