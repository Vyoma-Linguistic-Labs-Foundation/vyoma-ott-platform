/**
 * Course ids that were renamed (scripts/rename-course-id.mjs). The id is the course URL, so the
 * old one keeps working by redirecting to the new one.
 */
export const COURSE_ID_REDIRECTS: Record<string, string> = {
  // The Balakandah e-book was imported from WordPress under a Sundarakandah address
  srimadvalmikiramayanam_sundarakandah: 'srimadvalmikiramayanam_balakandah',
};

/**
 * Returns the canonical URL slug/ID for any course, mapping legacy misnamed IDs
 * (such as `srimadvalmikiramayanam_sundarakandah`) to their canonical URL slug even
 * before a database rename script has been run on a given environment.
 */
export function canonicalCourseSlug(courseId: string): string {
  const id = String(courseId || '').trim();
  if (!id) return '';
  return COURSE_ID_REDIRECTS[id] || id;
}

/**
 * Returns ordered database lookup candidates for a requested `/watch/[id]` slug so
 * canonical slugs (e.g. `srimadvalmikiramayanam_balakandah`) resolve cleanly even
 * on staging databases that still store the legacy pre-rename row ID.
 */
export function getCourseIdLookupCandidates(requestedId: string): string[] {
  const id = String(requestedId || '').trim();
  if (!id) return [];
  const candidates = [id];
  for (const [legacyId, canonicalId] of Object.entries(COURSE_ID_REDIRECTS)) {
    if (canonicalId === id && !candidates.includes(legacyId)) {
      candidates.push(legacyId);
    }
  }
  return candidates;
}
