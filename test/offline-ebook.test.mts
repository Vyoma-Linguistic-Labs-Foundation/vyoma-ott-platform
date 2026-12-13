import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  isPdfMediaUrl,
  isEbookContent,
  isFlipbookHtmlUrl,
  isInteractiveGame,
  isNonDownloadableMedia,
  detectOfflineMediaKind,
  resolveOfflineMimeType,
} from '../src/lib/mediaTypes.ts';
import {
  resolveFlipbookPackageRoot,
  isUrlInsideFlipbookFolder,
  discoverFlipbookHtmlRefs,
  discoverCssAssetRefs,
  parseFlipbookConfigSignals,
} from '../src/lib/offline-ebook-utils.ts';

test('isPdfMediaUrl detects plain, iframe-wrapped, and signed PDF E-Book URLs', () => {
  assert.equal(isPdfMediaUrl('https://cdn.example.com/ebooks/subhashita-notes.pdf'), true);
  assert.equal(
    isPdfMediaUrl(
      '<iframe src="https://d12345.cloudfront.net/books/Gita%20Guide.PDF?Expires=1799999999&Signature=abc&Key-Pair-Id=K1#page=2"></iframe>'
    ),
    true
  );
  assert.equal(isPdfMediaUrl('https://cdn.example.com/videos/lesson-1.mp4'), false);
  assert.equal(isPdfMediaUrl('https://cdn.example.com/flipbook/index.html'), false);
  assert.equal(isPdfMediaUrl(null), false);
});

test('E-Book flipbooks are NOT classified as Interactive Games', () => {
  const flipUrl = 'https://d3a8qbwm8iliew.cloudfront.net/Flipbooks/Ramayana/index.html';
  const iframeFlipUrl = `<iframe src="${flipUrl}" allowfullscreen></iframe>`;

  assert.equal(isEbookContent(flipUrl, 'EBOOK', 'E-books'), true);
  assert.equal(isFlipbookHtmlUrl(flipUrl, 'EBOOK', 'E-books'), true);
  assert.equal(isInteractiveGame(flipUrl, 'EBOOK', 'E-books'), false);
  assert.equal(isInteractiveGame(iframeFlipUrl, 'EBOOK', 'E-books'), false);
  assert.equal(isInteractiveGame(flipUrl, null, null), false);

  // Storyline HTML5 games still stay classified as games
  const gameUrl = 'https://d3a8qbwm8iliew.cloudfront.net/games/verb-quiz/story_html5.html';
  assert.equal(isEbookContent(gameUrl, 'GAME', 'Games'), false);
  assert.equal(isInteractiveGame(gameUrl, 'GAME', 'Games'), true);
  assert.equal(isInteractiveGame(gameUrl, null, null), true);
});

test('isNonDownloadableMedia permits PDFs and Flipbook E-Books while blocking games and embeds', () => {
  assert.equal(
    isNonDownloadableMedia(
      'https://d12345.cloudfront.net/ebooks/ramayana.pdf?Expires=1799999999&Signature=xyz&Key-Pair-Id=K1'
    ),
    false
  );
  assert.equal(
    isNonDownloadableMedia('https://d3a8qbwm8iliew.cloudfront.net/Flipbooks/Ramayana/index.html', 'EBOOK', 'E-books'),
    false
  );
  assert.equal(
    isNonDownloadableMedia('<iframe src="https://d3a8qbwm8iliew.cloudfront.net/courses/gita/index.html"></iframe>', 'EBOOK', 'Books'),
    false
  );
  assert.equal(isNonDownloadableMedia('https://cdn.example.com/games/quiz/story_html5.html'), true);
  assert.equal(isNonDownloadableMedia('https://youtube.com/watch?v=123'), true);
  assert.equal(isNonDownloadableMedia('https://vimeo.com/123456'), true);
  assert.equal(isNonDownloadableMedia('<iframe src="https://example.com/widget.html"></iframe>', 'VIDEO', 'Videos'), true);
});

