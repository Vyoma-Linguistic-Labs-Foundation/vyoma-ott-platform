import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canonicalizeOfflineMediaKey,
  deduplicateOfflineMetaEntries,
  deriveReadableTitleFromUrl,
  formatOfflineDisplayTitles,
  isGenericOfflineTitle,
} from '../src/lib/offline-title-heal.ts';

test('canonicalizeOfflineMediaKey unifies raw, decoded, encoded, signed, and proxy offline URLs', () => {
  const raw = 'https://cdn.example.com/videos/Ayodhya%20Sarga%201.mp4?Expires=180000&Signature=abc&Key-Pair-Id=K1';
  const decoded = 'https://cdn.example.com/videos/Ayodhya Sarga 1.mp4';
  const proxy = `/api/offline-proxy?url=${encodeURIComponent(raw)}&episodeId=ep1`;

  assert.equal(canonicalizeOfflineMediaKey(raw), 'https://cdn.example.com/videos/Ayodhya Sarga 1.mp4');
  assert.equal(canonicalizeOfflineMediaKey(decoded), 'https://cdn.example.com/videos/Ayodhya Sarga 1.mp4');
  assert.equal(canonicalizeOfflineMediaKey(proxy, 'https://dev.digitalsanskrit.com'), 'https://cdn.example.com/videos/Ayodhya Sarga 1.mp4');
});

test('deduplicateOfflineMetaEntries eliminates ghost Offline Video entries matching real downloads', () => {
  const realItem = {
    url: 'https://cdn.example.com/videos/Ayodhya%20Sarga%201.mp4',
    courseTitle: 'English Discourse on Ayodhyakanda',
    episodeTitle: 'Sarga 1 and 2',
    thumbnailUrl: '/uploads/ayodhya-sarga1.jpg',
    courseId: 'c1',
    episodeId: 'ep1',
    downloadedAt: 1000,
    expiresAt: 2000,
  };
  const ghostItem = {
    url: 'https://cdn.example.com/videos/Ayodhya Sarga 1.mp4',
    courseTitle: 'Offline Video',
    downloadedAt: 1000,
    expiresAt: 2000,
  };

  const merged = deduplicateOfflineMetaEntries([ghostItem, realItem]);
  assert.equal(merged.length, 1);
  assert.equal(merged[0].courseTitle, 'English Discourse on Ayodhyakanda');
  assert.equal(merged[0].episodeTitle, 'Sarga 1 and 2');
  assert.equal(merged[0].thumbnailUrl, '/uploads/ayodhya-sarga1.jpg');
});

test('isGenericOfflineTitle and formatOfflineDisplayTitles never render Offline Video for valid lessons or readable filenames', () => {
  assert.equal(isGenericOfflineTitle('Offline Video'), true);
  assert.equal(isGenericOfflineTitle('Offline Lesson'), true);
  assert.equal(isGenericOfflineTitle('English Discourse on Ayodhyakanda'), false);

  assert.deepEqual(
    formatOfflineDisplayTitles({
      url: 'https://cdn.example.com/media/ramayana-sarga-3.mp4',
      courseTitle: 'Offline Video',
      episodeTitle: 'Sarga 3 Overview',
    }),
    { title: 'Sarga 3 Overview', subtitle: 'Offline Lesson' }
  );

  assert.deepEqual(
    formatOfflineDisplayTitles({
      url: 'https://cdn.example.com/media/ayodhya_kanda_sarga_5.mp4',
      courseTitle: 'Offline Video',
    }),
    { title: 'Ayodhya Kanda Sarga 5', subtitle: 'Saved Offline Media' }
  );

  assert.equal(deriveReadableTitleFromUrl('/offline-ebook/ep123/index.html'), 'Ep123');
});
