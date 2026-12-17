"use server";

import prisma from '@/lib/prisma';
import { getCurrentUser, getSessionIdentity } from '@/lib/auth';
import { revalidatePath } from 'next/cache';
import { RATING, isRating, nextRating, countsAsLike, type Rating } from '@/lib/ratings';
import { hasAccess } from '@/lib/access';
import { EXCLUDE_MICRO_LEARNING_WHERE } from '@/lib/micro-learning';

const COURSE_CARD_SELECT = {
  id: true,
  title: true,
  thumbnailUrl: true,
  accessLevel: true,
  createdAt: true,
  showRibbon: true,
  imageAlt: true,
  trailerUrl: true,
  category: true,
  contentType: true,
} as const;

/**
 * 1. WATCHLIST CORE LOGIC
 */
export async function toggleWatchlist(courseId: string) {
  const user = await getCurrentUser();
  if (!user) return { success: false, message: "Authentication required" };

  try {
    const existing = await prisma.watchlistItem.findUnique({
      where: { userId_courseId: { userId: user.id, courseId } }
    });

    if (existing) {
      // Remove it
      await prisma.watchlistItem.delete({
        where: { userId_courseId: { userId: user.id, courseId } }
      });
      revalidatePath('/');
      revalidatePath(`/watch/${courseId}`);
      return { success: true, isAdded: false };
    } else {
      // Add it
      await prisma.watchlistItem.create({
        data: { userId: user.id, courseId }
      });
      revalidatePath('/');
      revalidatePath(`/watch/${courseId}`);
      return { success: true, isAdded: true };
    }
  } catch (e) {
    console.error("Watchlist error:", e);
    return { success: false };
  }
}

export async function getWatchlistStatus(courseId: string) {
  const user = await getSessionIdentity();
  if (!user) return false;

  try {
    const existing = await prisma.watchlistItem.findUnique({
      where: { userId_courseId: { userId: user.id, courseId } }
    });
    return !!existing;
  } catch (e) {
    return false;
  }
}

export async function getUserWatchlist() {
  const user = await getSessionIdentity();
  if (!user) return [];

  try {
    const items = await prisma.watchlistItem.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: 'desc' },
      select: { courseId: true }
    });
    if (!items || items.length === 0) return [];

    const ids = items.map(i => i.courseId);
    const courses = await prisma.course.findMany({
      where: { isPrivate: false, ...EXCLUDE_MICRO_LEARNING_WHERE, id: { in: ids } },
      select: COURSE_CARD_SELECT,
    });
    
    return ids.map(id => courses.find(c => c.id === id)).filter(Boolean);
  } catch (e) {
    return [];
  }
}

/**
 * 2. LIKE/DISLIKE CORE LOGIC
 */
/**
 * Rates a course for the current user: 0 = not for me, 1 = like, 2 = love (Favorite).
 * Clicking the current rating again clears it.
 */
export async function rateCourse(courseId: string, clicked: number) {
  const user = await getCurrentUser();
  if (!user) return { success: false, message: "Authentication required" };
  if (!isRating(clicked)) return { success: false, message: "Invalid rating" };

  try {
    // Only learners who can open the course may rate it (UAT38)
    const course = await prisma.course.findUnique({ where: { id: courseId }, select: { id: true, accessLevel: true } });
    if (!course) return { success: false, message: "Course not found" };
    if (!hasAccess(user as any, course.accessLevel, course.id)) {
      return { success: false, message: "Plan required" };
    }

    const where = { userId_courseId: { userId: user.id, courseId } };
    const existing = await prisma.courseLike.findUnique({ where });
    const rating = nextRating(existing && isRating(existing.rating) ? existing.rating : null, clicked);

    if (rating === null) {
      await prisma.courseLike.deleteMany({ where: { userId: user.id, courseId } });
    } else {
      await prisma.courseLike.upsert({
        where,
        create: { userId: user.id, courseId, rating },
        update: { rating },
      });
    }

    revalidatePath('/favorites');
    const likesCount = await getCourseLikesCount(courseId);
    return { success: true, rating, likesCount };
  } catch (e) {
    console.error("Course rating error:", e);
    return { success: false };
  }
}

/** Older callers: like (true) or dislike (false). */
export async function toggleCourseLike(courseId: string, isLike: boolean) {
  const res = await rateCourse(courseId, isLike ? RATING.LIKE : RATING.DISLIKE);
  return { ...res, activeStatus: 'rating' in res ? (res.rating === null ? null : countsAsLike(res.rating as Rating)) : null };
}

/** People who like or love the course. */
export async function getCourseLikesCount(courseId: string): Promise<number> {
  try {
    return await prisma.courseLike.count({
      where: { courseId, rating: RATING.LIKE }
    });
  } catch (e) {
    console.error("Failed to query course likes count:", e);
    return 0;
  }
}

/** The current user's rating of the course (0, 1, 2), or null. */
export async function getCourseRating(courseId: string): Promise<Rating | null> {
  const user = await getSessionIdentity();
  if (!user) return null;
  try {
    const existing = await prisma.courseLike.findUnique({
      where: { userId_courseId: { userId: user.id, courseId } }
    });
    return existing && isRating(existing.rating) ? existing.rating : null;
  } catch (e) {
    return null;
  }
}

