import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildMonthCalendarGrid,
  formatTime12h,
  isSubhashitaLiveAt,
  normalizeScheduledDate,
  normalizeScheduledTime,
  normalizeSubhashitaStatus,
  selectLiveMemorizerShlokas,
  selectSubhashitaOfTheDay,
} from '../src/lib/subhashita-schedule.ts';

test('normalizes Subhashita status, dates, times, and 12h formatting', () => {
  assert.equal(normalizeSubhashitaStatus('draft'), 'DRAFT');
  assert.equal(normalizeSubhashitaStatus('SCHEDULED'), 'SCHEDULED');
  assert.equal(normalizeSubhashitaStatus('anything_else'), 'PUBLISHED');

  assert.equal(normalizeScheduledDate('2026-12-09'), '2026-12-09');
  assert.equal(normalizeScheduledDate('12/09/2026'), null);

  assert.equal(normalizeScheduledTime('06:30'), '06:30');
  assert.equal(normalizeScheduledTime('8:05'), '08:05');
  assert.equal(normalizeScheduledTime('8:00 AM'), '08:00');
  assert.equal(normalizeScheduledTime('6:45 PM'), '18:45');
  assert.equal(normalizeScheduledTime('12:00 AM'), '00:00');
  assert.equal(normalizeScheduledTime('12:15 PM'), '12:15');
  assert.equal(normalizeScheduledTime('23:59'), '23:59');
  assert.equal(normalizeScheduledTime('25:00'), null);

  assert.equal(formatTime12h('06:30'), '6:30 AM');
  assert.equal(formatTime12h('00:00'), '12:00 AM');
  assert.equal(formatTime12h('12:15'), '12:15 PM');
  assert.equal(formatTime12h('18:45'), '6:45 PM');
});

test('isSubhashitaLiveAt enforces DRAFT privacy and exact IST day + time go-live', () => {
  // 2026-12-09 14:30 IST === 2026-12-09T09:00:00Z
  const now = new Date('2026-12-09T09:00:00.000Z');

  assert.equal(
    isSubhashitaLiveAt({ id: 'draft', status: 'DRAFT', scheduledDate: '2026-12-01', scheduledTime: '06:00' }, now),
    false
  );
  assert.equal(
    isSubhashitaLiveAt({ id: 'future-day', status: 'SCHEDULED', scheduledDate: '2026-12-10', scheduledTime: '06:00' }, now),
    false
  );
  assert.equal(
    isSubhashitaLiveAt({ id: 'future-time', status: 'SCHEDULED', scheduledDate: '2026-12-09', scheduledTime: '18:00' }, now),
    false
  );
  assert.equal(
    isSubhashitaLiveAt({ id: 'elapsed-today', status: 'SCHEDULED', scheduledDate: '2026-12-09', scheduledTime: '09:00' }, now),
    true
  );
  assert.equal(
    isSubhashitaLiveAt({ id: 'past-day', status: 'SCHEDULED', scheduledDate: '2026-12-08', scheduledTime: '20:00' }, now),
    true
  );
});

test('selectSubhashitaOfTheDay picks latest elapsed scheduled shloka for today IST and falls back cleanly', () => {
  // 2026-12-09 14:30 IST === 2026-12-09T09:00:00Z
  const now = new Date('2026-12-09T09:00:00.000Z');

  const items = [
    { id: 'fallback-pub', status: 'PUBLISHED', scheduledDate: null, scheduledTime: null, createdAt: '2026-12-01T00:00:00Z' },
    { id: 'today-draft', status: 'DRAFT', scheduledDate: '2026-12-09', scheduledTime: '06:00', createdAt: '2026-12-02T00:00:00Z' },
    { id: 'today-morning', status: 'SCHEDULED', scheduledDate: '2026-12-09', scheduledTime: '06:00', createdAt: '2026-12-03T00:00:00Z' },
    { id: 'today-noon', status: 'SCHEDULED', scheduledDate: '2026-12-09', scheduledTime: '12:00', createdAt: '2026-12-04T00:00:00Z' },
    { id: 'today-evening', status: 'SCHEDULED', scheduledDate: '2026-12-09', scheduledTime: '18:00', createdAt: '2026-12-05T00:00:00Z' },
  ];

  // Should pick 12:00 slot (elapsed <= 14:30), NOT 18:00 (future), NOT 06:00 draft, NOT morning 06:00
  const picked = selectSubhashitaOfTheDay(items, now);
  assert.equal(picked?.id, 'today-noon');

  // If no elapsed item today, falls back cleanly to published pool (skipping future/draft items)
  const fallbackOnly = selectSubhashitaOfTheDay(
    [items[0], items[1], items[4]],
    now
  );
  assert.equal(fallbackOnly?.id, 'fallback-pub');
});

test('buildMonthCalendarGrid generates full Sun-Sat calendar grid for December 2026', () => {
  const cells = buildMonthCalendarGrid(2026, 11); // December 2026 (Dec 1 is Tuesday -> index 2)
  assert.ok(cells.length === 35 || cells.length === 42);
  const dec1 = cells.find((c) => c.dateStr === '2026-12-01');
  const dec31 = cells.find((c) => c.dateStr === '2026-12-31');
  assert.equal(dec1?.inCurrentMonth, true);
  assert.equal(dec31?.inCurrentMonth, true);
  assert.equal(cells[0].dateStr, '2026-11-29'); // Sunday before Tuesday Dec 1
});

test('selectLiveMemorizerShlokas hides drafts and future-scheduled games while prioritizing live today games', () => {
  // 2026-12-09 14:30 IST === 2026-12-09T09:00:00Z
  const now = new Date('2026-12-09T09:00:00.000Z');
  const games = [
    { id: 'pub-old', status: 'PUBLISHED', scheduledDate: null, scheduledTime: null, createdAt: '2026-12-01T00:00:00Z' },
    { id: 'draft-today', status: 'DRAFT', scheduledDate: '2026-12-09', scheduledTime: '06:00', createdAt: '2026-12-02T00:00:00Z' },
    { id: 'sched-future-time', status: 'SCHEDULED', scheduledDate: '2026-12-09', scheduledTime: '18:00', createdAt: '2026-12-03T00:00:00Z' },
    { id: 'sched-future-day', status: 'SCHEDULED', scheduledDate: '2026-12-10', scheduledTime: '06:00', createdAt: '2026-12-04T00:00:00Z' },
    { id: 'sched-today-live', status: 'SCHEDULED', scheduledDate: '2026-12-09', scheduledTime: '09:00', createdAt: '2026-12-05T00:00:00Z' },
  ];

  const liveIds = selectLiveMemorizerShlokas(games, now).map((g) => g.id);
  assert.deepEqual(liveIds, ['sched-today-live', 'pub-old']);
});
