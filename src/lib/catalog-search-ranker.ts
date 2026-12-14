import type { CanonicalContentType, ContentClassificationInput } from './content-classification';
import type { DocumentScoreInput, DocumentScoreResult } from './multilingual-search';

export interface SearchSnapshotCourse {
  id: string;
  title: string;
  description: string | null;
  thumbnailUrl: string | null;
  accessLevel: string;
  category: string | null;
  contentType: string;
  seoKeywords: string | null;
  metaTitle: string | null;
  metaDescription: string | null;
  imageAlt: string | null;
  views: number;
  episodeCount: number;
  episodeUrls: string[];
  effectiveContentType: CanonicalContentType;
}

export interface SearchSnapshotEpisode {
  id: string;
  title: string;
  description: string | null;
  thumbnailUrl: string | null;
  videoUrl: string | null;
  audioUrl: string | null;
  courseId: string;
  courseTitle: string;
  courseCategory: string;
  courseContentType: string;
  courseEffectiveContentType: CanonicalContentType;
  courseSeoKeywords: string | null;
}

export interface SearchRankerDeps {
  resolveEffectiveContentType: (input: ContentClassificationInput) => CanonicalContentType;
  matchesTopicCategory: (rawCategory: string | null | undefined, selected: string) => boolean;
  matchesLanguageFilter: (fields: Array<string | null | undefined>, languageCode: string | null | undefined) => boolean;
  scoreMultilingualDocument: (
    doc: DocumentScoreInput,
    query: string,
    extraTerms?: string[]
  ) => DocumentScoreResult;
  expandMultilingualQueryTerms: (query: string) => {
    rawQuery: string;
    normalizedTerms: string[];
    phoneticTerms: string[];
    detectedLanguageCode: string | null;
  };
  decodeHtmlEntities: (value: string | null | undefined) => string;
  splitCategoryList: (value: string | null | undefined) => string[];
  escapeRegex: (value: string) => string;
}

export function matchesSearchFormatPill(
  course: Pick<SearchSnapshotCourse, 'effectiveContentType' | 'category' | 'episodeCount'>,
  filterCategory: string
): boolean {
  const lower = (filterCategory || 'All').trim().toLowerCase();
  if (!lower || lower === 'all') return true;

  if (lower === 'ebooks' || lower === 'ebook' || lower === 'e-books' || lower === 'e-book') {
    return course.effectiveContentType === 'EBOOK';
  }
  if (lower === 'videos' || lower === 'video') {
    return course.effectiveContentType === 'VIDEO';
  }
  if (lower === 'audios' || lower === 'audio' || lower === 'audiobooks' || lower === 'audiobook') {
    return (
      course.effectiveContentType === 'AUDIOBOOK' ||
      course.effectiveContentType === 'PODCAST'
    );
  }
  if (lower === 'podcasts' || lower === 'podcast') {
    return course.effectiveContentType === 'PODCAST';
  }
  if (lower === 'games' || lower === 'game' || lower === 'games & activities') {
    return course.effectiveContentType === 'GAME';
  }
  if (lower === 'courses' || lower === 'course' || lower === 'programs' || lower === 'program') {
    const catLower = (course.category || '').toLowerCase();
    return (
      course.effectiveContentType === 'VIDEO' ||
      course.effectiveContentType === 'PROGRAM' ||
      course.episodeCount >= 3 ||
      catLower.includes('learning program') ||
      catLower.includes('language learning') ||
      catLower.includes('grammar simplified') ||
      catLower.includes('shaastra')
    );
  }

  return true;
}

