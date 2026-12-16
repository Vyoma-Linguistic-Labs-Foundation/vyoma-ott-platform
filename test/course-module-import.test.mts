import test from 'node:test';
import assert from 'node:assert/strict';
import { buildModulesFromCourse, normalizeEpisodeContentType } from '../src/lib/course-module-import.ts';

test('normalizeEpisodeContentType treats blank and INHERIT as null and uppercases explicit values', () => {
  assert.equal(normalizeEpisodeContentType(''), null);
  assert.equal(normalizeEpisodeContentType('inherit'), null);
  assert.equal(normalizeEpisodeContentType('ebook'), 'EBOOK');
  assert.equal(normalizeEpisodeContentType(' video '), 'VIDEO');
});

test('buildModulesFromCourse imports single-unit Ebook course using course title and preserves EBOOK format', () => {
  const modules = buildModulesFromCourse(
    {
      title: 'Amarakosha (E-book)',
      thumbnailUrl: '/uploads/courses/amara.jpg',
      accessLevel: 'GOLD_YEARLY',
      contentType: 'EBOOK',
      episodes: [
        {
          title: 'Read Interactive Flipbook',
          videoUrl: 'https://cdn.example.com/amara.pdf',
          accessLevel: 'FREE',
        },
      ],
    },
    { startingOrder: 4 }
  );

  assert.equal(modules.length, 1);
  assert.equal(modules[0].title, 'Amarakosha (E-book)');
  assert.equal(modules[0].contentType, 'EBOOK');
  assert.equal(modules[0].accessLevel, 'FREE');
  assert.equal(modules[0].thumbnailUrl, '/uploads/courses/amara.jpg');
  assert.equal(modules[0].order, 4);
});

test('buildModulesFromCourse imports multi-episode course with explicit format & access overrides', () => {
  const modules = buildModulesFromCourse(
    {
      title: 'Gita Chanting',
      accessLevel: 'FREE',
      contentType: 'VIDEO',
      episodes: [
        { title: 'Chapter 1', videoUrl: 'https://cdn.example.com/1.mp4', accessLevel: 'FREE' },
        { title: 'Chapter 2', videoUrl: 'https://cdn.example.com/2.mp4', accessLevel: 'FREE' },
      ],
    },
    {
      startingOrder: 10,
      overrideContentType: 'EBOOK',
      overrideAccessLevel: 'PLATINUM_YEARLY',
      customTitle: 'Bonus',
    }
  );

  assert.equal(modules.length, 2);
  assert.deepEqual(
    modules.map((m) => ({ title: m.title, contentType: m.contentType, accessLevel: m.accessLevel, order: m.order })),
    [
      { title: 'Bonus - Chapter 1', contentType: 'EBOOK', accessLevel: 'PLATINUM_YEARLY', order: 10 },
      { title: 'Bonus - Chapter 2', contentType: 'EBOOK', accessLevel: 'PLATINUM_YEARLY', order: 11 },
    ]
  );
});
