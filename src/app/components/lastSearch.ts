/**
 * Browser helpers for the "last search" personalization (cookie `last_search_query`, set by the
 * search action). Used client-side so the home page HTML can be cached and shared.
 */
export function readLastSearchQuery(): string {
  if (typeof document === 'undefined') return '';
  const match = document.cookie.split('; ').find((c) => c.startsWith('last_search_query='));
  if (!match) return '';
  try {
    return decodeURIComponent(match.slice('last_search_query='.length)).trim();
  } catch {
    return '';
  }
}

/** Stable sort that moves entries whose text contains the query to the front. */
export function boostBySearch<T>(items: T[], query: string, text: (item: T) => string): T[] {
  if (!query) return items;
  const q = query.toLowerCase();
  const matches = (item: T) => text(item).toLowerCase().includes(q);
  return [...items].sort((a, b) => Number(matches(b)) - Number(matches(a)));
}
