import { signLinkToken, verifyLinkToken } from '@/lib/auth';
import { buildCoursePreviewPath } from '@/lib/course-visibility';

const PREVIEW_TOKEN_PURPOSE = 'course-preview';

export function signCoursePreviewToken(courseId: string): string {
  return signLinkToken(PREVIEW_TOKEN_PURPOSE, courseId);
}

export function verifyCoursePreviewToken(courseId: string, token: string | null | undefined): boolean {
  if (!token || typeof token !== 'string') return false;
  return verifyLinkToken(PREVIEW_TOKEN_PURPOSE, courseId, token);
}

export function getCoursePreviewPath(courseId: string): string {
  return buildCoursePreviewPath(courseId, signCoursePreviewToken(courseId));
}
