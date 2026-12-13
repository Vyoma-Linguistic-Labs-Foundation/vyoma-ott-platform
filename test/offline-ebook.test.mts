import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  isPdfMediaUrl,
  isNonDownloadableMedia,
  detectOfflineMediaKind,
  resolveOfflineMimeType,
} from '../src/lib/mediaTypes.ts';

test('isPdfMediaUrl detects plain and signed PDF E-Book URLs', () => {
  assert.equal(isPdfMediaUrl('https://cdn.example.com/ebooks/subhashita-notes.pdf'), true);
  assert.equal(
    isPdfMediaUrl(
      'https://d12345.cloudfront.net/books/Gita%20Guide.PDF?Expires=1799999999&Signature=abc&Key-Pair-Id=K1#page=2'
    ),
    true
  );
  assert.equal(isPdfMediaUrl('https://cdn.example.com/videos/lesson-1.mp4'), false);
  assert.equal(isPdfMediaUrl('https://cdn.example.com/flipbook/index.html'), false);
  assert.equal(isPdfMediaUrl(null), false);
});

test('isNonDownloadableMedia permits PDF E-Books while blocking flipbooks, games, and embeds', () => {
  assert.equal(
    isNonDownloadableMedia(
      'https://d12345.cloudfront.net/ebooks/ramayana.pdf?Expires=1799999999&Signature=xyz&Key-Pair-Id=K1'
    ),
    false
  );
  assert.equal(isNonDownloadableMedia('https://cdn.example.com/flipbook/book.html'), true);
  assert.equal(isNonDownloadableMedia('https://cdn.example.com/flipbook/book.html?page=1'), true);
  assert.equal(isNonDownloadableMedia('https://cdn.example.com/games/quiz/story_html5.html'), true);
  assert.equal(isNonDownloadableMedia('https://youtube.com/watch?v=123'), true);
  assert.equal(isNonDownloadableMedia('https://vimeo.com/123456'), true);
  assert.equal(isNonDownloadableMedia('<iframe src="https://example.com"></iframe>'), true);
});

test('detectOfflineMediaKind distinguishes pdf, audio, and video by URL and MIME hint', () => {
  assert.equal(detectOfflineMediaKind('https://cdn.example.com/books/notes.pdf'), 'pdf');
  assert.equal(detectOfflineMediaKind('https://cdn.example.com/download/item', 'application/pdf'), 'pdf');
  assert.equal(detectOfflineMediaKind('https://cdn.example.com/audio/chant.mp3'), 'audio');
  assert.equal(detectOfflineMediaKind('https://cdn.example.com/audio/chant.m4a'), 'audio');
  assert.equal(detectOfflineMediaKind('https://cdn.example.com/stream/item', 'audio/mpeg'), 'audio');
  assert.equal(detectOfflineMediaKind('https://cdn.example.com/video/lesson.mp4'), 'video');
});

test('resolveOfflineMimeType preserves application/pdf instead of forcing video/mp4', () => {
  assert.equal(
    resolveOfflineMimeType(
      'https://d12345.cloudfront.net/ebooks/upanishad.pdf?Expires=1799999999&Signature=abc&Key-Pair-Id=K1',
      'application/pdf; charset=binary'
    ),
    'application/pdf'
  );
  assert.equal(resolveOfflineMimeType('https://cdn.example.com/ebooks/primer.pdf', 'application/octet-stream'), 'application/pdf');
  assert.equal(resolveOfflineMimeType('https://cdn.example.com/audio/verse.mp3'), 'audio/mpeg');
  assert.equal(resolveOfflineMimeType('https://cdn.example.com/audio/verse.m4a'), 'audio/mp4');
  assert.equal(resolveOfflineMimeType('https://cdn.example.com/video/lecture.mp4'), 'video/mp4');
});
