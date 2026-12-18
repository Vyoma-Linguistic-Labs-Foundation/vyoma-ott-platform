import prisma from '@/lib/prisma';
import { resolveEffectiveContentType } from '@/lib/content-classification';
import { EXCLUDE_MICRO_LEARNING_WHERE } from '@/lib/micro-learning';
import { canonicalCourseSlug, dedupeAliasCourses } from '@/lib/course-redirects';
import {
  decodeHtmlEntities,
  escapeRegex,
  expandMultilingualQueryTerms,
  extractTopicCategoriesWithCounts,
  matchesLanguageFilter,
  matchesTopicCategory,
  scoreMultilingualDocument,
  splitCategoryList,
} from '@/lib/multilingual-search';
import {
  rankAndFilterCatalogSnapshot,
  type SearchSnapshotCourse,
  type SearchSnapshotEpisode,
} from '@/lib/catalog-search-ranker';
import { GEMINI_MODEL } from '@/lib/gemini-model';

const SNAPSHOT_TTL_MS = 60 * 1000;
const geminiTranslationCache = new Map<string, string[]>();

let cachedSnapshot: {
  courses: SearchSnapshotCourse[];
  episodes: SearchSnapshotEpisode[];
  topicCategories: string[];
  expiresAt: number;
} | null = null;
let pendingSnapshotPromise: Promise<{
  courses: SearchSnapshotCourse[];
  episodes: SearchSnapshotEpisode[];
  topicCategories: string[];
}> | null = null;

export function invalidateCatalogSearchSnapshot() {
  cachedSnapshot = null;
  pendingSnapshotPromise = null;
}

export async function getCatalogSearchSnapshot() {
  const now = Date.now();
  if (cachedSnapshot && cachedSnapshot.expiresAt > now) {
    return cachedSnapshot;
  }
  if (pendingSnapshotPromise) {
    return pendingSnapshotPromise;
  }

  pendingSnapshotPromise = (async () => {
    const [rawCourses, rawEpisodes] = await Promise.all([
      prisma.course.findMany({
        where: { isPrivate: false, ...EXCLUDE_MICRO_LEARNING_WHERE },
        orderBy: [{ views: 'desc' }, { createdAt: 'desc' }],
        select: {
          id: true,
          title: true,
          description: true,
          thumbnailUrl: true,
          accessLevel: true,
          category: true,
          contentType: true,
          seoKeywords: true,
          metaTitle: true,
          metaDescription: true,
          imageAlt: true,
          views: true,
          episodes: {
            select: { videoUrl: true },
            orderBy: { order: 'asc' },
            take: 3,
          },
          _count: { select: { episodes: true } },
        },
      }),
      prisma.episode.findMany({
        where: { course: { isPrivate: false, ...EXCLUDE_MICRO_LEARNING_WHERE } },
        orderBy: { order: 'asc' },
        select: {
          id: true,
          title: true,
          description: true,
          thumbnailUrl: true,
          videoUrl: true,
          audioUrl: true,
          courseId: true,
          course: {
            select: {
              title: true,
              category: true,
              contentType: true,
              seoKeywords: true,
            },
          },
        },
      }),
    ]);

    const effectiveMap = new Map<string, ReturnType<typeof resolveEffectiveContentType>>();
    const courses: SearchSnapshotCourse[] = dedupeAliasCourses(rawCourses).map((c) => {
      const episodeUrls = c.episodes.map((ep) => ep.videoUrl);
      const effectiveContentType = resolveEffectiveContentType({
        contentType: c.contentType,
        category: c.category,
        title: c.title,
        episodeUrls,
      });
      effectiveMap.set(c.id, effectiveContentType);
      return {
        id: canonicalCourseSlug(c.id),
        title: c.title,
        description: c.description,
        thumbnailUrl: c.thumbnailUrl,
        accessLevel: c.accessLevel,
        category: c.category,
        contentType: c.contentType,
        seoKeywords: c.seoKeywords,
        metaTitle: c.metaTitle,
        metaDescription: c.metaDescription,
        imageAlt: c.imageAlt,
        views: c.views,
        episodeCount: c._count.episodes,
        episodeUrls: episodeUrls.filter((u): u is string => Boolean(u)),
        effectiveContentType,
      };
    });

    const episodes: SearchSnapshotEpisode[] = rawEpisodes.map((e) => ({
      id: e.id,
      title: e.title,
      description: e.description,
      thumbnailUrl: e.thumbnailUrl,
      videoUrl: e.videoUrl,
      audioUrl: e.audioUrl,
      courseId: canonicalCourseSlug(e.courseId),
      courseTitle: e.course?.title || '',
      courseCategory: e.course?.category || '',
      courseContentType: e.course?.contentType || 'VIDEO',
      courseEffectiveContentType: effectiveMap.get(e.courseId) || 'VIDEO',
      courseSeoKeywords: e.course?.seoKeywords || null,
    }));

    const topicCategories = extractTopicCategoriesWithCounts(courses).map((c) => c.name);
    const snap = {
      courses,
      episodes,
      topicCategories,
      expiresAt: Date.now() + SNAPSHOT_TTL_MS,
    };
    cachedSnapshot = snap;
    return snap;
  })()
    .catch((err) => {
      if (cachedSnapshot) return cachedSnapshot;
      throw err;
    })
    .finally(() => {
      pendingSnapshotPromise = null;
    });

  return pendingSnapshotPromise;
}

