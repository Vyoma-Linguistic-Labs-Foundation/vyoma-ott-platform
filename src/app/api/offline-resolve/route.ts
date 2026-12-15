import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { getCurrentUser } from '@/lib/auth';
import { extractClientMediaUrl as extractMediaUrl } from '@/lib/mediaTypes';
import { canonicalizeOfflineMediaKey } from '@/lib/offline-title-heal';

export const dynamic = 'force-dynamic';

export interface ResolvedOfflineMediaMeta {
  courseId: string;
  courseTitle: string;
  episodeId: string;
  episodeTitle: string;
  thumbnailUrl: string;
}

/**
 * Resolves real Course + Episode titles & thumbnails for legacy or orphaned
 * offline cache URLs already stored in a user's browser.
 */
export async function GET(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const rawUrls = request.nextUrl.searchParams.getAll('url').filter(Boolean).slice(0, 40);
  if (rawUrls.length === 0) {
    return NextResponse.json({ resolved: {} });
  }

  const origin = request.nextUrl.origin;
  const requestedCanonical = new Map<string, string[]>();
  const requestedByPath = new Map<string, string[]>();

  const extractPathnameKey = (rawUrl: string): string => {
    try {
      const u = new URL(canonicalizeOfflineMediaKey(rawUrl, origin));
      return u.pathname;
    } catch {
      return '';
    }
  };

  for (const raw of rawUrls) {
    const canonical = canonicalizeOfflineMediaKey(raw, origin);
    if (!canonical) continue;
    const list = requestedCanonical.get(canonical) || [];
    list.push(raw);
    requestedCanonical.set(canonical, list);

    const pKey = extractPathnameKey(canonical);
    if (pKey && pKey !== '/') {
      const pList = requestedByPath.get(pKey) || [];
      pList.push(raw);
      requestedByPath.set(pKey, pList);
    }
  }

  const episodes = await prisma.episode.findMany({
    select: {
      id: true,
      title: true,
      videoUrl: true,
      audioUrl: true,
      thumbnailUrl: true,
      courseId: true,
      course: {
        select: {
          id: true,
          title: true,
          thumbnailUrl: true,
          isPrivate: true,
        },
      },
    },
  });

  const resolved: Record<string, ResolvedOfflineMediaMeta> = {};

  for (const ep of episodes) {
    if (ep.course?.isPrivate && user.role !== 'ADMIN' && user.role !== 'SUPER_ADMIN') {
      continue;
    }

    const candidates: string[] = [];
    for (const rawMedia of [ep.videoUrl, ep.audioUrl]) {
      const extracted = extractMediaUrl(rawMedia);
      if (!extracted) continue;
      candidates.push(canonicalizeOfflineMediaKey(extracted, origin));
    }
    candidates.push(canonicalizeOfflineMediaKey(`/offline-ebook/${encodeURIComponent(ep.id)}/`, origin));
    candidates.push(canonicalizeOfflineMediaKey(`/offline-ebook/${encodeURIComponent(ep.id)}/index.html`, origin));

    for (const epKey of candidates) {
      if (!epKey) continue;
      const pKey = extractPathnameKey(epKey);
      const matchingRawUrls =
        requestedCanonical.get(epKey) ||
        (pKey ? requestedByPath.get(pKey) : undefined);
      if (!matchingRawUrls) continue;

      const meta: ResolvedOfflineMediaMeta = {
        courseId: ep.courseId,
        courseTitle: ep.course?.title || ep.title,
        episodeId: ep.id,
        episodeTitle: ep.title,
        thumbnailUrl: ep.thumbnailUrl || ep.course?.thumbnailUrl || '/assets/Ayodhyakanda.jpg',
      };

      for (const raw of matchingRawUrls) {
        if (!resolved[raw]) resolved[raw] = meta;
      }
      if (!resolved[epKey]) resolved[epKey] = meta;
    }
  }

  return NextResponse.json({ resolved });
}