export function rankAndFilterCatalogSnapshot(
  snapshot: { courses: SearchSnapshotCourse[]; episodes: SearchSnapshotEpisode[] },
  params: {
    query: string;
    category: string;
    topicCategory: string;
    language: string;
    contentSearch: boolean;
    aiSynonyms?: string[];
  },
  deps: SearchRankerDeps
) {
  const cleanQuery = (params.query || '').trim();
  const normalizedWordQuery = cleanQuery.replace(/[^\p{L}\p{M}\p{N}\s]+/gu, ' ').trim();
  const filterCategory = (params.category || 'All').trim() || 'All';
  const topicCategory = (params.topicCategory || 'All').trim() || 'All';
  const language = (params.language || 'All').trim() || 'All';
  const hasCategoryFilter = filterCategory.toLowerCase() !== 'all';
  const hasTopicFilter = topicCategory.toLowerCase() !== 'all';
  const hasLanguageFilter = language.toLowerCase() !== 'all';
  const aiSynonyms = params.aiSynonyms || [];

  if (normalizedWordQuery.length < 2 && !hasCategoryFilter && !hasTopicFilter && !hasLanguageFilter) {
    return {
      hits: [],
      totalMatches: 0,
      engine: 'instant-catalog',
      detectedLanguage: null as string | null,
    };
  }

  const expanded = deps.expandMultilingualQueryTerms(normalizedWordQuery || cleanQuery);
  const effectiveTerms = Array.from(new Set([...expanded.normalizedTerms, ...aiSynonyms]));
  const highlightTerms = Array.from(
    new Set(
      [normalizedWordQuery || cleanQuery, ...effectiveTerms]
        .map((t) => t.trim())
        .filter((t) => t.length >= 2)
    )
  ).slice(0, 10);

  const highlight = (text: string | null) => {
    const decoded = deps.decodeHtmlEntities(text);
    if (!decoded) return '';
    if (highlightTerms.length === 0 || normalizedWordQuery.length < 2) return decoded;
    const pattern = highlightTerms.map(deps.escapeRegex).join('|');
    try {
      const regex = new RegExp(`(${pattern})`, 'gi');
      return decoded.replace(regex, '<mark>$1</mark>');
    } catch {
      return decoded;
    }
  };

  interface ScoredCandidate {
    item: SearchSnapshotCourse | SearchSnapshotEpisode;
    isCourse: boolean;
    score: number;
    isStrict: boolean;
    matchedGroupCount: number;
    views: number;
  }

  const courseMap = new Map<string, SearchSnapshotCourse>();
  const scoredCourses: ScoredCandidate[] = [];

  for (const c of snapshot.courses) {
    if (!matchesSearchFormatPill(c, filterCategory)) continue;
    if (hasTopicFilter && !deps.matchesTopicCategory(c.category, topicCategory)) continue;

    const textFields = [
      c.title,
      c.description,
      c.category,
      c.effectiveContentType,
      c.seoKeywords,
      c.metaTitle,
      c.metaDescription,
      c.imageAlt,
    ];
    if (hasLanguageFilter && !deps.matchesLanguageFilter(textFields, language)) {
      continue;
    }

    courseMap.set(c.id, c);

    if (normalizedWordQuery.length < 2) {
      scoredCourses.push({
        item: c,
        isCourse: true,
        score: 100 + Math.min(50, Math.floor((c.views || 0) / 10)),
        isStrict: true,
        matchedGroupCount: 1,
        views: c.views || 0,
      });
      continue;
    }

    const scored = deps.scoreMultilingualDocument(
      {
        title: c.title,
        category: c.category,
        contentType: c.effectiveContentType,
        seoKeywords: [c.seoKeywords, c.metaTitle, c.imageAlt].filter(Boolean).join(' '),
        description: [c.description, ...(params.contentSearch ? [c.metaDescription] : [])]
          .filter(Boolean)
          .join(' '),
      },
      normalizedWordQuery,
      aiSynonyms
    );

    if (scored.score > 0) {
      scoredCourses.push({
        item: c,
        isCourse: true,
        score: scored.score + 25,
        isStrict: scored.isStrictAllGroups,
        matchedGroupCount: scored.matchedGroupCount,
        views: c.views || 0,
      });
    }
  }

  const scoredEpisodes: ScoredCandidate[] = [];
  if (normalizedWordQuery.length >= 2) {
    for (const e of snapshot.episodes) {
      const parentCourse = courseMap.get(e.courseId);
      if (!parentCourse) continue;

      const epFields = [
        e.title,
        e.description,
        e.courseTitle,
        e.courseCategory,
        e.courseEffectiveContentType,
        e.courseSeoKeywords,
      ];
      if (hasLanguageFilter && !deps.matchesLanguageFilter(epFields, language)) {
        continue;
      }

      const scored = deps.scoreMultilingualDocument(
        {
          title: e.title,
          category: e.courseCategory,
          contentType: e.courseEffectiveContentType,
          seoKeywords: e.courseSeoKeywords,
          secondaryTitle: e.courseTitle,
          description: e.description,
        },
        normalizedWordQuery,
        aiSynonyms
      );

      if (scored.score > 0) {
        scoredEpisodes.push({
          item: e,
          isCourse: false,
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
  const activePool = strictHits.length > 0 ? strictHits : combinedCandidates;

  activePool.sort(
    (a, b) =>
      b.matchedGroupCount - a.matchedGroupCount ||
      b.score - a.score ||
      b.views - a.views
  );

  // When browsing by format/category without a text query, show more items (up to 48)
  const limit = normalizedWordQuery.length < 2 ? 48 : params.contentSearch ? 32 : 24;
  const hits = activePool.slice(0, limit).map((entry) => {
    if (entry.isCourse) {
      const c = entry.item as SearchSnapshotCourse;
      const primaryCat = deps.splitCategoryList(c.category)[0] || c.effectiveContentType;
      const badge =
        primaryCat.toUpperCase() !== c.effectiveContentType
          ? `${c.effectiveContentType} • ${primaryCat.toUpperCase()}`
          : c.effectiveContentType;

      return {
        id: c.id,
        title: highlight(c.title),
        description: highlight(c.description),
        subTitle: deps.decodeHtmlEntities(c.category) || 'Course',
        thumbnail: c.thumbnailUrl || 'https://placehold.co/60x35',
        url: `/watch/${c.id}`,
        badge,
        badgeColor: '#0055a5',
        type: 'course',
        contentType: c.effectiveContentType,
      };
    }

    const e = entry.item as SearchSnapshotEpisode;
    let badge: string = e.courseEffectiveContentType;
    let badgeColor = '#aaa';
    if (e.videoUrl) {
      badge = e.courseEffectiveContentType === 'GAME' ? 'GAME' : 'VIDEO';
      badgeColor = '#e50914';
    } else if (e.audioUrl) {
      badge = 'AUDIO';
      badgeColor = '#1db954';
    }

    return {
      id: e.id,
      title: highlight(e.title),
      description: highlight(e.description),
      subTitle: `In: ${deps.decodeHtmlEntities(e.courseTitle || 'Course')}`,
      thumbnail: e.thumbnailUrl || 'https://placehold.co/60x35',
      url: `/watch/${e.courseId}?ep=${e.id}`,
      badge,
      badgeColor,
      type: 'episode',
      contentType: e.courseEffectiveContentType,
    };
  });

  return {
    hits,
    totalMatches: activePool.length,
    engine: 'instant-catalog',
    detectedLanguage: expanded.detectedLanguageCode,
  };
}
