import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PUBLIC_COURSE_WHERE,
  buildCoursePreviewPath,
  canViewCourse,
  isCourseAdminRole,
  shouldBypassLockForPrivatePreview,
} from '../src/lib/course-visibility.ts';

test('PUBLIC_COURSE_WHERE excludes private courses', () => {
  assert.deepEqual(PUBLIC_COURSE_WHERE, { isPrivate: false });
});

test('isCourseAdminRole only authorizes ADMIN and SUPER_ADMIN', () => {
  assert.equal(isCourseAdminRole('ADMIN'), true);
  assert.equal(isCourseAdminRole('SUPER_ADMIN'), true);
  assert.equal(isCourseAdminRole('USER'), false);
  assert.equal(isCourseAdminRole('MANAGER'), false);
  assert.equal(isCourseAdminRole(null), false);
});

test('canViewCourse enforces private visibility unless admin or valid preview token', () => {
  const verify = (courseId: string, token: string) => token === `sig:${courseId}`;

  // Public course is always visible
  assert.equal(
    canViewCourse({ courseId: 'c1', isPrivate: false, userRole: null, previewToken: null, verifyPreviewToken: verify }),
    true
  );

  // Private course is hidden from anonymous or regular users without token
  assert.equal(
    canViewCourse({ courseId: 'c1', isPrivate: true, userRole: null, previewToken: null, verifyPreviewToken: verify }),
    false
  );
  assert.equal(
    canViewCourse({ courseId: 'c1', isPrivate: true, userRole: 'USER', previewToken: 'wrong', verifyPreviewToken: verify }),
    false
  );

  // Token for a different course is rejected
  assert.equal(
    canViewCourse({ courseId: 'c1', isPrivate: true, userRole: 'USER', previewToken: 'sig:c2', verifyPreviewToken: verify }),
    false
  );

  // Admins and holders of valid preview link can view private course
  assert.equal(
    canViewCourse({ courseId: 'c1', isPrivate: true, userRole: 'ADMIN', previewToken: null, verifyPreviewToken: verify }),
    true
  );
  assert.equal(
    canViewCourse({ courseId: 'c1', isPrivate: true, userRole: 'SUPER_ADMIN', previewToken: null, verifyPreviewToken: verify }),
    true
  );
  assert.equal(
    canViewCourse({ courseId: 'c1', isPrivate: true, userRole: null, previewToken: 'sig:c1', verifyPreviewToken: verify }),
    true
  );
});

test('shouldBypassLockForPrivatePreview only unlocks modules while course is private', () => {
  const verify = (courseId: string, token: string) => token === `sig:${courseId}`;

  assert.equal(
    shouldBypassLockForPrivatePreview({ courseId: 'c1', isPrivate: true, userRole: null, previewToken: 'sig:c1', verifyPreviewToken: verify }),
    true
  );
  assert.equal(
    shouldBypassLockForPrivatePreview({ courseId: 'c1', isPrivate: true, userRole: 'ADMIN', previewToken: null, verifyPreviewToken: verify }),
    true
  );
  // Once switched back to public, preview token cannot bypass subscription/purchase lock
  assert.equal(
    shouldBypassLockForPrivatePreview({ courseId: 'c1', isPrivate: false, userRole: null, previewToken: 'sig:c1', verifyPreviewToken: verify }),
    false
  );
  assert.equal(
    buildCoursePreviewPath('c1', 'abc123'),
    '/watch/c1?preview=abc123'
  );
});