test('detectOfflineMediaKind and resolveOfflineMimeType distinguish pdf, flipbook, audio, and video', () => {
  assert.equal(detectOfflineMediaKind('https://cdn.example.com/books/notes.pdf'), 'pdf');
  assert.equal(
    detectOfflineMediaKind('https://cdn.example.com/Flipbooks/Ramayana/index.html', null, 'EBOOK', 'E-books'),
    'flipbook'
  );
  assert.equal(detectOfflineMediaKind('/offline-ebook/ep-123/index.html'), 'flipbook');
  assert.equal(detectOfflineMediaKind('https://cdn.example.com/audio/chant.mp3'), 'audio');
  assert.equal(detectOfflineMediaKind('https://cdn.example.com/video/lesson.mp4'), 'video');

  assert.equal(
    resolveOfflineMimeType(
      'https://d12345.cloudfront.net/ebooks/upanishad.pdf?Expires=1799999999&Signature=abc&Key-Pair-Id=K1',
      'application/pdf; charset=binary'
    ),
    'application/pdf'
  );
  assert.equal(
    resolveOfflineMimeType('https://cdn.example.com/Flipbooks/Ramayana/index.html', null, 'EBOOK', 'E-books'),
    'text/html; charset=utf-8'
  );
  assert.equal(resolveOfflineMimeType('https://cdn.example.com/audio/verse.mp3'), 'audio/mpeg');
  assert.equal(resolveOfflineMimeType('https://cdn.example.com/video/lecture.mp4'), 'video/mp4');
});

test('flipbook package root, folder containment, HTML/CSS discovery, and config parsing', () => {
  const entry = 'https://media.digitalsanskrit.com/Flipbooks/Subhashita/index.html';
  const root = resolveFlipbookPackageRoot(entry);
  assert.equal(root, 'https://media.digitalsanskrit.com/Flipbooks/Subhashita/');
  assert.equal(
    resolveFlipbookPackageRoot('https://media.digitalsanskrit.com/Flipbooks/Subhashita/mobile/index.html'),
    'https://media.digitalsanskrit.com/Flipbooks/Subhashita/'
  );

  assert.equal(
    isUrlInsideFlipbookFolder('https://media.digitalsanskrit.com/Flipbooks/Subhashita/files/mobile/1.jpg', entry),
    true
  );
  assert.equal(
    isUrlInsideFlipbookFolder('https://media.digitalsanskrit.com/Flipbooks/OtherBook/files/mobile/1.jpg', entry),
    false
  );
  assert.equal(
    isUrlInsideFlipbookFolder('https://media.digitalsanskrit.com/Flipbooks/Subhashita/../OtherBook/secret.jpg', entry),
    false
  );

  const refs = discoverFlipbookHtmlRefs(
    '<link rel="stylesheet" href="mobile/style/style.css"><script src="mobile/javascript/config.js?v=1"></script><script src="https://digitalsanskrit.com/vyoma-progress.js"></script>',
    entry,
    root
  );
  assert.deepEqual(refs.sort(), [
    'https://media.digitalsanskrit.com/Flipbooks/Subhashita/mobile/javascript/config.js',
    'https://media.digitalsanskrit.com/Flipbooks/Subhashita/mobile/style/style.css',
  ]);

  const cssRefs = discoverCssAssetRefs(
    'body { background: url("../images/bg.png"); } .icon { background-image: url(data:image/svg+xml,foo); }',
    'https://media.digitalsanskrit.com/Flipbooks/Subhashita/mobile/style/style.css',
    root
  );
  assert.deepEqual(cssRefs, [
    'https://media.digitalsanskrit.com/Flipbooks/Subhashita/mobile/images/bg.png',
  ]);

  const signals = parseFlipbookConfigSignals(
    'bookConfig.totalPageCount = 48; bookConfig.normalPath = "files/mobile/"; var bg = "files/shot.jpg";',
    'https://media.digitalsanskrit.com/Flipbooks/Subhashita/mobile/javascript/config.js',
    root
  );
  assert.equal(signals.totalPageCount, 48);
  assert.equal(signals.normalPaths[0], 'files/mobile/');
  assert.ok(signals.extraAssetRefs.includes('https://media.digitalsanskrit.com/Flipbooks/Subhashita/files/shot.jpg'));
});
