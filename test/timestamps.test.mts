import test from 'node:test';
import assert from 'node:assert/strict';
import { formatWatchDuration } from '../src/lib/timestamps.ts';

test('formatWatchDuration formats hours, minutes, and seconds cleanly', () => {
  assert.equal(formatWatchDuration(0), '0sec');
  assert.equal(formatWatchDuration(-5), '0sec');
  assert.equal(formatWatchDuration(null), '0sec');
  assert.equal(formatWatchDuration(22), '22sec');
  assert.equal(formatWatchDuration(120), '2m');
  assert.equal(formatWatchDuration(142), '2m 22sec');
  assert.equal(formatWatchDuration(3600), '1h');
  assert.equal(formatWatchDuration(11 * 3600 + 22), '11h 22sec');
  assert.equal(formatWatchDuration(11 * 3600 + 5 * 60 + 22), '11h 5m 22sec');
});
