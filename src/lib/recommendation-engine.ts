import prisma from '@/lib/prisma';
import { getSessionIdentity } from '@/lib/auth';
import { EXCLUDE_MICRO_LEARNING_WHERE } from '@/lib/micro-learning';
import { cookies } from 'next/headers';

interface WeightedVector {
  [term: string]: number;
}

/**
 * Core Algorithmic Recommendation Engine (Simulated Content-Based NLP Filter)
 * Dynamically parses user dossier tokens, implicit progress vectors, and search history
 * to score and rank universal catalogs.
 */
export async function getAIRecommendedCourses() {
  const user = await getSessionIdentity();

  let lastSearch = '';
  try {
    const cookieStore = await cookies();
    lastSearch = cookieStore.get('last_search_query')?.value || '';
  } catch (e) {
    console.error("Failed to read search cookie in recommendations:", e);
  }

  if (!user && !lastSearch) {
    return [];
  }

  try {
    const preferenceVector: WeightedVector = {};
    const alreadyWatchedIds = new Set<string>();

    // Fetch user interests, progress categories, and watchlist IDs in parallel
    const [userInterestsRow, watchProgress, watchlistItems] = user
      ? await Promise.all([
          prisma.user.findUnique({
            where: { id: user.id },
            select: { interests: true },
          }),
          prisma.progress.findMany({
            where: { userId: user.id },
            take: 100,
            orderBy: { updatedAt: 'desc' },
            select: {
              episode: {
                select: {
                  course: { select: { id: true, category: true } },
                },
              },
            },
          }),
          prisma.watchlistItem
            .findMany({
              where: { userId: user.id },
              select: { courseId: true },
            })
            .catch(() => []),
        ])
      : [null, [], []];

    const wlCourseIds = watchlistItems.map(w => w.courseId).filter(Boolean);
    const watchlistCourses = wlCourseIds.length > 0
      ? await prisma.course
          .findMany({
            where: { id: { in: wlCourseIds } },
            select: { category: true },
          })
          .catch(() => [])
      : [];

    if (userInterestsRow?.interests) {
      const explicitTokens = userInterestsRow.interests
        .toLowerCase()
        .replace(/[^\w\s]/gi, ' ')
        .split(/\s+/)
        .filter(t => t.length > 3);

      for (const token of explicitTokens) {
        preferenceVector[token] = (preferenceVector[token] || 0) + 10;
      }
    }

    for (const p of watchProgress) {
      const course = p.episode?.course;
      if (!course) continue;
      alreadyWatchedIds.add(course.id);
      if (course.category) {
        const catToken = course.category.toLowerCase();
        preferenceVector[catToken] = (preferenceVector[catToken] || 0) + 5;
      }
    }

    for (const wc of watchlistCourses) {
      if (wc.category) {
        const catToken = wc.category.toLowerCase();
        preferenceVector[catToken] = (preferenceVector[catToken] || 0) + 3;
      }
    }

    if (lastSearch) {
      const searchTokens = lastSearch.toLowerCase()
        .replace(/[^\w\s]/gi, ' ')
        .split(/\s+/)
        .filter(t => t.length > 2);

      for (const token of searchTokens) {
        preferenceVector[token] = (preferenceVector[token] || 0) + 8;
      }
    }

    const candidates = await prisma.course.findMany({
      where: alreadyWatchedIds.size > 0
        ? { isPrivate: false, ...EXCLUDE_MICRO_LEARNING_WHERE, id: { notIn: Array.from(alreadyWatchedIds) } }
        : { isPrivate: false, ...EXCLUDE_MICRO_LEARNING_WHERE },
      take: 150,
      orderBy: { views: 'desc' },
      select: {
        id: true,
        title: true,
        description: true,
        category: true,
        thumbnailUrl: true,
        accessLevel: true,
        createdAt: true,
        showRibbon: true,
        imageAlt: true,
        trailerUrl: true,
      },
    });

    // If user has sparse history and sparse profile, return fallback top items
    if (Object.keys(preferenceVector).length === 0) {
      return candidates.slice(0, 8); // Standard fallback
    }

    // 5. EXECUTE NLP SCORING MATRIX
    const scoredCandidates = candidates.map(course => {
      let score = 0;
      
      // Match A: Category Token Direct Hit
      const catToken = (course.category || "").toLowerCase();
      if (preferenceVector[catToken]) {
        score += preferenceVector[catToken] * 1.5; // Bonus weighting for category matches
      }

      // Match B: Title Word Intersection
      const titleTokens = course.title.toLowerCase()
        .replace(/[^\w\s]/gi, ' ')
        .split(/\s+/)
        .filter(t => t.length > 3);
      
      for (const token of titleTokens) {
        if (preferenceVector[token]) {
          score += preferenceVector[token];
        }
      }

      // Match C: Description Word Intersection
      const descTokens = (course.description || "").toLowerCase()
        .replace(/[^\w\s]/gi, ' ')
        .split(/\s+/)
        .filter(t => t.length > 3);
      
      for (const token of descTokens) {
        if (preferenceVector[token]) {
          score += preferenceVector[token] * 0.5; // Decay factor for description matches
        }
      }

      return { course, score };
    });

    // 6. RANK & PRUNE PREDICTIONS
    // Sort descending by Score, filtering out 0-matches if sufficient content exists
    const ranked = scoredCandidates
      .filter(item => item.score > 0)
      .sort((a, b) => b.score - a.score)
      .map(item => item.course);

    // If ranked results are lean, pad with high-tier generic inventory to ensure row fills beautifully
    if (ranked.length < 6) {
      const fillAmount = 6 - ranked.length;
      const fillers = candidates.slice(0, fillAmount);
      return [...ranked, ...fillers];
    }

    return ranked.slice(0, 12); // Return top 12 dynamic matches for UI slider strip

  } catch (error) {
    console.error("ML Recommendation Matrix Error:", error);
    // Absolute fallback safety without hitting database again
    return [];
  }
}
