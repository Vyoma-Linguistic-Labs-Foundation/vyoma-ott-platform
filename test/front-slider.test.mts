import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeSliderCourseIds,
  parseSliderOrder,
  sortSliderCourses,
  syncSliderOrderForCourseToggle,
} from '../src/lib/front-slider.ts';

test('normalizeSliderCourseIds trims and deduplicates preserving order', () => {
  assert.deepEqual(
    normalizeSliderCourseIds([' c2 ', 'c1', '', 'c2', null, 'c3', 123]),
    ['c2', 'c1', 'c3']
  );
});

test('parseSliderOrder handles valid JSON, empty values, and malformed input', () => {
  assert.deepEqual(parseSliderOrder('["a","b","a"]'), ['a', 'b']);
  assert.deepEqual(parseSliderOrder('not-json'), []);
  assert.deepEqual(parseSliderOrder('{"id":"a"}'), []);
  assert.deepEqual(parseSliderOrder(null), []);
});

test('sortSliderCourses places ordered courses first in exact admin sequence, then newest', () => {
  const courses = [
    { id: 'old-unranked', createdAt: '2025-01-01T00:00:00Z' },
    { id: 'second-pick', createdAt: '2026-01-01T00:00:00Z' },
    { id: 'new-unranked', createdAt: '2026-06-01T00:00:00Z' },
    { id: 'first-pick', createdAt: '2024-01-01T00:00:00Z' },
  ];

  const sorted = sortSliderCourses(courses, ['first-pick', 'second-pick']);
  assert.deepEqual(
    sorted.map((c) => c.id),
    ['first-pick', 'second-pick', 'new-unranked', 'old-unranked']
  );
});

test('syncSliderOrderForCourseToggle appends or removes course without disturbing others', () => {
  assert.deepEqual(
    syncSliderOrderForCourseToggle(['c1', 'c2'], 'c3', true),
    ['c1', 'c2', 'c3']
  );
  assert.deepEqual(
    syncSliderOrderForCourseToggle(['c1', 'c2'], 'c1', true),
    ['c1', 'c2']
  );
  assert.deepEqual(
    syncSliderOrderForCourseToggle(['c1', 'c2', 'c3'], 'c2', false),
    ['c1', 'c3']
  );
});
