// Detecting a tab that runs an older build than the server.  Run: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isStaleBuildError, actionErrorText, STALE_BUILD_MESSAGE } from '../src/lib/stale-build.ts';

test('recognises errors caused by a deploy while the tab was open', () => {
  assert.ok(isStaleBuildError({ name: 'UnrecognizedActionError', message: 'Server Action "00cb89" was not found on the server.' }));
  assert.ok(isStaleBuildError({ name: 'ChunkLoadError', message: 'Loading chunk 123 failed.' }));
  assert.ok(isStaleBuildError(new Error('Failed to fetch dynamically imported module: /_next/static/chunks/x.js')));
  assert.ok(isStaleBuildError('Failed to find Server Action "abc". This request might be from an older or newer deployment.'));
});

test('ignores ordinary errors (no reload loops)', () => {
  assert.equal(isStaleBuildError(new Error('Network request failed')), false);
  assert.equal(isStaleBuildError({ message: 'NEXT_REDIRECT' }), false);
  assert.equal(isStaleBuildError(null), false);
});

test('actionErrorText: plain reload message for a missing Server Action, own message otherwise', () => {
  const stale = new Error('Server Action "404bf0898634c98dae154b7b6ff8c8cdd0f93c6fa7" was not found on the server. Read more: https://nextjs.org/docs/messages/failed-to-find-server-action');
  assert.equal(actionErrorText(stale), STALE_BUILD_MESSAGE);
  assert.equal(actionErrorText(new Error('Title is required')), 'Title is required');
  assert.equal(actionErrorText(new Error('')), undefined);
  assert.equal(actionErrorText(null), undefined);
});
