"use server";
import prisma from '@/lib/prisma';
import { getMeilisearchClient } from '@/lib/meilisearch';
import { cookies } from 'next/headers';
import { getCurrentUser } from '@/lib/auth';
import { realDescription } from '@/lib/course-text';
import {
  decodeHtmlEntities,
  escapeRegex,
  expandMultilingualQueryTerms,
  extractTopicCategoriesWithCounts,
  matchesLanguageFilter,
  resolveSearchFilterSpec,
  scoreMultilingualDocument,
  splitCategoryList,
} from '@/lib/multilingual-search';

const geminiTranslationCache = new Map<string, string[]>();
const HOME_CATALOG_CACHE_TTL_MS = 60 * 1000;
let cachedSearchCategories: { data: string[]; expiresAt: number } | null = null;
let cachedTrendingNow: { data: any[]; expiresAt: number } | null = null;
let cachedFeaturedSlider: { data: any[]; expiresAt: number } | null = null;

export async function invalidateCourseCatalogCaches() {
  cachedSearchCategories = null;
  cachedTrendingNow = null;
  cachedFeaturedSlider = null;
}

async function expandWithGeminiIfConfigured(cleanQuery: string): Promise<string[]> {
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
    const timeout = setTimeout(() => controller.abort(), 1400);

    try {
      const prompt = `Translate/transliterate this Vyoma Sanskrit OTT catalog search query ("${cleanQuery}") from Sanskrit, Kannada, Tamil, Telugu, Hindi, Malayalam, Marathi, Bengali, Gujarati, or another global language into up to 5 concise English & Romanized Sanskrit search keywords (comma-separated, no explanation).`;
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${apiKey}`,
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

      if (geminiTranslationCache.size > 200) {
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

export async function getAvailableSearchCategories(): Promise<string[]> {
  const now = Date.now();
  if (cachedSearchCategories && cachedSearchCategories.expiresAt > now) {
    return cachedSearchCategories.data;
  }
  try {
    const courses = await prisma.course.findMany({
      where: { isPrivate: false },
      select: { category: true },
    });
    const data = extractTopicCategoriesWithCounts(courses).map((c) => c.name);
    cachedSearchCategories = { data, expiresAt: now + HOME_CATALOG_CACHE_TTL_MS };
    return data;
  } catch (err) {
    console.error('Failed loading search categories:', err);
    return cachedSearchCategories ? cachedSearchCategories.data : [];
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
  const cleanQuery = (query || '').trim();
  const hasCategoryFilter = Boolean(filterCategory && filterCategory !== 'All');
  const hasTopicFilter = Boolean(filterTopicCategory && filterTopicCategory !== 'All');
  const hasLanguageFilter = Boolean(filterLanguage && filterLanguage !== 'All');

  if (cleanQuery.length < 2 && !hasCategoryFilter && !hasTopicFilter && !hasLanguageFilter) {
    return { hits: [], totalMatches: 0, engine: 'postgres-multilingual', detectedLanguage: null };
  }

  try {
    // -- AI Intent Tracking: Save last search term to cookie --
    if (cleanQuery.length >= 2) {
      try {
        const cookieStore = await cookies();
        cookieStore.set({
          name: 'last_search_query',
          value: cleanQuery,
          path: '/',
          maxAge: 60 * 60 * 24 * 30 // 30 days
        });
      } catch (cookieError) {
        console.error("Failed to write search cookie:", cookieError);
      }

      // Save to user profile interests if logged in
      try {
        const user = await getCurrentUser();
        if (user) {
          const cleanKeyword = cleanQuery.toLowerCase();
          const existingInterests = user.interests ? user.interests.split(',').map(i => i.trim().toLowerCase()) : [];
          if (!existingInterests.includes(cleanKeyword)) {
            existingInterests.push(cleanKeyword);
            if (existingInterests.length > 8) {
              existingInterests.shift(); // Keep last 8 unique search terms
            }
            await prisma.user.update({
              where: { id: user.id },
              data: { interests: existingInterests.join(',') }
            });
          }
        }
      } catch (dbError) {
        console.error("Failed to append search to user interests:", dbError);
      }
    }

    const filterSpec = resolveSearchFilterSpec(filterCategory);
    const topicFilterSpec = resolveSearchFilterSpec(filterTopicCategory);
    const expanded = expandMultilingualQueryTerms(cleanQuery);
    const hasNonAscii = /[^\x00-\x7F]/.test(cleanQuery);
    const aiSynonyms =
      cleanQuery.length >= 2 && (hasNonAscii || hasLanguageFilter)
        ? await expandWithGeminiIfConfigured(cleanQuery)
        : [];
    const effectiveTerms = Array.from(new Set([...expanded.normalizedTerms, ...aiSynonyms]));

    const buildHighlightTerms = () =>
      Array.from(
        new Set(
          [cleanQuery, ...effectiveTerms]
            .map((t) => t.trim())
            .filter((t) => t.length >= 2)
        )
      ).slice(0, 10);

    const highlightTerms = buildHighlightTerms();
    const highlight = (text: string | null) => {
      const decoded = decodeHtmlEntities(text);
      if (!decoded) return '';
      if (highlightTerms.length === 0) return decoded;
      const pattern = highlightTerms.map(escapeRegex).join('|');
      try {
        const regex = new RegExp(`(${pattern})`, 'gi');
        return decoded.replace(regex, '<mark>$1</mark>');
      } catch {
        return decoded;
      }
    };

    // 1. Try Meilisearch query first if configured & enabled (skip strict Meilisearch if cross-script translation needs full DB phonetic pass)
    const meiliClient = await getMeilisearchClient();
    if (meiliClient && !hasLanguageFilter && cleanQuery.length >= 2 && !hasNonAscii) {
      try {
        const index = meiliClient.index('ott_content');

        const filterClauses: string[] = [];
        for (const spec of [filterSpec, topicFilterSpec]) {
          if (!spec) continue;
          const subClauses: string[] = [];
          for (const ct of spec.contentTypes) {
            subClauses.push(`contentType = '${ct.replace(/'/g, "\\'")}'`);
          }
          for (const cat of spec.categoryTerms) {
            subClauses.push(`categories = '${cat.replace(/'/g, "\\'")}'`);
          }
          if (subClauses.length > 0) {
            filterClauses.push(`(${subClauses.join(' OR ')})`);
          }
        }

        const searchOptions: any = {
          limit: contentSearch ? 24 : 18,
          attributesToHighlight: ['title', 'description'],
          highlightPreTag: '<mark>',
          highlightPostTag: '</mark>',
        };

        if (filterClauses.length > 0) {
          searchOptions.filter = filterClauses.join(' AND ');
        }

        const searchResult = await index.search(cleanQuery, searchOptions);

        if (searchResult.hits && searchResult.hits.length > 0) {
          const privateCourses = await prisma.course
            .findMany({ where: { isPrivate: true }, select: { id: true } })
            .catch(() => []);
          const privateCourseIds = new Set(privateCourses.map((c) => c.id));

          const visibleHits = searchResult.hits.filter((hit: any) => {
            const targetCourseId = hit.type === 'episode' ? hit.courseId : hit.dbId;
            return !targetCourseId || !privateCourseIds.has(targetCourseId);
          });

          if (visibleHits.length > 0) {
          const hits = visibleHits
            .map((hit: any) => {
              const isEpisode = hit.type === 'episode';
              let badge = 'MODULE';
              let badgeColor = '#aaa';

              if (isEpisode) {
                if (hit.hasVideo || !!hit.videoUrl) { badge = 'VIDEO'; badgeColor = '#e50914'; }
                else if (hit.hasAudio || !!hit.audioUrl) { badge = 'AUDIO'; badgeColor = '#1db954'; }
              } else {
                badge = (hit.contentType || hit.category || 'COURSE').toUpperCase();
                badgeColor = '#0055a5';
              }

              const formatted = hit._formatted || hit;
              const scored = scoreMultilingualDocument(
                {
                  title: hit.title,
                  description: hit.description,
                  category: hit.category,
                  contentType: hit.contentType,
                  seoKeywords: hit.seoKeywords,
                  secondaryTitle: hit.courseTitle,
                },
                cleanQuery,
                aiSynonyms
              );

              return {
                _score: scored.score + (isEpisode ? 0 : 25),
                id: hit.dbId,
                title: formatted.title,
                description: formatted.description || '',
                subTitle: isEpisode ? `In: ${hit.courseTitle || 'Course'}` : (hit.category || 'Course'),
                thumbnail: hit.thumbnailUrl || 'https://placehold.co/60x35',
                url: isEpisode ? `/watch/${hit.courseId}?ep=${hit.dbId}` : `/watch/${hit.dbId}`,
                badge,
                badgeColor,
                type: hit.type,
                contentType: hit.contentType || 'VIDEO',
              };
            })
            .sort((a: any, b: any) => b._score - a._score)
            .map(({ _score: _ignored, ...rest }: any) => rest);

          return {
            hits,
            totalMatches: hits.length,
            engine: 'meilisearch',
            detectedLanguage: expanded.detectedLanguageCode,
          };
          }
        }
      } catch (meiliError) {
        console.error("Meilisearch Search Failure, falling back to database query:", meiliError);
      }
    }

    // 2. POSTGRES DATABASE SEARCH WITH WEIGHTED RELEVANCE RANKING & MULTILINGUAL PRECISION
    const specToWhereClause = (spec: ReturnType<typeof resolveSearchFilterSpec>) => {
      if (!spec) return null;
      const orClauses: any[] = [];
      for (const ct of spec.contentTypes) {
        orClauses.push({ contentType: ct });
      }
      for (const cat of spec.categoryTerms) {
        orClauses.push({ category: { contains: cat, mode: 'insensitive' } });
      }
      return orClauses.length > 0 ? { OR: orClauses } : null;
    };

    const buildCourseFilterWhere = () => {
      const clauses = [specToWhereClause(filterSpec), specToWhereClause(topicFilterSpec)].filter(
        (c): c is { OR: any[] } => c !== null
      );
      if (clauses.length === 0) return { isPrivate: false };
      return { AND: [{ isPrivate: false }, ...clauses] };
    };

    const courseFilterWhere = buildCourseFilterWhere();

    const candidateCourses = await prisma.course.findMany({
      where: courseFilterWhere,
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
      },
    });

    interface ScoredCandidate {
      item: any;
      score: number;
      isStrict: boolean;
      matchedGroupCount: number;
      views: number;
    }

    const scoredCourses: ScoredCandidate[] = [];
    for (const c of candidateCourses) {
      const textFields = [
        c.title,
        c.description,
        c.category,
        c.contentType,
        c.seoKeywords,
        c.metaTitle,
        c.metaDescription,
        c.imageAlt,
      ];

      if (hasLanguageFilter && !matchesLanguageFilter(textFields, filterLanguage)) {
        continue;
      }

      if (!cleanQuery) {
        scoredCourses.push({ item: c, score: 100, isStrict: true, matchedGroupCount: 1, views: c.views || 0 });
        continue;
      }

      const scored = scoreMultilingualDocument(
        {
          title: c.title,
          category: c.category,
          contentType: c.contentType,
          seoKeywords: [c.seoKeywords, c.metaTitle, c.imageAlt].filter(Boolean).join(' '),
          description: [c.description, ...(contentSearch ? [c.metaDescription] : [])].filter(Boolean).join(' '),
        },
        cleanQuery,
        aiSynonyms
      );

      if (scored.score > 0) {
        scoredCourses.push({
          item: c,
          score: scored.score + 25, // prioritize course overview over individual episode when equally matched
          isStrict: scored.isStrictAllGroups,
          matchedGroupCount: scored.matchedGroupCount,
          views: c.views || 0,
        });
      }
    }

    const scoredEpisodes: ScoredCandidate[] = [];
    if (cleanQuery.length >= 2) {
      const episodeFilterWhere: any = { course: courseFilterWhere };
      const candidateEpisodes = await prisma.episode.findMany({
        where: episodeFilterWhere,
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
            select: { title: true, category: true, contentType: true, seoKeywords: true },
          },
        },
      });

      for (const e of candidateEpisodes) {
        const epFields = [
          e.title,
          e.description,
          e.course?.title,
          e.course?.category,
          e.course?.contentType,
          e.course?.seoKeywords,
        ];
        if (hasLanguageFilter && !matchesLanguageFilter(epFields, filterLanguage)) {
          continue;
        }

        const scored = scoreMultilingualDocument(
          {
            title: e.title,
            category: e.course?.category,
            contentType: e.course?.contentType,
            seoKeywords: e.course?.seoKeywords,
            secondaryTitle: e.course?.title,
            description: e.description,
          },
          cleanQuery,
          aiSynonyms
        );

        if (scored.score > 0) {
          scoredEpisodes.push({
            item: e,
            score: scored.score,
            isStrict: scored.isStrictAllGroups,
            matchedGroupCount: scored.matchedGroupCount,
            views: 0,
          });
        }
      }
    }

    const combinedCandidates = [...scoredCourses, ...scoredEpisodes];
    const strictHits = combinedCandidates.filter((x) => x.isStrict);
    const activePool =
      strictHits.length > 0
        ? strictHits
        : combinedCandidates.sort((a, b) => b.matchedGroupCount - a.matchedGroupCount || b.score - a.score);

    activePool.sort((a, b) => b.score - a.score || b.views - a.views);

    const totalLimit = contentSearch ? 28 : 20;
    const topResults = activePool.slice(0, totalLimit).map((entry) => {
      if ('accessLevel' in entry.item) {
        const c = entry.item;
        const primaryCat = splitCategoryList(c.category)[0] || c.contentType || 'COURSE';
        const typeLabel = c.contentType ? `${c.contentType}` : 'COURSE';
        const badge =
          c.contentType && primaryCat.toUpperCase() !== c.contentType
            ? `${typeLabel} • ${primaryCat.toUpperCase()}`
            : primaryCat.toUpperCase();

        return {
          id: c.id,
          title: highlight(c.title),
          description: highlight(c.description),
          subTitle: decodeHtmlEntities(c.category) || 'Course',
          thumbnail: c.thumbnailUrl || 'https://placehold.co/60x35',
          url: `/watch/${c.id}`,
          badge,
          badgeColor: '#0055a5',
          type: 'course',
          contentType: c.contentType,
        };
      }

      const e = entry.item;
      let badge = 'MODULE';
      let badgeColor = '#aaa';
      if (e.videoUrl) { badge = 'VIDEO'; badgeColor = '#e50914'; }
      else if (e.audioUrl) { badge = 'AUDIO'; badgeColor = '#1db954'; }

      return {
        id: e.id,
        title: highlight(e.title),
        description: highlight(e.description),
        subTitle: `In: ${decodeHtmlEntities(e.course?.title || 'Course')}`,
        thumbnail: e.thumbnailUrl || 'https://placehold.co/60x35',
        url: `/watch/${e.courseId}?ep=${e.id}`,
        badge,
        badgeColor,
        type: 'episode',
        contentType: e.course?.contentType || 'VIDEO',
      };
    });

    return {
      hits: topResults,
      totalMatches: activePool.length,
      engine: 'postgres-multilingual',
      detectedLanguage: expanded.detectedLanguageCode,
    };

  } catch (error) {
    console.error("Deep Search Action Error:", error);
    return { hits: [], engine: 'postgres-multilingual', detectedLanguage: null };
  }
}

export async function getTrendingNow() {
  const now = Date.now();
  if (cachedTrendingNow && cachedTrendingNow.expiresAt > now) {
    return cachedTrendingNow.data;
  }
  try {
    const data = await prisma.course.findMany({
      where: { isPrivate: false },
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
    const featured = await prisma.course.findMany({
      where: { isPrivate: false, featuredInSlider: true },
      orderBy: { createdAt: 'desc' },
      take: 8,
      select: {
        id: true,
        title: true,
        description: true,
        thumbnailUrl: true,
        imageAlt: true,
        accessLevel: true,
        category: true,
        contentType: true
      }
    });
    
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
      where: { isPrivate: false },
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
        contentType: true
      }
    }));
    cachedFeaturedSlider = { data: fallback, expiresAt: now + HOME_CATALOG_CACHE_TTL_MS };
    return fallback;
  } catch (error) {
    console.error("Database connection error in getFeaturedSlider:", error);
    return cachedFeaturedSlider ? cachedFeaturedSlider.data : [];
  }
}
