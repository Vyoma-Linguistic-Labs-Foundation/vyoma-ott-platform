import { test } from 'node:test';
import assert from 'node:assert/strict';
import { categoryWithoutType } from '../src/lib/content-label.ts';

test('drops category entries that repeat the content type badge', () => {
  assert.equal(categoryWithoutType('Audiobooks, Kids, Stories & Subhashitas', 'AUDIOBOOK'), 'Kids, Stories & Subhashitas');
  assert.equal(categoryWithoutType('Podcast, World of Chants', 'PODCAST'), 'World of Chants');
  assert.equal(categoryWithoutType('E-books, Ramayana', 'EBOOK'), 'Ramayana');
  assert.equal(categoryWithoutType('Game-based Learning, Kids', 'GAME'), 'Kids');
});

test('keeps everything else, including type words for other types', () => {
  assert.equal(categoryWithoutType('Ramayana', 'VIDEO'), 'Ramayana');
  assert.equal(categoryWithoutType('Audiobooks, Kids', 'VIDEO'), 'Audiobooks, Kids');
  assert.equal(categoryWithoutType('Audiobooks', 'AUDIOBOOK'), '');
  assert.equal(categoryWithoutType(null, 'GAME'), '');
  assert.equal(categoryWithoutType('Stories &amp; Subhashitas', 'AUDIOBOOK'), 'Stories & Subhashitas');
});
