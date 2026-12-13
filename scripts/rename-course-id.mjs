// Gives a course a new id, which is also its URL (/watch/<id>), and moves everything that points
// at it. Preview by default; pass --apply to write.
//
//   DATABASE_URL=... node scripts/rename-course-id.mjs <oldId> <newId> [--apply]
//
// Episodes, purchases, quizzes, certificates, notes, reviews and bundle links follow through the
// foreign keys (ON UPDATE CASCADE). WatchlistItem, CourseLike and StudyRoom store the id without
// a relation, and SystemSetting values may contain it as JSON, so those are updated here.
// Add the old id to src/lib/course-redirects.ts so old links keep working.
import { PrismaClient } from '@prisma/client';

const [oldId, newId] = process.argv.slice(2).filter(a => !a.startsWith('--'));
const apply = process.argv.includes('--apply');
if (!oldId || !newId) {
  console.error('usage: node scripts/rename-course-id.mjs <oldId> <newId> [--apply]');
  process.exit(1);
}
if (!/^[a-z0-9_-]+$/.test(newId)) {
  console.error('newId may only contain a-z, 0-9, _ and -');
  process.exit(1);
}

const prisma = new PrismaClient();
try {
  const course = await prisma.course.findUnique({ where: { id: oldId }, select: { id: true, title: true, accessLevel: true } });
  if (!course) throw new Error(`no course with id ${oldId}`);
  if (await prisma.course.findUnique({ where: { id: newId }, select: { id: true } })) throw new Error(`a course with id ${newId} already exists`);

  const counts = {
    episodes: await prisma.episode.count({ where: { courseId: oldId } }),
    purchases: await prisma.purchase.count({ where: { courseId: oldId } }),
    certificates: await prisma.certificate.count({ where: { courseId: oldId } }),
    watchlist: await prisma.watchlistItem.count({ where: { courseId: oldId } }),
    likes: await prisma.courseLike.count({ where: { courseId: oldId } }),
    studyRooms: await prisma.studyRoom.count({ where: { courseId: oldId } }),
    settings: (await prisma.systemSetting.findMany({ where: { value: { contains: `"${oldId}"` } }, select: { key: true } })).map(s => s.key),
  };
  console.log(`Course "${course.title}" (${course.accessLevel})`);
  console.log(`  ${oldId}  ->  ${newId}`);
  console.log('  rows pointing at it:', counts);

  if (!apply) {
    console.log('Preview only. Re-run with --apply to rename.');
  } else {
    await prisma.$transaction(async tx => {
      await tx.$executeRaw`UPDATE "Course" SET id = ${newId} WHERE id = ${oldId}`;
      await tx.watchlistItem.updateMany({ where: { courseId: oldId }, data: { courseId: newId } });
      await tx.courseLike.updateMany({ where: { courseId: oldId }, data: { courseId: newId } });
      await tx.studyRoom.updateMany({ where: { courseId: oldId }, data: { courseId: newId } });
      for (const key of counts.settings) {
        const s = await tx.systemSetting.findUnique({ where: { key } });
        await tx.systemSetting.update({ where: { key }, data: { value: s.value.split(`"${oldId}"`).join(`"${newId}"`) } });
      }
      const left = await tx.episode.count({ where: { courseId: oldId } });
      if (left) throw new Error(`${left} episodes still point at ${oldId}; rolled back`);
    });
    console.log('Renamed.');
  }
} catch (e) {
  console.error('rename-course-id:', e.message);
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
