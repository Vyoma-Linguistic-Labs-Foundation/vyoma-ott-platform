import prisma from '@/lib/prisma';
import { MATCH_WEIGHT, matchScores } from '@/lib/match-score-shared';
import { RATING } from '@/lib/ratings';

/**
 * Personal "NN% Match" scores for every course, from what this user actually did: finished,
 * liked, started or saved to My List, plus their chosen interests (see matchScores).
 * Users with no history get {}, so no "Match" label is shown to them (or to guests).
 */
export async function computeMatchScores(userId: string, interests?: string | null): Promise<Record<string, number>> {
  const [progress, likes, saved, courses] = await Promise.all([
    prisma.progress.findMany({ where: { userId }, select: { completed: true, episode: { select: { courseId: true } } } }),
    prisma.courseLike.findMany({ where: { userId }, select: { courseId: true, rating: true } }),
    prisma.watchlistItem.findMany({ where: { userId }, select: { courseId: true } }),
    prisma.course.findMany({ select: { id: true, title: true, category: true, contentType: true } }),
  ]);

  // Strongest signal per course
  const engagement = new Map<string, number>();
  const bump = (courseId: string | undefined, w: number) => {
    if (courseId) engagement.set(courseId, Math.max(engagement.get(courseId) || 0, w));
  };
  for (const p of progress) bump(p.episode?.courseId, p.completed ? MATCH_WEIGHT.completed : MATCH_WEIGHT.started);
  for (const s of saved) bump(s.courseId, MATCH_WEIGHT.saved);
  // An explicit rating is the clearest signal, so it overrides the others
  for (const l of likes) {
    engagement.set(l.courseId,
      l.rating === RATING.LOVE ? MATCH_WEIGHT.loved
      : l.rating === RATING.DISLIKE ? MATCH_WEIGHT.disliked
      : Math.max(engagement.get(l.courseId) || 0, MATCH_WEIGHT.liked));
  }

  return matchScores(courses, engagement, interests);
}
