/**
 * Course ids that were renamed (scripts/rename-course-id.mjs). The id is the course URL, so the
 * old one keeps working by redirecting to the new one.
 */
export const COURSE_ID_REDIRECTS: Record<string, string> = {
  // The Balakandah e-book was imported from WordPress under a Sundarakandah address
  srimadvalmikiramayanam_sundarakandah: 'srimadvalmikiramayanam_balakandah',
};
