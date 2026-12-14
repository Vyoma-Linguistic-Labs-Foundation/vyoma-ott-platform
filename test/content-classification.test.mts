import assert from 'node:assert/strict';
import test from 'node:test';
import {
  matchesExploreContentTypeFilter,
  resolveEffectiveContentType,
} from '../src/lib/content-classification.ts';

test('Storyline and Games & Activities items resolve as GAME even if contentType defaulted to VIDEO', () => {
  assert.equal(
    resolveEffectiveContentType({
      contentType: 'VIDEO',
      category: 'Games & Activities',
      title: 'पर्वतारोहणम् । Climb the summit',
      episodeUrls: ['<iframe src="https://vyomalabs-lms.b-cdn.net/voc2/g5%20-%20Storyline%20output/story_html5.html"></iframe>'],
    }),
    'GAME'
  );

  assert.equal(
    resolveEffectiveContentType({
      contentType: 'VIDEO',
      category: 'Game-based Learning, Kids, Stories & Subhashitas',
      title: "Starter's Kit to Indian Culture",
      episodeUrls: ['<iframe src="https://vyomalabs-lms.b-cdn.net/skic/7%20-%20Storyline%20output/story_html5.html"></iframe>'],
    }),
    'GAME'
  );

  assert.equal(
    resolveEffectiveContentType({
      contentType: 'VIDEO',
      category: 'Games & Activities, Language Learning, Grammar Simplified, Literature',
      title: 'स्वराः । Vowels',
      episodeUrls: [],
    }),
    'GAME'
  );
});

test('Flipbooks & E-books resolve as EBOOK even when contentType defaulted to VIDEO or category also mentions Games', () => {
  assert.equal(
    resolveEffectiveContentType({
      contentType: 'VIDEO',
      category: 'E-books, Shaastra Studies, Shastra Studies',
      title: 'Nigrahasthanas: Understanding the Foundations of Bharatiya Debating Techniques',
      episodeUrls: ['<iframe src="https://digitalsanskrit.b-cdn.net/Flipbooks/Main/Nigrahasthanam/index.html"></iframe>'],
    }),
    'EBOOK'
  );

  assert.equal(
    resolveEffectiveContentType({
      contentType: 'EBOOK',
      category: 'E-books, Games & Activities, Kids, Language Learning',
      title: 'Sanskrit Vocabulary Builder - (E-book)',
      episodeUrls: ['<iframe src="https://digitalsanskrit.b-cdn.net/Flipbooks/Main/Sanskrit_vocabulary_builder/output/index.html"></iframe>'],
    }),
    'EBOOK'
  );

  assert.equal(
    matchesExploreContentTypeFilter(
      {
        contentType: 'EBOOK',
        category: 'E-books, Games & Activities, Kids, Language Learning',
        title: 'Sanskrit Vocabulary Builder - (E-book)',
        episodeUrls: ['<iframe src="https://digitalsanskrit.b-cdn.net/Flipbooks/Main/Sanskrit_vocabulary_builder/output/index.html"></iframe>'],
      },
      'GAME'
    ),
    false
  );
});

test('MP4 video streams resolve as VIDEO even when misclassified as PODCAST', () => {
  assert.equal(
    resolveEffectiveContentType({
      contentType: 'PODCAST',
      category: 'Devotional, Vedanta, Video',
      title: 'Acharyaprashasti – Verses in praise of Sri Shankaracharya- (Video)',
      episodeUrls: ['https://digitalsanskrit.b-cdn.net/Videos/Acharyaprashasti_Videos/AP-Shlokas%201-5.mp4'],
    }),
    'VIDEO'
  );
});

test('AUDIOBOOK, PODCAST, and AUDIO aggregate filters match without cross-leakage', () => {
  const audiobook = {
    contentType: 'AUDIOBOOK',
    category: 'Audiobooks, Kids, Stories & Subhashitas',
    title: 'Panchatantra - Story 1',
    episodeUrls: ['<iframe src="https://digitalsanskrit.b-cdn.net/Audiobook/Story1/index.html"></iframe>'],
  };
  const podcast = {
    contentType: 'PODCAST',
    category: 'Bhakti Bhava Lahari, Podcast, World of Chants',
    title: 'Ramacharit Manasa - Gayan (Audio)',
    episodeUrls: [],
  };

  assert.equal(resolveEffectiveContentType(audiobook), 'AUDIOBOOK');
  assert.equal(resolveEffectiveContentType(podcast), 'PODCAST');
  assert.equal(matchesExploreContentTypeFilter(audiobook, 'AUDIO'), true);
  assert.equal(matchesExploreContentTypeFilter(podcast, 'AUDIO'), true);
  assert.equal(matchesExploreContentTypeFilter(audiobook, 'VIDEO'), false);
  assert.equal(matchesExploreContentTypeFilter(podcast, 'VIDEO'), false);
  assert.equal(matchesExploreContentTypeFilter(audiobook, 'PODCAST'), false);
});
