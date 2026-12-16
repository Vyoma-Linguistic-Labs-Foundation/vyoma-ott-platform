/**
 * Knows whether the visitor has moved between pages of this site in the current tab, so Back
 * buttons can return to the previous page instead of always going Home.
 *
 * document.referrer cannot be used for this: Next.js changes pages without a full load, so the
 * referrer stays whatever it was when the site was first opened (usually empty).
 */
const KEY = 'vyoma_in_app_nav';

/** Called on every page change (NavHistoryTracker). */
export function recordInAppNavigation(path: string): void {
  try {
    const raw = sessionStorage.getItem(KEY);
    const state = raw ? (JSON.parse(raw) as { count: number; last: string }) : { count: 0, last: '' };
    if (state.last === path) return;
    sessionStorage.setItem(KEY, JSON.stringify({ count: state.count + 1, last: path }));
  } catch {
    /* storage blocked: Back falls back to its default link */
  }
}

/** True when this tab has visited at least one other page of the site before the current one. */
export function canGoBackInApp(): boolean {
  try {
    const raw = sessionStorage.getItem(KEY);
    const state = raw ? (JSON.parse(raw) as { count: number }) : { count: 0 };
    return state.count > 1 && window.history.length > 1;
  } catch {
    return false;
  }
}
