/**
 * Course ids that were renamed (scripts/rename-course-id.mjs). The id is the course URL, so the
 * old one keeps working by redirecting to the new one.
 */
export const COURSE_ID_REDIRECTS: Record<string, string> = {
  // The Balakandah e-book was imported from WordPress under a Sundarakandah address
  srimadvalmikiramayanam_sundarakandah: 'srimadvalmikiramayanam_balakandah',
  // Duplicate WP E-book imports consolidated into canonical course IDs
  'mookapanchashati-aryashatakam': 'mookapanchashati_aryashatakam',
  nigrahasthanas_understanding_the_foundations_of_bharatiya_debating_techniques: 'nigrahasthanas',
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
 * Filters duplicate alias courses out of catalog listings on environments where a
 * consolidated alias row has not yet been removed, always preferring the canonical row.
 */
export function dedupeAliasCourses<T extends { id: string }>(courses: T[]): T[] {
  const presentIds = new Set(courses.map((c) => c.id));
  const seenCanonical = new Set<string>();
  const result: T[] = [];

  for (const course of courses) {
    const canonicalId = canonicalCourseSlug(course.id);
    if (course.id !== canonicalId && presentIds.has(canonicalId)) {
      continue;
    }
    if (seenCanonical.has(canonicalId)) {
      continue;
    }
    seenCanonical.add(canonicalId);
    result.push(course);
  }

  return result;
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
