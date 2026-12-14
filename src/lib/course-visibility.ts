/**
 * Pure visibility & preview-link helpers for Private Course Mode.
 * Keep free of server-only imports so unit tests and client components can import directly.
 */

export const PUBLIC_COURSE_WHERE = { isPrivate: false } as const;

export function isCourseAdminRole(role: string | null | undefined): boolean {
  return role === 'ADMIN' || role === 'SUPER_ADMIN';
}

export function buildCoursePreviewPath(courseId: string, token: string): string {
  return `/watch/${encodeURIComponent(courseId)}?preview=${encodeURIComponent(token)}`;
}

export interface CourseAccessCheckParams {
  courseId: string;
  isPrivate: boolean | null | undefined;
  userRole?: string | null;
  previewToken?: string | null;
  verifyPreviewToken?: (courseId: string, token: string) => boolean;
}

/**
 * Returns true if the caller can view the course page/metadata:
 * - Public courses (`!isPrivate`) are visible to everyone.
 * - Private courses (`isPrivate === true`) are visible ONLY to admins or callers
 *   presenting a valid preview token for that exact course.
 */
export function canViewCourse(params: CourseAccessCheckParams): boolean {
  if (!params.isPrivate) return true;
  if (isCourseAdminRole(params.userRole)) return true;
  if (params.previewToken && params.verifyPreviewToken) {
    return params.verifyPreviewToken(params.courseId, params.previewToken);
  }
  return false;
}

/**
 * While a course is in Private Mode, admins and QA testers using a valid preview link
 * can play all modules without subscription/purchase lock barriers.
 * Once set back to Public (`isPrivate === false`), preview tokens do not bypass paywalls.
 */
export function shouldBypassLockForPrivatePreview(params: CourseAccessCheckParams): boolean {
  if (!params.isPrivate) return false;
  if (isCourseAdminRole(params.userRole)) return true;
  if (params.previewToken && params.verifyPreviewToken) {
    return params.verifyPreviewToken(params.courseId, params.previewToken);
  }
  return false;
}
