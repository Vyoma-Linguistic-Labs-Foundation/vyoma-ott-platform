import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { parseCourseCoinOverrides } from '@/lib/gamification-coins';
import { cleanMediaUrl, detectMediaKind } from '@/lib/media-kind';
import { getMinInteractiveSeconds, issueCourseCertificate, minimumRealSeconds, requiredPosition } from '@/lib/course-completion';

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { episodeId } = body;
    const completed = body.completed === true;
    // `opened`: the player announces that an interactive item (game, eBook, PDF, embed) was opened.
    // It starts the minimum-time clock and returns the completion state without touching the position.
    const opened = body.opened === true;

    if (!episodeId) return NextResponse.json({ ok: false }, { status: 400 });

    // Identify dynamic actively logged in user session
    const { getCurrentUser } = await import('@/lib/auth');
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ ok: false });

    const episode = await prisma.episode.findUnique({
      where: { id: episodeId },
      select: { courseId: true, duration: true, videoUrl: true, audioUrl: true }
    });
    if (!episode) return NextResponse.json({ ok: false }, { status: 404 });

    // Track daily study activity to award 1 XP per day
    const { recordDailyMaterialAccess } = await import('@/app/actions/gamification');
    recordDailyMaterialAccess(episodeId, 'EPISODE_WATCH').catch(() => {});

    // Fetch current progress state before updating to check if newly completed
    const existing = await prisma.progress.findUnique({
      where: {
        userId_episodeId: {
          userId: user.id,
          episodeId: episodeId,
        }
      }
    });

    const { isNonNativeVideo: isInteractive } = detectMediaKind(cleanMediaUrl(episode.videoUrl || episode.audioUrl));
    // Real seconds since the learner first opened this episode (the first progress save)
    const secondsSinceStart = existing ? (Date.now() - existing.createdAt.getTime()) / 1000 : 0;

    let position: number | null =
      typeof body.position === 'number' && Number.isFinite(body.position) ? Math.max(0, Math.floor(body.position)) : null;

    // Decide server-side whether this request may complete the episode (see lib/course-completion.ts)
    let meetsCompletionCriteria = false;
    let waitSeconds = 0;
    let minInteractiveSeconds = 0;
    if (isInteractive) {
      minInteractiveSeconds = await getMinInteractiveSeconds();
      waitSeconds = Math.max(0, Math.ceil(minInteractiveSeconds - secondsSinceStart));
      // Only an explicit "Mark as completed" counts; the simulated timer never completes these.
      meetsCompletionCriteria = completed && body.markComplete === true && !!existing && waitSeconds === 0;
    } else {
      const clientDuration = typeof body.duration === 'number' && Number.isFinite(body.duration) && body.duration > 0 ? body.duration : 0;
      const totalSeconds = episode.duration && episode.duration > 0 ? episode.duration : clientDuration;
      if (position !== null && totalSeconds > 0) position = Math.min(position, Math.ceil(totalSeconds));
      if (completed && totalSeconds > 0 && position !== null) {
        meetsCompletionCriteria = position >= requiredPosition(totalSeconds)
          && secondsSinceStart >= minimumRealSeconds(totalSeconds);
      }
    }

    // Bug #41 fix: Never un-complete an already completed episode upon re-opening
    const isCompletedNow = Boolean(existing?.completed || meetsCompletionCriteria);
    const isNewlyCompleted = isCompletedNow && (!existing || !existing.completed);
    const completionInfo = isInteractive
      ? { interactive: true, minSeconds: minInteractiveSeconds, waitSeconds: isCompletedNow ? 0 : (existing ? waitSeconds : minInteractiveSeconds) }
      : { interactive: false };

    if (opened) {
      if (!existing) {
        await prisma.progress.create({ data: { userId: user.id, episodeId, position: 0, completed: false } });
      }
      return NextResponse.json({ success: true, coinsEarned: 0, isCompleted: isCompletedNow, ...completionInfo });
    }

    let coinsEarned = 0;
    if (isNewlyCompleted) {
      let coinsVideoReward = 2;
      let coinsCourseReward = 2;
      let courseOverrides: Record<string, { courseCoins: number; episodeCoins?: number }> = {};
      try {
        const coinSettings = await prisma.systemSetting.findMany({
          where: {
            key: {
              in: ['COINS_VIDEO_REWARD', 'COINS_COURSE_REWARD', 'COINS_COURSE_OVERRIDES'],
            },
          },
        });
        for (const s of coinSettings) {
          if (s.key === 'COINS_VIDEO_REWARD') coinsVideoReward = parseInt(s.value, 10) || 0;
          if (s.key === 'COINS_COURSE_REWARD') coinsCourseReward = parseInt(s.value, 10) || 0;
          if (s.key === 'COINS_COURSE_OVERRIDES') courseOverrides = parseCourseCoinOverrides(s.value);
        }
      } catch {}

      const override = episode?.courseId ? courseOverrides[episode.courseId] : undefined;
      coinsEarned += override?.episodeCoins ? override.episodeCoins : coinsVideoReward;

      if (episode?.courseId) {
        const allEpisodes = await prisma.episode.findMany({
          where: { courseId: episode.courseId },
          select: { id: true }
        });

        const completedEpisodes = await prisma.progress.findMany({
          where: {
            userId: user.id,
            episodeId: { in: allEpisodes.map(e => e.id) },
            completed: true
          }
        });

        const completedSet = new Set(completedEpisodes.map(ce => ce.episodeId));
        const wasCourseCompletedBefore = allEpisodes.length > 0 && allEpisodes.every(e => e.id === episodeId ? false : completedSet.has(e.id));
        const isCourseCompletedNow = allEpisodes.length > 0 && allEpisodes.every(e => e.id === episodeId ? true : completedSet.has(e.id));

        if (isCourseCompletedNow && !wasCourseCompletedBefore) {
          coinsEarned += override ? override.courseCoins : coinsCourseReward;

          // 🎓 AUTO-GENERATE COMPLETION CERTIFICATE
          try {
            await issueCourseCertificate(user, episode.courseId);
          } catch (certErr) {
            console.error("Auto-cert generation failed:", certErr);
          }
        }
      }
    }

    await prisma.$transaction([
      prisma.progress.upsert({
        where: {
          userId_episodeId: {
            userId: user.id,
            episodeId: episodeId,
          }
        },
        update: {
          ...(position !== null ? { position } : {}),
          completed: isCompletedNow,
        },
        create: {
          userId: user.id,
          episodeId: episodeId,
          position: position ?? 0,
          completed: isCompletedNow,
        }
      }),
      ...(coinsEarned > 0 ? [
        prisma.user.update({
          where: { id: user.id },
          data: {
            coins: { increment: coinsEarned },
            xpPoints: { increment: coinsEarned * 15 }
          }
        })
      ] : [])
    ]);

    return NextResponse.json({ success: true, coinsEarned, isCompleted: isCompletedNow, ...completionInfo });
  } catch (e) {
    console.error("Progress save failed:", e);
    return NextResponse.json({ success: false });
  }
}
