import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import prisma from '@/lib/prisma';
import { getContinueWatching, getUserWatchlist, getUserFavoriteCourses } from '@/app/actions/ott';
import { getAIRecommendedCourses } from '@/lib/recommendation-engine';
import { EXCLUDE_MICRO_LEARNING_WHERE } from '@/lib/micro-learning';

export const dynamic = 'force-dynamic';

const searchCourseFields = {
  id: true,
  title: true,
  thumbnailUrl: true,
  accessLevel: true,
  createdAt: true,
  showRibbon: true,
  imageAlt: true,
  trailerUrl: true,
} as const;

/**
 * Per-visitor rows of the home page: continue watching, favorites, my list, "because you searched for",
 * AI recommendations. Loaded by the browser (PersonalRows) so the home page itself can be
 * cached and shared by all visitors.
 */
export async function GET() {
  const cookieStore = await cookies();
  const searchQuery = cookieStore.get('last_search_query')?.value?.trim() || '';

  const searchMatches = async () => {
    if (!searchQuery) return [];
    const withAmp = searchQuery.replace(/&/g, '&amp;');
    try {
      return await prisma.course.findMany({
        where: {
          isPrivate: false,
          ...EXCLUDE_MICRO_LEARNING_WHERE,
          OR: [
            { title: { contains: searchQuery } },
            { title: { contains: withAmp } },
            { category: { contains: searchQuery } },
            { category: { contains: withAmp } },
            { description: { contains: searchQuery } },
            { description: { contains: withAmp } },
          ],
        },
        take: 8,
        select: searchCourseFields,
      });
    } catch (e) {
      console.error('Home personal rows: search matches failed', e);
      return [];
    }
  };

  const safe = <T,>(p: Promise<T[]>, label: string) =>
    p.catch((e) => {
      console.error(`Home personal rows: ${label} failed`, e);
      return [] as T[];
    });

  const [continueWatching, watchlist, favorites, aiRecommended, matches] = await Promise.all([
    safe(getContinueWatching(), 'continue watching'),
    safe(getUserWatchlist(), 'watchlist'),
    safe(getUserFavoriteCourses(), 'favorites'),
    safe(getAIRecommendedCourses(), 'AI recommendations'),
    searchMatches(),
  ]);

  return NextResponse.json(
    { continueWatching, watchlist, favorites, aiRecommended, searchQuery, searchMatches: matches },
    { headers: { 'Cache-Control': 'private, no-store' } }
  );
}
