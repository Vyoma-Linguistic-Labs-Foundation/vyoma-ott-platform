import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  checkMicroUpload,
  microObjectKey,
  microKeyFromUrl,
  slugifyForKey,
  validateMicroClip,
  MICRO_MAX_VIDEO_BYTES,
  EXCLUDE_MICRO_LEARNING_WHERE,
  isMicroLearningContent,
  excludeMicroLearningRows,
} from '../src/lib/micro-learning.ts';

test('checkMicroUpload accepts supported videos and thumbnails within limits', () => {
  assert.equal(checkMicroUpload({ kind: 'video', contentType: 'video/mp4', size: 10_000_000 }), null);
  assert.equal(checkMicroUpload({ kind: 'thumbnail', contentType: 'image/webp', size: 200_000 }), null);
});

test('checkMicroUpload rejects wrong types, empty and oversized files', () => {
  assert.match(checkMicroUpload({ kind: 'video', contentType: 'image/png', size: 10 })!, /MP4/);
  assert.match(checkMicroUpload({ kind: 'thumbnail', contentType: 'video/mp4', size: 10 })!, /JPG/);
  assert.match(checkMicroUpload({ kind: 'video', contentType: 'video/mp4', size: 0 })!, /empty/);
  assert.match(checkMicroUpload({ kind: 'video', contentType: 'video/mp4', size: MICRO_MAX_VIDEO_BYTES + 1 })!, /too large/);
  assert.match(checkMicroUpload({ kind: 'thumbnail', contentType: 'image/jpeg', size: 6 * 1024 * 1024 })!, /5 MB/);
});

test('microObjectKey puts files under u/shorts with a safe name and matching extension', () => {
  const now = new Date(Date.UTC(2026, 11, 15));
  assert.equal(microObjectKey('video', 'Sandhi Rules (Part 1).MOV', 'video/quicktime', 'abc123', now), 'u/shorts/2026/12/sandhi-rules-part-1-abc123.mov');
  assert.equal(microObjectKey('thumbnail', 'cover.png', 'image/png', 'z9', now), 'u/shorts/thumbs/2026/12/cover-z9.png');
  assert.equal(slugifyForKey('संस्कृत.mp4'), 'clip');
  assert.equal(slugifyForKey('../../etc/passwd'), 'etc-passwd');
});

test('microKeyFromUrl only returns keys for files we uploaded', () => {
  const cdn = 'https://media.example.com/';
  assert.equal(microKeyFromUrl('https://media.example.com/u/shorts/2026/12/a-1.mp4', cdn), 'u/shorts/2026/12/a-1.mp4');
  assert.equal(microKeyFromUrl('https://media.example.com/u/shorts/x.mp4?v=2', cdn), 'u/shorts/x.mp4');
  assert.equal(microKeyFromUrl('https://media.example.com/courses/paid.mp4', cdn), null);
  assert.equal(microKeyFromUrl('https://media.example.com/u/avatars/me.jpg', cdn), null);
  assert.equal(microKeyFromUrl('https://other.example.com/u/shorts/x.mp4', cdn), null);
  assert.equal(microKeyFromUrl('', cdn), null);
  assert.equal(microKeyFromUrl('https://media.example.com/u/shorts/x.mp4', ''), null);
});

test('validateMicroClip requires a title and an http(s) video link', () => {
  assert.deepEqual(validateMicroClip({ title: 'Sandhi', videoUrl: 'https://cdn.example.com/a.mp4' }), {});
  const errs = validateMicroClip({ title: '  ', videoUrl: 'javascript:alert(1)', thumbnailUrl: 'data:x', description: 'x'.repeat(1001) });
  assert.deepEqual(Object.keys(errs).sort(), ['description', 'thumbnailUrl', 'title', 'videoUrl']);
  assert.ok(validateMicroClip({ title: 'x'.repeat(121), videoUrl: 'https://a.b/c.mp4' }).title);
});

test('Micro Learning clips are isolated from homepage, categories, and regular course feeds', () => {
  assert.deepEqual(EXCLUDE_MICRO_LEARNING_WHERE, { contentType: { not: 'SHORT' } });
  assert.equal(isMicroLearningContent({ contentType: 'SHORT' }), true);
  assert.equal(isMicroLearningContent({ contentType: 'short' }), true);
  assert.equal(isMicroLearningContent({ contentType: 'VIDEO' }), false);
  assert.equal(isMicroLearningContent(null), false);

  const mixed = [
    { id: 'c1', contentType: 'VIDEO' },
    { id: 's1', contentType: 'SHORT' },
    { id: 'e1', contentType: 'EBOOK' },
    { id: 's2', contentType: 'short' },
  ];
  assert.deepEqual(
    excludeMicroLearningRows(mixed).map((r) => r.id),
    ['c1', 'e1']
  );
});
