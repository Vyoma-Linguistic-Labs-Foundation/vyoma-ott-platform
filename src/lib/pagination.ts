export type PaginationItem =
  | { type: 'page'; page: number }
  | { type: 'ellipsis'; key: string };

/**
 * Generates numeric pagination items (e.g. [1, 2, 3, 4, 5, ..., 269]) so finance tables
 * always expose direct page numbers alongside Previous/Next controls.
 */
export function getPaginationItems(
  currentPage: number,
  totalPages: number,
  siblingCount: number = 1
): PaginationItem[] {
  const safeTotal = Math.max(1, Math.floor(totalPages));
  const safeCurrent = Math.max(1, Math.min(Math.floor(currentPage), safeTotal));

  if (safeTotal <= 7) {
    return Array.from({ length: safeTotal }, (_, i) => ({
      type: 'page',
      page: i + 1,
    }));
  }

  const pages = new Set<number>([1, safeTotal]);

  // Show at least 1, 2, 3, 4 near the beginning and last 4 near the end
  if (safeCurrent <= 3) {
    pages.add(2);
    pages.add(3);
    pages.add(4);
  } else if (safeCurrent >= safeTotal - 2) {
    pages.add(safeTotal - 3);
    pages.add(safeTotal - 2);
    pages.add(safeTotal - 1);
  } else {
    for (let p = safeCurrent - siblingCount; p <= safeCurrent + siblingCount; p += 1) {
      if (p > 1 && p < safeTotal) pages.add(p);
    }
  }

  const sorted = [...pages].filter((p) => p >= 1 && p <= safeTotal).sort((a, b) => a - b);
  const items: PaginationItem[] = [];

  for (let i = 0; i < sorted.length; i += 1) {
    const p = sorted[i];
    if (i > 0) {
      const prev = sorted[i - 1];
      if (p - prev === 2) {
        items.push({ type: 'page', page: prev + 1 });
      } else if (p - prev > 2) {
        items.push({ type: 'ellipsis', key: `gap-${prev}-${p}` });
      }
    }
    items.push({ type: 'page', page: p });
  }

  return items;
}
