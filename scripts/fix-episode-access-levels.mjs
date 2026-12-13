// Makes episode access levels consistent with their course: an episode set to a stricter plan
// than its course (e.g. course GOLD, episode PLATINUM) gets the course's level, so the plan shown
// on the card is the plan that opens the content. Preview by default; pass --apply to write.
//
//   DATABASE_URL=... node scripts/fix-episode-access-levels.mjs [--apply]
import { PrismaClient } from '@prisma/client';

const RANK = { FREE: 0, GOLD: 1, GOLD_MONTHLY: 1, GOLD_YEARLY: 2, PLATINUM: 3, PLATINUM_MONTHLY: 3, PLATINUM_YEARLY: 4, PAID: 5 };
const rank = l => RANK[l || 'FREE'] ?? 0;
const apply = process.argv.includes('--apply');

const prisma = new PrismaClient();
try {
  const courses = await prisma.course.findMany({
    select: { id: true, title: true, accessLevel: true, episodes: { select: { id: true, title: true, accessLevel: true } } },
  });
  const fixes = [];
  for (const c of courses) {
    for (const e of c.episodes) {
      if (rank(e.accessLevel) > rank(c.accessLevel)) fixes.push({ course: c, episode: e });
    }
  }
  for (const { course, episode } of fixes) {
    console.log(`${course.id} (${course.accessLevel}) :: episode ${episode.id} "${(episode.title || '').slice(0, 50)}" ${episode.accessLevel} -> ${course.accessLevel}`);
  }
  console.log(`${fixes.length} episode(s) stricter than their course.`);
  if (!apply) {
    console.log('Preview only. Re-run with --apply to change them.');
  } else if (fixes.length) {
    await prisma.$transaction(fixes.map(({ course, episode }) =>
      prisma.episode.update({ where: { id: episode.id }, data: { accessLevel: course.accessLevel } })));
    console.log('Updated.');
  }
} catch (e) {
  console.error('fix-episode-access-levels:', e.message);
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
