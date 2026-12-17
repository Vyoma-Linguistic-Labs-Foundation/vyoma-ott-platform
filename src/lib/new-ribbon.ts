/**
 * "Newly Added" ribbon (Admin → course → Enable "NEWLY ADDED" ribbon).
 * The flag alone is not enough: many migrated courses kept it switched on for years, so the
 * ribbon also needs the course to have been added recently. It then drops off by itself (UAT55).
 * No server-only imports: used by client and server components and tests.
 */
export const NEW_RIBBON_DAYS = 60;

export function showNewRibbon(
  course: { showRibbon?: boolean | null; createdAt?: Date | string | null },
  now: Date = new Date()
): boolean {
  if (!course.showRibbon || !course.createdAt) return false;
  const added = new Date(course.createdAt).getTime();
  if (Number.isNaN(added)) return false;
  return now.getTime() - added <= NEW_RIBBON_DAYS * 24 * 60 * 60 * 1000;
}
