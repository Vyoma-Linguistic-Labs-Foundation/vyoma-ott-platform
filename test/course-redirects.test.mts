import test from 'node:test';
import assert from 'node:assert/strict';
import {
  COURSE_ID_REDIRECTS,
  canonicalCourseSlug,
  dedupeAliasCourses,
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

test('canonicalCourseSlug & lookup candidates consolidate duplicate Mookapanchashati and Nigrahasthanas E-book aliases', () => {
  assert.equal(
    COURSE_ID_REDIRECTS['mookapanchashati-aryashatakam'],
    'mookapanchashati_aryashatakam'
  );
  assert.equal(
    COURSE_ID_REDIRECTS.nigrahasthanas_understanding_the_foundations_of_bharatiya_debating_techniques,
    'nigrahasthanas'
  );
  assert.equal(
    canonicalCourseSlug('mookapanchashati-aryashatakam'),
    'mookapanchashati_aryashatakam'
  );
  assert.deepEqual(getCourseIdLookupCandidates('mookapanchashati_aryashatakam'), [
    'mookapanchashati_aryashatakam',
    'mookapanchashati-aryashatakam',
  ]);
  assert.deepEqual(getCourseIdLookupCandidates('nigrahasthanas'), [
    'nigrahasthanas',
    'nigrahasthanas_understanding_the_foundations_of_bharatiya_debating_techniques',
  ]);
});

test('dedupeAliasCourses keeps canonical row when alias coexists and preserves unrenamed legacy row when canonical is absent', () => {
  const deduped = dedupeAliasCourses([
    { id: 'mookapanchashati-aryashatakam', title: 'Duplicate' },
    { id: 'mookapanchashati_aryashatakam', title: 'Canonical' },
    { id: 'nigrahasthanas', title: 'Nigrahasthanas' },
    { id: 'nigrahasthanas_understanding_the_foundations_of_bharatiya_debating_techniques', title: 'Nigrahasthanas Dup' },
    { id: 'srimadvalmikiramayanam_sundarakandah', title: 'Staging Balakandah' },
  ]);

  assert.deepEqual(
    deduped.map((c) => c.id),
    ['mookapanchashati_aryashatakam', 'nigrahasthanas', 'srimadvalmikiramayanam_sundarakandah']
  );
});
