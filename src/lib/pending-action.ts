/**
 * "Do it after sign-in": a signed-out visitor who taps Save or a rating is sent to /login with a
 * return link that carries the action (?after=save.<courseId> or ?after=rate.<courseId>.<rating>).
 * Back on the page, PendingActionRunner completes it. Pure helpers, shared with tests.
 */

export type PendingAction =
  | { type: 'save'; courseId: string }
  | { type: 'rate'; courseId: string; rating: number };

export const PENDING_PARAM = 'after';

const ID = /^[A-Za-z0-9_-]{1,128}$/;

export function encodePendingAction(a: PendingAction): string {
  return a.type === 'save' ? `save.${a.courseId}` : `rate.${a.courseId}.${a.rating}`;
}

export function parsePendingAction(value: string | null | undefined): PendingAction | null {
  if (!value) return null;
  const [type, courseId, rating] = value.split('.');
  if (!courseId || !ID.test(courseId)) return null;
  if (type === 'save') return { type, courseId };
  if (type === 'rate') {
    const n = Number(rating);
    return rating !== '' && (n === 0 || n === 1 || n === 2) ? { type, courseId, rating: n } : null; // DISLIKE / LIKE / LOVE
  }
  return null;
}

/** /login link that returns to `currentPath` (path + query, same site) with the action attached. */
export function loginUrlForAction(currentPath: string, action: PendingAction): string {
  const url = new URL(currentPath.startsWith('/') && !currentPath.startsWith('//') ? currentPath : '/', 'http://x');
  url.searchParams.set(PENDING_PARAM, encodePendingAction(action));
  return `/login?redirect=${encodeURIComponent(url.pathname + url.search + url.hash)}`;
}

/** The current URL without the pending-action parameter (used after it has run). */
export function withoutPendingParam(pathWithQuery: string): string {
  const url = new URL(pathWithQuery, 'http://x');
  url.searchParams.delete(PENDING_PARAM);
  return url.pathname + url.search + url.hash;
}
