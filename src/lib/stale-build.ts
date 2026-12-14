/**
 * Errors that mean "this tab is running an older build than the server" (after a deploy):
 * a script file that no longer exists, or a Server Action id the new build does not have.
 * The fix is a full reload. Pure check + a reload that runs at most once a minute per tab.
 */
const PATTERNS = [
  /ChunkLoadError/i,
  /Loading chunk [\w-]+ failed/i,
  /Failed to fetch dynamically imported module/i,
  /UnrecognizedActionError/i,
  /Server Action ["'\w\s]*was not found on the server/i,
  /Failed to find Server Action/i,
];

export function isStaleBuildError(err: unknown): boolean {
  if (!err) return false;
  const e = err as { name?: string; message?: string };
  const text = `${e.name ?? ''} ${e.message ?? (typeof err === 'string' ? err : '')}`;
  return PATTERNS.some(p => p.test(text));
}

const KEY = 'vyoma_stale_reload_at';

/** Reloads the page once; returns false if it already reloaded in the last minute (avoid loops). */
export function reloadForNewBuild(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const last = Number(sessionStorage.getItem(KEY) || 0);
    if (Date.now() - last < 60_000) return false;
    sessionStorage.setItem(KEY, String(Date.now()));
  } catch { /* storage blocked: still reload once */ }
  window.location.reload();
  return true;
}
