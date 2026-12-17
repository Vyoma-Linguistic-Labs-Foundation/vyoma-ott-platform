import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveEffectiveContentType } from '../src/lib/content-classification.ts';
import { cleanMediaUrl, detectMediaKind } from '../src/lib/media-kind.ts';
import { isEbookContent, isInteractiveGame } from '../src/lib/mediaTypes.ts';
import {
  getWatchHeaderBadge,
  resolveWatchMediaKindWithDeps,
  shouldShowVideoBookmarks,
  supportsMediaTimestamps,
  type WatchMediaInput,
} from '../src/lib/watch-media-core.ts';

const deps = {
  resolveEffectiveContentType,
  cleanMediaUrl,
  detectMediaKind,
  isEbookContent,
  isInteractiveGame,
};

const resolveWatchMediaKind = (input: WatchMediaInput) =>
  resolveWatchMediaKindWithDeps(input, deps);

test('resolveWatchMediaKind identifies e-books (flipbooks & PDFs) even when stored in episode videoUrl', () => {
  assert.equal(
    resolveWatchMediaKind({
      videoUrl: 'https://cdn.example.com/flipbooks/Kishkindhakanda/index.html',
      contentType: 'VIDEO',
      category: 'Ramayana-E-book',
      title: 'Srimad-Valmiki-Ramayanam Kishkindhakandah',
    }),
    'EBOOK'
  );
  assert.equal(
    resolveWatchMediaKind({
      videoUrl: 'https://cdn.example.com/docs/lesson1.pdf',
      contentType: 'PROGRAM',
      category: 'Sanskrit',
    }),
    'EBOOK'
  );
  assert.equal(
    resolveWatchMediaKind({
      videoUrl: '',
      contentType: 'EBOOK',
      category: 'E-Books',
    }),
    'EBOOK'
  );
});

test('resolveWatchMediaKind identifies interactive games, audio/podcasts, and video modules cleanly', () => {
  assert.equal(
    resolveWatchMediaKind({
      videoUrl: 'https://cdn.example.com/games/parvatarohana/story_html5.html',
      contentType: 'VIDEO',
      category: 'Games & Activities',
    }),
    'GAME'
  );
  assert.equal(
    resolveWatchMediaKind({
      audioUrl: 'https://cdn.example.com/podcast/ep1.mp3',
      contentType: 'PODCAST',
      category: 'Podcast',
    }),
    'AUDIO'
  );
  assert.equal(
    resolveWatchMediaKind({
      videoUrl: 'https://cdn.example.com/audiobooks/story/ep1.mp3',
      contentType: 'AUDIOBOOK',
      category: 'Audiobooks',
    }),
    'AUDIO'
  );
  assert.equal(
    resolveWatchMediaKind({
      videoUrl: 'https://cdn.example.com/classes/video1.mp4',
      contentType: 'VIDEO',
      category: 'Courses',
    }),
    'VIDEO'
  );
  assert.equal(
    resolveWatchMediaKind({
      videoUrl: 'https://www.youtube.com/watch?v=abc123',
      contentType: 'EBOOK',
      category: 'E-books',
    }),
    'VIDEO'
  );
});

test('Video Bookmarks tab shows ONLY for video modules, while non-video copy adapts logically', () => {
  assert.equal(shouldShowVideoBookmarks('VIDEO'), true);
  assert.equal(shouldShowVideoBookmarks('EBOOK'), false);
  assert.equal(shouldShowVideoBookmarks('GAME'), false);
  assert.equal(shouldShowVideoBookmarks('AUDIO'), false);

  assert.equal(supportsMediaTimestamps('VIDEO'), true);
  assert.equal(supportsMediaTimestamps('AUDIO'), true);
  assert.equal(supportsMediaTimestamps('EBOOK'), false);
  assert.equal(supportsMediaTimestamps('GAME'), false);

  assert.equal(getWatchHeaderBadge('EBOOK'), 'NOW READING');
  assert.equal(getWatchHeaderBadge('VIDEO'), 'NOW PLAYING');
  assert.equal(getWatchHeaderBadge('GAME'), 'NOW PLAYING');

});

test('an HTML read-along book inside an Audiobook course is a book, not a game', () => {
  const url = 'https://media.example.com/Audiobook/Panchatantra_Story/The_Donkey_Story/TheDonekyStoryOutput/index.html';
  assert.equal(isInteractiveGame(url, 'AUDIOBOOK', 'Audiobooks, Kids, Stories & Subhashitas'), false);
  assert.equal(isEbookContent(url, 'AUDIOBOOK', 'Audiobooks, Kids, Stories & Subhashitas'), true);
  assert.equal(resolveWatchMediaKind({ videoUrl: url, contentType: 'AUDIOBOOK', category: 'Audiobooks, Kids, Stories & Subhashitas' }), 'EBOOK');
});

test('Storyline games stay games even inside a book-like course', () => {
  const url = 'https://media.example.com/sanskrit-games/Maths/Snake and Ladder/story_html5.html';
  assert.equal(isInteractiveGame(url, 'AUDIOBOOK', 'Kids'), true);
  assert.equal(isInteractiveGame('https://media.example.com/activities/quiz/index.html', 'GAME', 'Games & Activities'), true);
  assert.equal(isInteractiveGame('https://media.example.com/activities/quiz/index.html', 'PROGRAM', 'Language Learning'), true);
});

test('flipbook saved as an <iframe> embed in an Audiobook course is a book, not a game', () => {
  const snippet = '<iframe\n  src="https://media.example.com/Audiobook/Panchatantra_Story/The_Donkey_Story/Output/index.html" width="100%"></iframe>';
  assert.equal(isInteractiveGame(snippet, 'AUDIOBOOK', 'Audiobooks, Kids, Stories & Subhashitas'), false);
  assert.equal(isEbookContent(snippet, 'AUDIOBOOK', 'Audiobooks, Kids, Stories & Subhashitas'), true);
  // embeds in video courses are unchanged
  assert.equal(isInteractiveGame('<iframe src="https://example.com/widget.html"></iframe>', 'VIDEO', 'Videos'), true);
});
