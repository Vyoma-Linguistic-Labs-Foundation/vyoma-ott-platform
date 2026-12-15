import test from 'node:test';
import assert from 'node:assert/strict';
import {
  COURSE_ID_REDIRECTS,
  canonicalCourseSlug,
  getCourseIdLookupCandidates,
} from '../src/lib/course-redirects.ts';

test('canonicalCourseSlug rewrites srimadvalmikiramayanam_sundarakandah to Balakandah URL slug', () => {
  assert.equal(
    COURSE_ID_REDIRECTS.srimadvalmikiramayanam_sundarakandah,
    'srimadvalmikiramayanam_balakandah'
  );
  assert.equal(
    canonicalCourseSlug('srimadvalmikiramayanam_sundarakandah'),
    'srimadvalmikiramayanam_balakandah'
  );
  assert.equal(canonicalCourseSlug('sundarakandah'), 'sundarakandah');
});

test('getCourseIdLookupCandidates finds legacy staging DB row when canonical Balakandah URL is visited', () => {
  assert.deepEqual(getCourseIdLookupCandidates('srimadvalmikiramayanam_balakandah'), [
    'srimadvalmikiramayanam_balakandah',
    'srimadvalmikiramayanam_sundarakandah',
  ]);
  assert.deepEqual(getCourseIdLookupCandidates('balakanda'), ['balakanda']);
});
