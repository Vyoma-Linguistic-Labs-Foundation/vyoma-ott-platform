import { Meilisearch } from 'meilisearch';
import prisma from '@/lib/prisma';
import { resolveEffectiveContentType } from '@/lib/content-classification';
import { EXCLUDE_MICRO_LEARNING_WHERE } from '@/lib/micro-learning';
import {
  canonicalizePhoneticLatin,
  decodeHtmlEntities,
  splitCategoryList,
} from '@/lib/multilingual-search';

export async function getMeilisearchSettings() {
  const settings = await prisma.systemSetting.findMany({
    where: {
      key: {
        in: [
          'MEILISEARCH_ENABLED',
          'MEILISEARCH_HOST',
          'MEILISEARCH_API_KEY'
        ]
      }
    }
  });

  const config = settings.reduce((acc, curr) => {
    acc[curr.key] = curr.value;
    return acc;
  }, {} as Record<string, string>);

  return {
    enabled: config['MEILISEARCH_ENABLED'] === 'true',
    host: config['MEILISEARCH_HOST'] || '',
    apiKey: config['MEILISEARCH_API_KEY'] || ''
  };
}

export async function getMeilisearchClient() {
  const settings = await getMeilisearchSettings();
  if (!settings.enabled || !settings.host) {
    return null;
  }
  
  try {
    return new Meilisearch({
      host: settings.host,
      apiKey: settings.apiKey,
    });
  } catch (error) {
    console.error('[Meilisearch Client Init Error]:', error);
    return null;
  }
}

export async function indexAllContent(clientInstance?: Meilisearch) {
  const client = clientInstance || (await getMeilisearchClient());
  if (!client) {
    throw new Error('Meilisearch client is not configured or disabled');
  }

  // 1. Fetch public data from DB (never index private courses or independent Micro Learning clips)
  const courses = await prisma.course.findMany({
    where: { isPrivate: false, ...EXCLUDE_MICRO_LEARNING_WHERE },
    select: {
      id: true,
      title: true,
      description: true,
      category: true,
      thumbnailUrl: true,
      accessLevel: true,
      contentType: true,
      seoKeywords: true,
      imageAlt: true,
      episodes: { select: { videoUrl: true }, orderBy: { order: 'asc' }, take: 3 },
    }
  });

  const episodes = await prisma.episode.findMany({
    where: { course: { isPrivate: false, ...EXCLUDE_MICRO_LEARNING_WHERE } },
    include: {
      course: {
        select: {
          title: true,
          category: true,
          contentType: true,
        }
      }
    }
  });

  // 2. Format to Meilisearch document structure
  // Document IDs in Meilisearch must be a string containing only alphanumeric characters, hyphens, and underscores.
  const cleanId = (id: string) => id.replace(/[^a-zA-Z0-9-_]/g, '');

  const effectiveByCourseId = new Map<string, string>();
  const courseDocs = courses.map(c => {
    const cleanCategory = decodeHtmlEntities(c.category || 'Course');
    const categories = splitCategoryList(c.category);
    const effectiveType = resolveEffectiveContentType({
      contentType: c.contentType,
      category: c.category,
      title: c.title,
      episodeUrls: c.episodes.map(ep => ep.videoUrl),
    });
    effectiveByCourseId.set(c.id, effectiveType);
    return {
      id: `course_${cleanId(c.id)}`,
      dbId: c.id,
      type: 'course',
      title: decodeHtmlEntities(c.title),
      description: decodeHtmlEntities(c.description || ''),
      category: cleanCategory,
      categories,
      seoKeywords: decodeHtmlEntities(c.seoKeywords || ''),
      phoneticSearchText: canonicalizePhoneticLatin(
        [c.title, c.description, cleanCategory, c.seoKeywords, c.imageAlt].filter(Boolean).join(' ')
      ),
      thumbnailUrl: c.thumbnailUrl || '',
      accessLevel: c.accessLevel,
      contentType: effectiveType,
    };
  });

  const episodeDocs = episodes.map(e => {
    const parentCategory = decodeHtmlEntities(e.course?.category || 'Episode');
    const categories = splitCategoryList(e.course?.category);
    const effectiveType = effectiveByCourseId.get(e.courseId) || e.course?.contentType || 'VIDEO';
    return {
      id: `episode_${cleanId(e.id)}`,
      dbId: e.id,
      type: 'episode',
      title: decodeHtmlEntities(e.title),
      description: decodeHtmlEntities(e.description || ''),
      category: parentCategory,
      categories,
      phoneticSearchText: canonicalizePhoneticLatin(
        [e.title, e.description, e.course?.title, parentCategory].filter(Boolean).join(' ')
      ),
      thumbnailUrl: e.thumbnailUrl || '',
      accessLevel: e.accessLevel,
      contentType: effectiveType,
      // Only whether media exists (for the search badge): media URLs stay out of the search index
      hasVideo: Boolean(e.videoUrl),
      hasAudio: Boolean(e.audioUrl),
      courseId: e.courseId,
      courseTitle: decodeHtmlEntities(e.course?.title || ''),
    };
  });

  const documents = [...courseDocs, ...episodeDocs];

  // 3. Send documents to Meilisearch
  const index = client.index('ott_content');
  
  // Set index search settings (like searchable attributes, filterable attributes, etc.)
  await index.updateSettings({
    searchableAttributes: [
      'title',
      'description',
      'category',
      'categories',
      'courseTitle',
      'seoKeywords',
      'phoneticSearchText',
    ],
    filterableAttributes: ['type', 'category', 'categories', 'accessLevel', 'contentType'],
    displayedAttributes: [
      'id',
      'dbId',
      'type',
      'title',
      'description',
      'category',
      'categories',
      'thumbnailUrl',
      'accessLevel',
      'contentType',
      'hasVideo',
      'hasAudio',
      'courseId',
      'courseTitle',
    ],
  });

  // Upload documents (replaces index if already present, or creates if not)
  const response = await index.addDocuments(documents, { primaryKey: 'id' });
  return response;
}