/** Older callers: true = like/love, false = dislike, null = not rated. */
export async function getCourseLikeStatus(courseId: string) {
  const r = await getCourseRating(courseId);
  return r === null ? null : countsAsLike(r);
}

async function coursesRated(ratings: number[]) {
  const user = await getSessionIdentity();
  if (!user) return [];
  try {
    const rows = await prisma.courseLike.findMany({
      where: { userId: user.id, rating: { in: ratings } },
      orderBy: { createdAt: 'desc' },
      select: { courseId: true },
    });
    if (rows.length === 0) return [];
    const ids = rows.map(l => l.courseId);
    const courses = await prisma.course.findMany({
      where: { isPrivate: false, ...EXCLUDE_MICRO_LEARNING_WHERE, id: { in: ids } },
      select: COURSE_CARD_SELECT,
    });
    return ids.map(id => courses.find(c => c.id === id)).filter(Boolean) as typeof courses;
  } catch (e) {
    console.error("Failed to fetch rated courses:", e);
    return [];
  }
}

/** Courses the user liked or loved (interests page). */
export async function getUserLikedCourses() {
  return coursesRated([RATING.LIKE, RATING.LOVE]);
}

/** The user's Favorites: courses they loved, newest first. */
export async function getUserFavoriteCourses() {
  return coursesRated([RATING.LOVE]);
}


/**
 * 3. CONTINUE WATCHING LOGIC
 */
export async function getContinueWatching() {
  const user = await getSessionIdentity();
  if (!user) return [];

  try {
    const inProgress = await prisma.progress.findMany({
      where: {
        userId: user.id,
        completed: false,
        position: { gt: 0 },
        episode: { course: { isPrivate: false, ...EXCLUDE_MICRO_LEARNING_WHERE } },
      },
      select: {
        position: true,
        episode: {
          select: {
            id: true,
            title: true,
            duration: true,
            course: {
              select: COURSE_CARD_SELECT,
            },
          },
        },
      },
      orderBy: {
        updatedAt: 'desc'
      },
      take: 50
    });

    // Map into unique course objects, attaching progress details
    const uniqueCoursesMap = new Map<string, any>();

    for (const prog of inProgress) {
      if (!prog.episode || !prog.episode.course) continue;
      const course = prog.episode.course;
      const duration = prog.episode.duration || 3600; // Fallback to 60 mins if not set
      const pct = Math.min(98, Math.max(2, Math.round((prog.position / duration) * 100)));

      if (!uniqueCoursesMap.has(course.id)) {
        uniqueCoursesMap.set(course.id, {
          ...course,
          activeEpisodeId: prog.episode.id,
          activeEpisodeTitle: prog.episode.title,
          progressPercent: pct,
          durationLeftStr: `${Math.ceil((duration - prog.position) / 60)}m left`
        });
      }
    }

    return Array.from(uniqueCoursesMap.values()).slice(0, 10);
  } catch (e) {
    console.error("Continue Watching fetch error:", e);
    return [];
  }
}

/**
 * Save without toggling (used after sign-in and by the banner): adding twice is harmless.
 */
export async function addToWatchlist(courseId: string) {
  const user = await getSessionIdentity();
  if (!user) return { success: false as const, message: "Authentication required" };
  try {
    await prisma.watchlistItem.upsert({
      where: { userId_courseId: { userId: user.id, courseId } },
      create: { userId: user.id, courseId },
      update: {},
    });
    revalidatePath('/watchlist');
    revalidatePath(`/watch/${courseId}`);
    return { success: true as const, isAdded: true };
  } catch (e) {
    console.error("addToWatchlist error:", e);
    return { success: false as const, message: "Could not save" };
  }
}

/** Rating chosen before sign-in: applied only if the user has not rated the course yet (never toggles it off). */
export async function applyPendingRating(courseId: string, clicked: number) {
  const user = await getSessionIdentity();
  if (!user) return { success: false as const, message: "Authentication required" };
  if (!isRating(clicked)) return { success: false as const, message: "Invalid rating" };
  try {
    const where = { userId_courseId: { userId: user.id, courseId } };
    const existing = await prisma.courseLike.findUnique({ where });
    if (!existing) await prisma.courseLike.create({ data: { userId: user.id, courseId, rating: clicked } });
    revalidatePath('/favorites');
    revalidatePath(`/watch/${courseId}`);
    return { success: true as const, rating: existing ? existing.rating : clicked };
  } catch (e) {
    console.error("applyPendingRating error:", e);
    return { success: false as const, message: "Could not save rating" };
  }
}

/** What the signed-in user has saved and liked, for Save/Like buttons on cached pages (cards, banner). */
export async function getMyLibraryState(): Promise<{ signedIn: boolean; saved: string[]; liked: string[] }> {
  const user = await getSessionIdentity();
  if (!user) return { signedIn: false, saved: [], liked: [] };
  try {
    const [saved, liked] = await Promise.all([
      prisma.watchlistItem.findMany({ where: { userId: user.id }, select: { courseId: true } }),
      prisma.courseLike.findMany({ where: { userId: user.id, rating: { in: [RATING.LIKE, RATING.LOVE] } }, select: { courseId: true } }),
    ]);
    return { signedIn: true, saved: saved.map(r => r.courseId), liked: liked.map(r => r.courseId) };
  } catch {
    return { signedIn: true, saved: [], liked: [] };
  }
}
