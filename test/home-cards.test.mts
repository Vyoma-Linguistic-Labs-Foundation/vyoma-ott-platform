// Home page card fixes: real match scores, import placeholder text, lock label.  Run: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { matchScores, MATCH_DISPLAY_MIN } from '../src/lib/match-score-shared.ts';
import { realDescription } from '../src/lib/course-text.ts';
import { stricterAccessLevel, accessRank } from '../src/lib/access.ts';

const catalog = [
  { id: 'gita-1', title: 'Bhagavad Gita Chapter 1', category: 'Bhagavad Gita, Chanting', contentType: 'VIDEO' },
  { id: 'gita-2', title: 'Bhagavad Gita Chapter 2', category: 'Bhagavad Gita, Chanting', contentType: 'VIDEO' },
  { id: 'vishnu', title: 'Vishnu Sahasranama Chanting', category: 'Chanting', contentType: 'AUDIOBOOK' },
  { id: 'snakes', title: 'Snake and Ladder', category: 'Games & Activities', contentType: 'GAME' },
];

test('no history, no scores (so no Match label)', () => {
  assert.deepEqual(matchScores(catalog, new Map()), {});
});

test('similar content scores high, unrelated content low', () => {
  const s = matchScores(catalog, new Map([['gita-1', 5]]));
  assert.ok(s['gita-2'] >= MATCH_DISPLAY_MIN, `gita-2 ${s['gita-2']}`);
  assert.ok((s['vishnu'] || 0) < s['gita-2']);
  assert.ok((s['snakes'] || 0) < MATCH_DISPLAY_MIN, `snakes ${s['snakes']}`);
  assert.ok(Object.values(s).every(v => v <= 99));
});

test('scores differ per user', () => {
  const gamer = matchScores(catalog, new Map([['snakes', 5]]));
  const chanter = matchScores(catalog, new Map([['gita-1', 5]]));
  assert.ok((gamer['gita-2'] || 0) < chanter['gita-2']);
});

test('interests alone give scores', () => {
  const s = matchScores(catalog, new Map(), 'chanting stotras');
  assert.ok((s['vishnu'] || 0) > 0);
});

test('import placeholder text is treated as no description', () => {
  assert.equal(realDescription('Imported premium module.'), '');
  assert.equal(realDescription('  imported premium product '), '');
  assert.equal(realDescription(null), '');
  assert.equal(realDescription('A real description.'), 'A real description.');
});

test('lock label names the stricter level', () => {
  assert.equal(stricterAccessLevel('GOLD', 'PLATINUM'), 'PLATINUM');
  assert.equal(stricterAccessLevel('PLATINUM', 'GOLD'), 'PLATINUM');
  assert.equal(stricterAccessLevel(null, 'GOLD_YEARLY'), 'GOLD_YEARLY');
  assert.ok(accessRank('PAID') > accessRank('PLATINUM_YEARLY'));
});
