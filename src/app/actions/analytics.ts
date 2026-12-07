"use server";
import prisma from '@/lib/prisma';
import { getMeilisearchClient } from '@/lib/meilisearch';
import { cookies } from 'next/headers';
import { getCurrentUser } from '@/lib/auth';
import {
  decodeHtmlEntities,
  escapeRegex,
  expandMultilingualQueryTerms,
  matchesLanguageFilter,
  matchesMultilingualQuery,
  resolveSearchFilterSpec,
  splitCategoryList,
} from '@/lib/multilingual-search';

const geminiTranslationCache = new Map<string, string[]>();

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
  try {
    const courses = await prisma.course.findMany({
      select: { category: true },
    });
    const unique = new Map<string, string>();
    for (const c of courses) {
      for (const item of splitCategoryList(c.category)) {
        const lower = item.toLowerCase();
        if (!unique.has(lower)) {
          unique.set(lower, item);
        }
      }
    }
    return Array.from(unique.values()).sort((a, b) => a.localeCompare(b));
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

    // 1. Try Meilisearch query first if configured & enabled (skip strict Meilisearch if cross-script translation needs full DB phonetic pass and yields 0)
    const meiliClient = await getMeilisearchClient();
    if (meiliClient && !hasLanguageFilter) {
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
          limit: contentSearch ? 24 : 16,
          attributesToHighlight: ['title', 'description'],
          highlightPreTag: '<mark>',
          highlightPostTag: '</mark>',
        };

        if (filterClauses.length > 0) {
          searchOptions.filter = filterClauses.join(' AND ');
        }

        // Try phonetic query when non-ASCII script is entered
        const meiliQuery = hasNonAscii && expanded.phoneticTerms.length > 0
          ? expanded.phoneticTerms[0]
          : cleanQuery;

        const searchResult = await index.search(meiliQuery || '', searchOptions);

        if (searchResult.hits && searchResult.hits.length > 0) {
          const hits = searchResult.hits.map((hit: any) => {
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

            return {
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
          });
          return {
            hits,
            engine: 'meilisearch',
            detectedLanguage: expanded.detectedLanguageCode,
          };
        }
      } catch (meiliError) {
        console.error("Meilisearch Search Failure, falling back to database query:", meiliError);
      }
    }

    // 2. POSTGRES DATABASE SEARCH WITH CATEGORY, CONTENT-TYPE & MULTILINGUAL MATCHING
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
      if (clauses.length === 0) return undefined;
      return clauses.length === 1 ? clauses[0] : { AND: clauses };
    };

    const courseFilterWhere = buildCourseFilterWhere();

    // Load courses matching structural filter (or all courses if no filter, catalog size is small/moderate so multilingual phonetic matching is comprehensive & 100% accurate)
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
      },
    });

    const filteredCourses = candidateCourses.filter((c) => {
      const textFields = [
        c.title,
        c.description,
        c.category,
        c.contentType,
        ...(contentSearch ? [c.seoKeywords, c.metaTitle, c.metaDescription, c.imageAlt] : [c.seoKeywords]),
      ];

      if (hasLanguageFilter && !matchesLanguageFilter(textFields, filterLanguage)) {
        return false;
      }

      if (!cleanQuery) return true;
      if (matchesMultilingualQuery(textFields, cleanQuery)) return true;
      return aiSynonyms.some((syn) =>
        textFields.some((f) => decodeHtmlEntities(f).toLowerCase().includes(syn))
      );
    });

    // Episode lookup when text query or deep content search is active
    let matchedEpisodes: Array<{
      id: string;
      title: string;
      description: string | null;
      thumbnailUrl: string | null;
      videoUrl: string | null;
      audioUrl: string | null;
      courseId: string;
      course: { title: string; category: string | null; contentType: string };
    }> = [];

    if (cleanQuery.length >= 2) {
      const episodeFilterWhere: any = courseFilterWhere ? { course: courseFilterWhere } : undefined;
      const candidateEpisodes = await prisma.episode.findMany({
        where: episodeFilterWhere,
        take: contentSearch ? 400 : 180,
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
            select: { title: true, category: true, contentType: true },
          },
        },
      });

      matchedEpisodes = candidateEpisodes
        .filter((e) => {
          const epFields = [
            e.title,
            e.description,
            e.course?.title,
            e.course?.category,
            e.course?.contentType,
          ];
          if (hasLanguageFilter && !matchesLanguageFilter(epFields, filterLanguage)) {
            return false;
          }
          if (matchesMultilingualQuery(epFields, cleanQuery)) return true;
          return aiSynonyms.some((syn) =>
            epFields.some((f) => decodeHtmlEntities(f).toLowerCase().includes(syn))
          );
        })
        .slice(0, contentSearch ? 12 : 6);
    }

    const courseLimit = contentSearch ? 24 : 16;
    const normalizedCourses = filteredCourses.slice(0, courseLimit).map((c) => {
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
    });

    const normalizedEpisodes = matchedEpisodes.map((e) => {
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
      hits: [...normalizedCourses, ...normalizedEpisodes],
      totalMatches: filteredCourses.length + matchedEpisodes.length,
      engine: 'postgres-multilingual',
      detectedLanguage: expanded.detectedLanguageCode,
    };

  } catch (error) {
    console.error("Deep Search Action Error:", error);
    return { hits: [], engine: 'postgres-multilingual', detectedLanguage: null };
  }
}

export async function getTrendingNow() {
  try {
    return await prisma.course.findMany({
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
  } catch (error) {
    console.error("Database connection error in getTrendingNow:", error);
    return [];
  }
}

export async function getFeaturedSlider() {
  try {
    const featured = await prisma.course.findMany({
      where: { featuredInSlider: true },
      orderBy: { createdAt: 'desc' },
      take: 8,
      select: {
        id: true,
        title: true,
        description: true,
        thumbnailUrl: true,
        accessLevel: true,
        category: true,
        contentType: true
      }
    });
    
    if (featured.length > 0) return featured;
    
    // Resilient fallback if no explicit flags set yet
    return await prisma.course.findMany({
      orderBy: { views: 'desc' },
      take: 5,
      select: {
        id: true,
        title: true,
        description: true,
        thumbnailUrl: true,
        accessLevel: true,
        category: true,
        contentType: true
      }
    });
  } catch (error) {
    console.error("Database connection error in getFeaturedSlider:", error);
    return [];
  }
}
