import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveEffectiveContentType } from '../src/lib/content-classification.ts';
import { cleanMediaUrl, detectMediaKind } from '../src/lib/media-kind.ts';
import { isEbookContent, isInteractiveGame } from '../src/lib/mediaTypes.ts';
import {
  getAssessmentGateCopy,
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

  assert.match(getAssessmentGateCopy('EBOOK').lockDescription, /reading this e-book/i);
  assert.equal(getAssessmentGateCopy('EBOOK').lockActionLabel, 'COMPLETE READING TO UNLOCK');
  assert.match(getAssessmentGateCopy('GAME').lockDescription, /game activity/i);
  assert.equal(getAssessmentGateCopy('GAME').lockActionLabel, 'COMPLETE ACTIVITY TO UNLOCK');
  assert.match(getAssessmentGateCopy('AUDIO').lockDescription, /audio lesson/i);
  assert.equal(getAssessmentGateCopy('AUDIO').lockActionLabel, 'LISTEN FULLY TO UNLOCK');
  assert.match(getAssessmentGateCopy('VIDEO').lockDescription, /watching entire video/i);
});
