"use server";
import prisma from '@/lib/prisma';
import { realDescription } from '@/lib/course-text';
import {
  executeInstantCatalogSearch,
  getCatalogSearchSnapshot,
  invalidateCatalogSearchSnapshot,
} from '@/lib/catalog-search';
import {
  FRONT_SLIDER_CUSTOM_SLIDES_KEY,
  FRONT_SLIDER_ORDER_KEY,
  MAX_FRONT_SLIDER_ITEMS,
  parseCustomSliderItems,
  parseSliderOrder,
  sortSliderCourses,
} from '@/lib/front-slider';
import { EXCLUDE_MICRO_LEARNING_WHERE } from '@/lib/micro-learning';

const HOME_CATALOG_CACHE_TTL_MS = 60 * 1000;
let cachedTrendingNow: { data: any[]; expiresAt: number } | null = null;
let cachedFeaturedSlider: { data: any[]; expiresAt: number } | null = null;

export async function invalidateCourseCatalogCaches() {
  invalidateCatalogSearchSnapshot();
  cachedTrendingNow = null;
  cachedFeaturedSlider = null;
}

export async function getAvailableSearchCategories(): Promise<string[]> {
  try {
    const snap = await getCatalogSearchSnapshot();
    return snap.topicCategories;
  } catch (err) {
    console.error('Failed loading search categories:', err);
    return [];
  }
}

export async function incrementView(courseId: string) {
  try {
    await prisma.course.update({
      where: { id: courseId },
      data: { views: { increment: 1 } }
    });
    return { success: true };
  } catch (error) {
    return { success: false };
  }
}

export async function searchContent(
  query: string,
  filterCategory: string = 'All',
  contentSearch: boolean = false,
  filterLanguage: string = 'All',
  filterTopicCategory: string = 'All'
) {
  try {
    return await executeInstantCatalogSearch({
      query,
      category: filterCategory,
      topicCategory: filterTopicCategory,
      language: filterLanguage,
      contentSearch,
    });
  } catch (error) {
    console.error("Deep Search Action Error:", error);
    return { hits: [], totalMatches: 0, engine: 'instant-catalog', detectedLanguage: null };
  }
}

export async function getTrendingNow() {
  const now = Date.now();
  if (cachedTrendingNow && cachedTrendingNow.expiresAt > now) {
    return cachedTrendingNow.data;
  }
  try {
    const data = await prisma.course.findMany({
      where: { isPrivate: false, ...EXCLUDE_MICRO_LEARNING_WHERE },
      orderBy: { views: 'desc' },
      take: 10,
      select: {
        id: true,
        title: true,
        thumbnailUrl: true,
        accessLevel: true,
        views: true,
        createdAt: true,
        showRibbon: true,
        imageAlt: true,
        trailerUrl: true,
        category: true,
        contentType: true
      }
    });
    cachedTrendingNow = { data, expiresAt: now + HOME_CATALOG_CACHE_TTL_MS };
    return data;
  } catch (error) {
    console.error("Database connection error in getTrendingNow:", error);
    return cachedTrendingNow ? cachedTrendingNow.data : [];
  }
}

export async function getFeaturedSlider() {
  const now = Date.now();
  if (cachedFeaturedSlider && cachedFeaturedSlider.expiresAt > now) {
    return cachedFeaturedSlider.data;
  }
  try {
    const [featuredRaw, orderSetting, customSetting] = await Promise.all([
      prisma.course.findMany({
        where: { isPrivate: false, featuredInSlider: true, ...EXCLUDE_MICRO_LEARNING_WHERE },
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          title: true,
          description: true,
          thumbnailUrl: true,
          imageAlt: true,
          accessLevel: true,
          category: true,
          contentType: true,
          createdAt: true,
          _count: { select: { episodes: true } },
        }
      }),
      prisma.systemSetting.findUnique({
        where: { key: FRONT_SLIDER_ORDER_KEY },
        select: { value: true },
      }),
      prisma.systemSetting.findUnique({
        where: { key: FRONT_SLIDER_CUSTOM_SLIDES_KEY },
        select: { value: true },
      }),
    ]);

    const liveCustomSlides = parseCustomSliderItems(customSetting?.value)
      .filter((s) => s.isLive)
      .map((s) => {
        const parsedDate = new Date(s.createdAtIso || '');
        return {
          id: s.id,
          title: s.title,
          description: s.description || null,
          thumbnailUrl: s.imageUrl,
          imageAlt: s.title,
          accessLevel: 'FREE',
          category: 'Featured',
          contentType: 'CUSTOM',
          createdAt: Number.isNaN(parsedDate.getTime()) ? new Date() : parsedDate,
          _count: { episodes: 0 },
        };
      });

    const featured = [
      ...liveCustomSlides,
      ...sortSliderCourses(
        featuredRaw,
        parseSliderOrder(orderSetting?.value)
      ),
    ].slice(0, MAX_FRONT_SLIDER_ITEMS); // createdAt + episode count feed the banner's year / episodes line
    
    // Import placeholder text ("Imported premium module.") is not a description
    const clean = <T extends { description: string | null }>(rows: T[]) =>
      rows.map(r => ({ ...r, description: realDescription(r.description) }));

    if (featured.length > 0) {
      const data = clean(featured);
      cachedFeaturedSlider = { data, expiresAt: now + HOME_CATALOG_CACHE_TTL_MS };
      return data;
    }
    
    // Resilient fallback if no explicit flags set yet
    const fallback = clean(await prisma.course.findMany({
      where: { isPrivate: false, ...EXCLUDE_MICRO_LEARNING_WHERE },
      orderBy: { views: 'desc' },
      take: 5,
      select: {
        id: true,
        title: true,
        description: true,
        thumbnailUrl: true,
        imageAlt: true,
        accessLevel: true,
        category: true,
        contentType: true,
        createdAt: true,
        _count: { select: { episodes: true } }
      }
    }));
    cachedFeaturedSlider = { data: fallback, expiresAt: now + HOME_CATALOG_CACHE_TTL_MS };
    return fallback;
  } catch (error) {
    console.error("Database connection error in getFeaturedSlider:", error);
    return cachedFeaturedSlider ? cachedFeaturedSlider.data : [];
  }
}
