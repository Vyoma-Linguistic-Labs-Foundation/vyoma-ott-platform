import { test } from 'node:test';
import assert from 'node:assert/strict';
import { encodePendingAction, parsePendingAction, loginUrlForAction, withoutPendingParam } from '../src/lib/pending-action.ts';

test('save and rate actions round-trip', () => {
  for (const a of [{ type: 'save', courseId: 'english-discourse-on-ramayana' }, { type: 'rate', courseId: 'c_12', rating: 2 }, { type: 'rate', courseId: 'c_12', rating: 0 }] as const) {
    assert.deepEqual(parsePendingAction(encodePendingAction(a)), a);
  }
});

test('rejects bad or unsafe values', () => {
  for (const v of ['', 'save.', 'delete.c1', 'rate.c1', 'rate.c1.5', 'rate.c1.-1', 'save.../etc', 'save.a b', `save.${'x'.repeat(129)}`]) {
    assert.equal(parsePendingAction(v), null, v);
  }
});

test('login link returns to the same page with the action, and only on this site', () => {
  const url = loginUrlForAction('/watch/ramayana?ep=3', { type: 'save', courseId: 'ramayana' });
  assert.equal(url, '/login?redirect=' + encodeURIComponent('/watch/ramayana?ep=3&after=save.ramayana'));
  const evil = loginUrlForAction('//evil.com/x', { type: 'save', courseId: 'a' });
  assert.equal(evil, '/login?redirect=' + encodeURIComponent('/?after=save.a'));
});

test('withoutPendingParam keeps the rest of the URL', () => {
  assert.equal(withoutPendingParam('/watch/r?ep=3&after=save.r#episodes'), '/watch/r?ep=3#episodes');
  assert.equal(withoutPendingParam('/?after=save.r'), '/');
});
