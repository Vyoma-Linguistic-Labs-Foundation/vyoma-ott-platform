import assert from 'node:assert/strict';
import test from 'node:test';
import { resolveEffectiveContentType } from '../src/lib/content-classification.ts';
import {
  decodeHtmlEntities,
  escapeRegex,
  expandMultilingualQueryTerms,
  matchesLanguageFilter,
  matchesTopicCategory,
  scoreMultilingualDocument,
  splitCategoryList,
} from '../src/lib/multilingual-search.ts';
import {
  rankAndFilterCatalogSnapshot,
  type SearchSnapshotCourse,
  type SearchSnapshotEpisode,
} from '../src/lib/catalog-search-ranker.ts';

const deps = {
  resolveEffectiveContentType,
  matchesTopicCategory,
  matchesLanguageFilter,
  scoreMultilingualDocument,
  expandMultilingualQueryTerms,
  decodeHtmlEntities,
  splitCategoryList,
  escapeRegex,
};

const sampleCourses: SearchSnapshotCourse[] = [
  {
    id: 'c-ebook-1',
    title: 'Srimad-Valmiki-Ramayanam Balakandah (E-book)',
    description: 'Flipbook reader of Valmiki Ramayana Balakanda in Devanagari & IAST.',
    thumbnailUrl: null,
    accessLevel: 'PLATINUM',
    category: 'E-books, Evergreen Epics & Puranas, Roots of Dharma',
    contentType: 'EBOOK',
    seoKeywords: 'ramayana ebook sanskrit',
    metaTitle: null,
    metaDescription: null,
    imageAlt: null,
    views: 500,
    episodeCount: 1,
    episodeUrls: ['https://digitalsanskrit.b-cdn.net/Flipbooks/Main/Balakandah/index.html'],
    effectiveContentType: 'EBOOK',
  },
  {
    id: 'c-video-1',
    title: 'English Discourse on Ayodhyakanda of Srimad-Valmiki-Ramayana',
    description: 'Detailed video lectures on Valmiki Ramayana.',
    thumbnailUrl: null,
    accessLevel: 'FREE',
    category: 'Ramayana-English-Upanyasa-Video, Evergreen Epics & Puranas',
    contentType: 'VIDEO',
    seoKeywords: 'ramayana video discourse',
    metaTitle: null,
    metaDescription: null,
    imageAlt: null,
    views: 400,
    episodeCount: 23,
    episodeUrls: ['https://digitalsanskrit.b-cdn.net/Videos/Ayodhyakanda/Day3.mp4'],
    effectiveContentType: 'VIDEO',
  },
  {
    id: 'c-game-1',
    title: 'पर्वतारोहणम् । Climb the summit',
    description: 'Interactive Sanskrit vocabulary challenge.',
    thumbnailUrl: null,
    accessLevel: 'PLATINUM',
    category: 'Games & Activities',
    contentType: 'GAME',
    seoKeywords: 'sanskrit game climb summit',
    metaTitle: null,
    metaDescription: null,
    imageAlt: null,
    views: 300,
    episodeCount: 1,
    episodeUrls: ['https://vyomalabs-lms.b-cdn.net/voc2/story_html5.html'],
    effectiveContentType: 'GAME',
  },
  {
    id: 'c-podcast-1',
    title: 'Ramacharit Manasa - Gayan (Audio)',
    description: 'Melodious Hindi devotional recitation audio series.',
    thumbnailUrl: null,
    accessLevel: 'GOLD',
    category: 'Bhakti Bhava Lahari, Podcast, World of Chants',
    contentType: 'PODCAST',
    seoKeywords: 'hindi ramayana katha audio',
    metaTitle: null,
    metaDescription: null,
    imageAlt: null,
    views: 250,
    episodeCount: 95,
    episodeUrls: [],
    effectiveContentType: 'PODCAST',
  },
  {
    id: 'c-audiobook-1',
    title: 'Panchatantra - Story 1 - Talkative donkey',
    description: 'Audiobook story for kids.',
    thumbnailUrl: null,
    accessLevel: 'FREE',
    category: 'Audiobooks, Kids, Stories & Subhashitas',
    contentType: 'AUDIOBOOK',
    seoKeywords: 'panchatantra audiobook katha',
    metaTitle: null,
    metaDescription: null,
    imageAlt: null,
    views: 180,
    episodeCount: 1,
    episodeUrls: ['https://digitalsanskrit.b-cdn.net/Audiobook/Story1/index.html'],
    effectiveContentType: 'AUDIOBOOK',
  },
];

const sampleEpisodes: SearchSnapshotEpisode[] = [];

test('Selecting format pills without text query accurately returns matching catalog items', () => {
  const ebooks = rankAndFilterCatalogSnapshot(
    { courses: sampleCourses, episodes: sampleEpisodes },
    { query: '', category: 'Ebooks', topicCategory: 'All', language: 'All', contentSearch: false },
    deps
  );
  assert.equal(ebooks.totalMatches, 1);
  assert.equal(ebooks.hits[0].id, 'c-ebook-1');

  const videos = rankAndFilterCatalogSnapshot(
    { courses: sampleCourses, episodes: sampleEpisodes },
    { query: '', category: 'Videos', topicCategory: 'All', language: 'All', contentSearch: false },
    deps
  );
  assert.equal(videos.totalMatches, 1);
  assert.equal(videos.hits[0].id, 'c-video-1');

  const audios = rankAndFilterCatalogSnapshot(
    { courses: sampleCourses, episodes: sampleEpisodes },
    { query: '', category: 'Audios', topicCategory: 'All', language: 'All', contentSearch: false },
    deps
  );
  assert.equal(audios.totalMatches, 2);

  const games = rankAndFilterCatalogSnapshot(
    { courses: sampleCourses, episodes: sampleEpisodes },
    { query: '', category: 'Games', topicCategory: 'All', language: 'All', contentSearch: false },
    deps
  );
  assert.equal(games.totalMatches, 1);
  assert.equal(games.hits[0].id, 'c-game-1');
});

test('Multilingual script and short 2-char prefixes find matching items cleanly across formats', () => {
  const kn = rankAndFilterCatalogSnapshot(
    { courses: sampleCourses, episodes: sampleEpisodes },
    { query: 'ರಾಮಾಯಣ', category: 'All', topicCategory: 'All', language: 'All', contentSearch: false },
    deps
  );
  assert.ok(kn.totalMatches >= 2);

  const shortPrefix = rankAndFilterCatalogSnapshot(
    { courses: sampleCourses, episodes: sampleEpisodes },
    { query: 'ra', category: 'Ebooks', topicCategory: 'All', language: 'All', contentSearch: false },
    deps
  );
  assert.equal(shortPrefix.totalMatches, 1);
  assert.equal(shortPrefix.hits[0].id, 'c-ebook-1');
});
