// "/genre/<media type>" goes to the media page, real genres stay genres.  Run: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resolveCategoryLanding } from '../src/lib/seo-categories.ts';
import { mediaTypePathForSlug } from '../src/lib/media-type-paths.ts';

test('media types open their media page, not a genre', () => {
  const cases: Record<string, string> = {
    Video: '/video', videos: '/video', Ebook: '/ebook', 'E-books': '/ebook', 'E-book': '/ebook',
    Audiobook: '/audiobook', Audiobooks: '/audiobook', Podcast: '/podcast', Podcasts: '/podcast',
    Game: '/game', Games: '/game', Program: '/program', 'Learning Programs': '/program', 'Learning%20Programs': '/program',
  };
  for (const [slug, path] of Object.entries(cases)) assert.equal(mediaTypePathForSlug(slug), path, slug);
});

test('real genres are unchanged', () => {
  for (const slug of ['world-of-chants', 'literature', 'games-activities', 'Game-based Learning', 'bhajans']) {
    assert.equal(mediaTypePathForSlug(slug), null, slug);
  }
  assert.equal(resolveCategoryLanding('world-of-chants').config?.slug, 'world-of-chants');
  assert.equal(resolveCategoryLanding('literature').config?.slug, 'literature');
  assert.equal(resolveCategoryLanding('game-based-learning').config?.slug, 'game-based-learning');
  assert.equal(resolveCategoryLanding('gblgame-based-learning').config?.slug, 'game-based-learning');
  assert.equal(resolveCategoryLanding('game-based-learning').config?.contentTypes, undefined);
  assert.notEqual(resolveCategoryLanding('video').config?.slug, 'world-of-chants'); // the old wrong alias
  assert.notEqual(resolveCategoryLanding('ebook').config?.slug, 'literature');
});
