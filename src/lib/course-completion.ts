import crypto from 'crypto';
import prisma from '@/lib/prisma';
import { parseCourseCoinOverrides } from '@/lib/gamification-coins';

// ---------------------------------------------------------------------------
// When does an episode count as completed?
//
// Videos / audio: the learner must reach 80% of the real length (or the last 10 seconds of a
// short clip), and enough real time must have passed since they first opened the episode.
// Position is media time, so speed is already in it. The minimum real time is the required part
// divided by the fastest speed the player offers (4x): 80% of a 10-minute video takes 8 min at 1x,
// 6.4 min at 1.25x, 4 min at 2x and 2 min at 4x, and all of those pass, while jumping to the end
// after a few seconds does not. A small allowance covers the gap before the first progress save.
//
// Games, flipbooks/eBooks, PDFs and YouTube/Vimeo embeds run inside an iframe, so the page cannot
// see real progress. They complete only when the learner presses "Mark as completed", and only
// after the item has been open for a minimum time (COMPLETION_MIN_INTERACTIVE_SECONDS, default 2 min).
// ---------------------------------------------------------------------------

/** Fastest playback speed the players offer (CinematicPlayer speed menu goes up to 4x). Keep in sync. */
export const MAX_PLAYBACK_RATE = 4;
/** Allowance for the first progress save arriving a few seconds after playback starts. */
const TIMING_SLACK_SECONDS = 30;
export const DEFAULT_MIN_INTERACTIVE_SECONDS = 120;

/** The part of a video/audio that must be reached: 80%, or up to the last 10 s of a short clip. */
export function requiredPosition(totalSeconds: number): number {
  return Math.min(totalSeconds * 0.8, Math.max(0, totalSeconds - 10));
}

/** Least real time (seconds since first opened) in which the required part can be played at top speed. */
export function minimumRealSeconds(totalSeconds: number): number {
  return Math.max(0, requiredPosition(totalSeconds) / MAX_PLAYBACK_RATE - TIMING_SLACK_SECONDS);
}

export async function getMinInteractiveSeconds(): Promise<number> {
  try {
    const s = await prisma.systemSetting.findUnique({ where: { key: 'COMPLETION_MIN_INTERACTIVE_SECONDS' } });
    const n = s ? parseInt(s.value, 10) : NaN;
    if (Number.isFinite(n) && n >= 0) return n;
  } catch {}
  return DEFAULT_MIN_INTERACTIVE_SECONDS;
}

/** True when the course has episodes and the user has completed every one of them. */
export async function hasCompletedAllEpisodes(userId: string, courseId: string): Promise<boolean> {
  const episodes = await prisma.episode.findMany({ where: { courseId }, select: { id: true } });
  if (episodes.length === 0) return false;
  const done = await prisma.progress.count({
    where: { userId, completed: true, episodeId: { in: episodes.map(e => e.id) } },
  });
  return done >= episodes.length;
}

/**
 * Issues the course certificate (once) and tells the learner: in-app notification, push and the
 * Mailmodo course_completed event. Returns the certificate code.
 */
export async function issueCourseCertificate(
  user: { id: string; email: string },
  courseId: string,
): Promise<{ code: string; created: boolean }> {
  const existing = await prisma.certificate.findFirst({ where: { userId: user.id, courseId } });
  if (existing) return { code: existing.code, created: false };

  // Cryptographically secure collision-resistant code (Bug #62 fix)
  const code = 'VYOMA-CERT-' + crypto.randomBytes(4).toString('hex').toUpperCase();
  await prisma.certificate.create({ data: { userId: user.id, courseId, code } });

  try {
    const course = await prisma.course.findUnique({ where: { id: courseId }, select: { title: true } });
    const title = course?.title || 'a course';
    const link = `/certificate/${code}`;
    const { trackEvent } = await import('@/lib/mailmodo');
    trackEvent(user.email, 'course_completed', { course_id: courseId, title: course?.title || '' });
    await prisma.notification.create({
      data: {
        userId: user.id,
        type: 'CERTIFICATE_ISSUED',
        title: '🎓 Certificate Earned!',
        message: `Congratulations! You completed "${title}" — your certificate is ready.`,
        linkUrl: link,
      },
    });
    const { sendPushToUser } = await import('@/lib/push');
    sendPushToUser(user, {
      title: '🎓 Certificate earned!',
      body: `You completed "${title}". Your certificate is ready.`,
      url: link,
    }, 'account', `certificate:${code}`).catch(() => {});
  } catch (e) {
    console.error('Certificate notification failed:', e);
  }
  return { code, created: true };
}

