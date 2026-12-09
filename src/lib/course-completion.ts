import crypto from 'crypto';
import prisma from '@/lib/prisma';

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
