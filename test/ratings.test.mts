// Course ratings and Favorites (src/lib/ratings.ts) and their effect on match scores.  Run: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { RATING, nextRating, countsAsLike, isRating } from '../src/lib/ratings.ts';
import { matchScores, MATCH_WEIGHT } from '../src/lib/match-score-shared.ts';

test('one rating at a time; clicking it again clears it', () => {
  assert.equal(nextRating(null, RATING.LOVE), RATING.LOVE);
  assert.equal(nextRating(RATING.LIKE, RATING.LOVE), RATING.LOVE);
  assert.equal(nextRating(RATING.LOVE, RATING.LOVE), null);
  assert.equal(nextRating(RATING.LOVE, RATING.DISLIKE), RATING.DISLIKE);
});

test('older 0/1 rows keep their meaning; love counts as a like', () => {
  assert.equal(countsAsLike(1), true);
  assert.equal(countsAsLike(0), false);
  assert.equal(countsAsLike(RATING.LOVE), true);
  assert.equal(countsAsLike(null), false);
});

test('only 0, 1 and 2 are ratings', () => {
  assert.ok(isRating(0) && isRating(1) && isRating(2));
  assert.ok(!isRating(3) && !isRating(-1) && !isRating('1'));
});

const catalog = [
  { id: 'gita-1', title: 'Bhagavad Gita Chapter 1', category: 'Bhagavad Gita, Chanting', contentType: 'VIDEO' },
  { id: 'gita-2', title: 'Bhagavad Gita Chapter 2', category: 'Bhagavad Gita, Chanting', contentType: 'VIDEO' },
  { id: 'snakes', title: 'Snake and Ladder', category: 'Games & Activities', contentType: 'GAME' },
  { id: 'ladders', title: 'Word Ladder', category: 'Games & Activities', contentType: 'GAME' },
];

test('"not for me" lowers similar content and hides the rated course', () => {
  const base = matchScores(catalog, new Map([['gita-1', MATCH_WEIGHT.completed]]));
  const withDislike = matchScores(catalog, new Map([['gita-1', MATCH_WEIGHT.completed], ['snakes', MATCH_WEIGHT.disliked]]));
  assert.equal(withDislike['snakes'], undefined);
  assert.ok((withDislike['ladders'] || 0) <= (base['ladders'] || 0));
});

test('love weighs more than like', () => {
  const liked = matchScores(catalog, new Map([['gita-1', MATCH_WEIGHT.liked], ['snakes', MATCH_WEIGHT.liked]]));
  const loved = matchScores(catalog, new Map([['gita-1', MATCH_WEIGHT.loved], ['snakes', MATCH_WEIGHT.liked]]));
  assert.ok(loved['gita-2'] > liked['gita-2']);
});