/**
 * Coins earned by newly completing an episode: the episode reward, plus the course reward and the
 * certificate when this episode completes the course. Call it once, when the episode becomes
 * completed, BEFORE its Progress row is saved as completed.
 */
export async function completionRewards(
  user: { id: string; email: string },
  episodeId: string,
  courseId: string | null | undefined,
): Promise<number> {
  let coinsVideoReward = 2;
  let coinsCourseReward = 2;
  let courseOverrides: Record<string, { courseCoins: number; episodeCoins?: number }> = {};
  try {
    const coinSettings = await prisma.systemSetting.findMany({
      where: { key: { in: ['COINS_VIDEO_REWARD', 'COINS_COURSE_REWARD', 'COINS_COURSE_OVERRIDES'] } },
    });
    for (const s of coinSettings) {
      if (s.key === 'COINS_VIDEO_REWARD') coinsVideoReward = parseInt(s.value, 10) || 0;
      if (s.key === 'COINS_COURSE_REWARD') coinsCourseReward = parseInt(s.value, 10) || 0;
      if (s.key === 'COINS_COURSE_OVERRIDES') courseOverrides = parseCourseCoinOverrides(s.value);
    }
  } catch {}

  const override = courseId ? courseOverrides[courseId] : undefined;
  let coins = override?.episodeCoins ? override.episodeCoins : coinsVideoReward;
  if (!courseId) return coins;

  const allEpisodes = await prisma.episode.findMany({ where: { courseId }, select: { id: true } });
  const completed = await prisma.progress.findMany({
    where: { userId: user.id, episodeId: { in: allEpisodes.map(e => e.id) }, completed: true },
    select: { episodeId: true },
  });
  const done = new Set(completed.map(c => c.episodeId));
  const wasCourseCompletedBefore = allEpisodes.length > 0 && allEpisodes.every(e => e.id !== episodeId && done.has(e.id));
  const isCourseCompletedNow = allEpisodes.length > 0 && allEpisodes.every(e => e.id === episodeId || done.has(e.id));

  if (isCourseCompletedNow && !wasCourseCompletedBefore) {
    coins += override ? override.courseCoins : coinsCourseReward;
    try {
      await issueCourseCertificate(user, courseId);
    } catch (e) {
      console.error('Auto-cert generation failed:', e);
    }
  }
  return coins;
}

/** Marks an episode completed (once), with its coins and, when it finishes the course, the certificate. */
export async function completeEpisode(
  user: { id: string; email: string },
  episodeId: string,
  courseId: string | null | undefined,
): Promise<{ newlyCompleted: boolean; coinsEarned: number }> {
  const existing = await prisma.progress.findUnique({ where: { userId_episodeId: { userId: user.id, episodeId } } });
  if (existing?.completed) return { newlyCompleted: false, coinsEarned: 0 };
  const coinsEarned = await completionRewards(user, episodeId, courseId);
  await prisma.$transaction([
    prisma.progress.upsert({
      where: { userId_episodeId: { userId: user.id, episodeId } },
      update: { completed: true },
      create: { userId: user.id, episodeId, position: 0, completed: true },
    }),
    ...(coinsEarned > 0
      ? [prisma.user.update({ where: { id: user.id }, data: { coins: { increment: coinsEarned }, xpPoints: { increment: coinsEarned * 15 } } })]
      : []),
  ]);
  return { newlyCompleted: true, coinsEarned };
}
