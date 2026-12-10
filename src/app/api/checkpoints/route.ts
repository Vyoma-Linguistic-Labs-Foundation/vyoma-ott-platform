import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { getCurrentUser } from '@/lib/auth';
import { hasAccess } from '@/lib/access';
import { completeEpisode } from '@/lib/course-completion';
import { computeStatus, getMeta, parseReport, recordReport } from '@/lib/checkpoints';

/**
 * Checkpoint progress for eBooks and games (see lib/checkpoints.ts).
 *
 * POST { episodeId, kind: 'pages', pages, totalPages }   what the flipbook shows
 * POST { episodeId, kind: 'slides', slideId, slides? }   what the game shows
 * POST { episodeId, kind: 'status' }                     just the current status
 *
 * The player forwards these from the bridge script inside the package. Returns the checkpoint
 * status; when the last checkpoint clears, the episode is completed (coins, course certificate).
 */
export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => null);
    const episodeId = typeof body?.episodeId === 'string' ? body.episodeId : '';
    if (!episodeId) return NextResponse.json({ success: false }, { status: 400 });

    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ success: false }, { status: 401 });

    const episode = await prisma.episode.findUnique({
      where: { id: episodeId },
      select: { id: true, courseId: true, accessLevel: true, course: { select: { accessLevel: true } } },
    });
    if (!episode) return NextResponse.json({ success: false }, { status: 404 });
    if (!hasAccess(user, episode.course?.accessLevel, episode.courseId) || !hasAccess(user, episode.accessLevel, episode.courseId)) {
      return NextResponse.json({ success: false }, { status: 403 });
    }

    // The game/book clock starts when the learner first opened the episode (the player's "opened" call).
    const progress = await prisma.progress.upsert({
      where: { userId_episodeId: { userId: user.id, episodeId } },
      update: {},
      create: { userId: user.id, episodeId, position: 0, completed: false },
    });

    if (body.kind === 'status') {
      const meta = await getMeta(episodeId);
      if (!meta) return NextResponse.json({ success: true, tracked: false, isCompleted: progress.completed });
      const status = await computeStatus(user.id, episodeId, meta);
      return NextResponse.json({ success: true, tracked: true, ...status, isCompleted: progress.completed });
    }

    const report = parseReport(body);
    if (!report) return NextResponse.json({ success: false }, { status: 400 });

    const status = await recordReport(user.id, episodeId, report, progress.createdAt);
    let coinsEarned = 0;
    let isCompleted = progress.completed;
    if (status.completed && !progress.completed) {
      const result = await completeEpisode(user, episodeId, episode.courseId);
      coinsEarned = result.coinsEarned;
      isCompleted = true;
    }
    return NextResponse.json({ success: true, tracked: true, ...status, isCompleted, coinsEarned });
  } catch (e) {
    console.error('Checkpoint save failed:', e);
    return NextResponse.json({ success: false }, { status: 500 });
  }
}
