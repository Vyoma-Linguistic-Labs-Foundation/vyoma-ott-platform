import test from 'node:test';
import assert from 'node:assert/strict';
import { getPaginationItems } from '../src/lib/pagination.ts';

test('getPaginationItems shows direct 1, 2, 3, 4 ... page numbers on large tables', () => {
  const page1 = getPaginationItems(1, 269);
  assert.deepEqual(
    page1.map((i) => (i.type === 'page' ? i.page : '...')),
    [1, 2, 3, 4, '...', 269]
  );

  const page5 = getPaginationItems(5, 269);
  assert.deepEqual(
    page5.map((i) => (i.type === 'page' ? i.page : '...')),
    [1, '...', 4, 5, 6, '...', 269]
  );

  const pageLast = getPaginationItems(269, 269);
  assert.deepEqual(
    pageLast.map((i) => (i.type === 'page' ? i.page : '...')),
    [1, '...', 266, 267, 268, 269]
  );

  const small = getPaginationItems(2, 5);
  assert.deepEqual(
    small.map((i) => (i.type === 'page' ? i.page : '...')),
    [1, 2, 3, 4, 5]
  );
});