async function expandWithGeminiCached(cleanQuery: string): Promise<string[]> {
  if (!cleanQuery || cleanQuery.length < 2) return [];
  const cacheKey = cleanQuery.toLowerCase();
  const cached = geminiTranslationCache.get(cacheKey);
  if (cached) return cached;

  try {
    let apiKey = process.env.GEMINI_API_KEY || '';
    if (!apiKey) {
      const setting = await prisma.systemSetting.findUnique({ where: { key: 'GEMINI_API_KEY' } });
      apiKey = setting?.value || '';
    }
    if (!apiKey) return [];

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 900);
    try {
      const prompt = `Translate/transliterate this Vyoma Sanskrit OTT catalog search query ("${cleanQuery}") from Sanskrit, Kannada, Tamil, Telugu, Hindi, Malayalam, Marathi, Bengali, Gujarati, or another global language into up to 5 concise English & Romanized Sanskrit search keywords (comma-separated, no explanation).`;
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${apiKey}`,
        {
          method: 'POST',
          signal: controller.signal,
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ role: 'user', parts: [{ text: prompt }] }],
            generationConfig: { temperature: 0.1, maxOutputTokens: 60 },
          }),
        }
      );
      if (!res.ok) return [];
      const data = await res.json();
      const rawText: string = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
      const keywords = rawText
        .split(/[,;\n]+/)
        .map((s) => s.trim().toLowerCase())
        .filter((s) => s.length >= 2 && s.length <= 40)
        .slice(0, 6);

      if (geminiTranslationCache.size > 250) {
        geminiTranslationCache.clear();
      }
      geminiTranslationCache.set(cacheKey, keywords);
      return keywords;
    } finally {
      clearTimeout(timeout);
    }
  } catch {
    return [];
  }
}

export async function executeInstantCatalogSearch(params: {
  query: string;
  category?: string;
  topicCategory?: string;
  language?: string;
  contentSearch?: boolean;
}) {
  const cleanQuery = (params.query || '').trim();
  const hasNonAscii = /[^\x00-\x7F]/.test(cleanQuery);

  const snapshot = await getCatalogSearchSnapshot();
  const rankDeps = {
    resolveEffectiveContentType,
    matchesTopicCategory,
    matchesLanguageFilter,
    scoreMultilingualDocument,
    expandMultilingualQueryTerms,
    decodeHtmlEntities,
    splitCategoryList,
    escapeRegex,
  };

  let result = rankAndFilterCatalogSnapshot(
    snapshot,
    {
      query: cleanQuery,
      category: params.category || 'All',
      topicCategory: params.topicCategory || 'All',
      language: params.language || 'All',
      contentSearch: Boolean(params.contentSearch),
    },
    rankDeps
  );

  // Only invoke Gemini synonym translation when query uses non-ASCII script and local phonetic expansion returned 0 hits
  if (result.hits.length === 0 && hasNonAscii && cleanQuery.length >= 2) {
    const aiSynonyms = await expandWithGeminiCached(cleanQuery);
    if (aiSynonyms.length > 0) {
      result = rankAndFilterCatalogSnapshot(
        snapshot,
        {
          query: cleanQuery,
          category: params.category || 'All',
          topicCategory: params.topicCategory || 'All',
          language: params.language || 'All',
          contentSearch: Boolean(params.contentSearch),
          aiSynonyms,
        },
        rankDeps
      );
    }
  }

  return {
    ...result,
    categories: snapshot.topicCategories,
  };
}
