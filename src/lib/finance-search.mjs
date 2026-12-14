/**
 * Multi-token, case-insensitive AND search across arbitrary financial fields.
 * Every whitespace-separated token in `query` must appear in the concatenated haystack.
 * @param {Array<unknown>} fields
 * @param {string | null | undefined} [query]
 * @returns {boolean}
 */
export function matchesFinanceSearch(fields, query) {
  const clean = (query || '').trim().toLowerCase();
  if (!clean) return true;

  const tokens = clean.split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return true;

  const haystack = fields
    .map((f) => (f === null || f === undefined ? '' : String(f)))
    .join(' ')
    .toLowerCase();

  return tokens.every((tok) => haystack.includes(tok));
}
