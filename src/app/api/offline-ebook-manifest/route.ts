import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { getCurrentUser } from '@/lib/auth';
import { hasAccess } from '@/lib/access';
import { extractMediaUrl } from '@/lib/cloudfront-signing';
import { isEbookContent, isInteractiveGame, isPdfMediaUrl } from '@/lib/mediaTypes';
import { isCourseAdminRole } from '@/lib/course-visibility';
import { buildFlipbookManifest, getAllowedCdnHosts } from '@/lib/offline-ebook';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json(
      { error: 'Unauthorized: Please sign in to download E-Books offline.' },
      { status: 401 }
    );
  }

  const episodeId = request.nextUrl.searchParams.get('episodeId');
  if (!episodeId) {
    return NextResponse.json({ error: 'Missing episodeId parameter.' }, { status: 400 });
  }

  const episode = await prisma.episode.findUnique({
    where: { id: episodeId },
    select: {
      id: true,
      title: true,
      videoUrl: true,
      audioUrl: true,
      accessLevel: true,
      course: {
        select: {
          id: true,
          title: true,
          accessLevel: true,
          contentType: true,
          category: true,
          isPrivate: true,
        },
      },
    },
  });

  if (!episode || (episode.course?.isPrivate && !isCourseAdminRole(user.role))) {
    return NextResponse.json({ error: 'E-Book episode not found.' }, { status: 404 });
  }

  const courseId = episode.course?.id;
  if (!hasAccess(user, episode.course?.accessLevel, courseId) || !hasAccess(user, episode.accessLevel, courseId)) {
    return NextResponse.json(
      { error: 'Your plan does not include this E-Book.' },
      { status: 403 }
    );
  }

  const rawMedia = episode.videoUrl || episode.audioUrl || '';
  const entryUrl = extractMediaUrl(rawMedia);
  if (!entryUrl) {
    return NextResponse.json({ error: 'No playable E-Book URL found for this module.' }, { status: 404 });
  }

  const contentType = episode.course?.contentType;
  const category = episode.course?.category;
  if (isInteractiveGame(entryUrl, contentType, category) || !isEbookContent(entryUrl, contentType, category)) {
    return NextResponse.json(
      { error: 'Interactive games cannot be packaged for offline playback.' },
      { status: 400 }
    );
  }

  if (isPdfMediaUrl(entryUrl)) {
    return NextResponse.json({
      episodeId: episode.id,
      kind: 'pdf',
      entryUrl,
      assets: [{ path: 'document.pdf', upstreamUrl: entryUrl }],
      pagePaths: [],
    });
  }

  let parsedEntry: URL;
  try {
    parsedEntry = new URL(entryUrl, request.nextUrl.origin);
  } catch {
    return NextResponse.json({ error: 'Invalid E-Book URL format.' }, { status: 400 });
  }

  const allowedHosts = getAllowedCdnHosts(request.nextUrl.hostname);
  if (!allowedHosts.has(parsedEntry.hostname.toLowerCase())) {
    return NextResponse.json(
      {
        error: `External E-Book host (${parsedEntry.hostname}) cannot be offline-cached automatically.`,
      },
      { status: 403 }
    );
  }

  try {
    const manifest = await buildFlipbookManifest(
      parsedEntry.toString(),
      episode.id,
      contentType,
      category
    );

    try {
      await prisma.telemetryEvent.create({
        data: {
          eventType: 'OFFLINE_DOWNLOAD',
          sourceId: episode.id || courseId || 'offline_ebook',
          userId: user.id,
          metadata: JSON.stringify({
            userId: user.id,
            userEmail: user.email,
            userName: user.name || 'Learner',
            userPlan: user.plan || 'FREE',
            courseId: courseId || null,
            episodeId: episode.id,
            courseTitle: episode.course?.title || null,
            episodeTitle: episode.title || null,
            url: parsedEntry.toString(),
            kind: 'flipbook',
            assetCount: manifest.assets.length,
            pageCount: manifest.totalPageCount,
            ip: request.headers.get('x-forwarded-for') || request.headers.get('x-real-ip') || 'unknown',
            userAgent: request.headers.get('user-agent') || 'unknown',
            downloadedAt: new Date().toISOString(),
          }),
        },
      });
    } catch (e) {
      console.error('Failed to log offline ebook manifest audit:', e);
    }

    return NextResponse.json(manifest, {
      headers: { 'Cache-Control': 'private, no-store' },
    });
  } catch (err: any) {
    console.error('Failed to build offline flipbook manifest:', err);
    return NextResponse.json(
      { error: err?.message || 'Failed to prepare offline E-Book package.' },
      { status: 500 }
    );
  }
}
