/**
 * Pure helpers for the visitor email sign-up (no database), shared by the server code and tests.
 */

export const LEAD_SOURCES = ['footer', 'whats-new', 'upcoming', 'category'] as const;
export type LeadSource = (typeof LEAD_SOURCES)[number];

export const LEAD_STATUS = { SUBSCRIBED: 'SUBSCRIBED', UNSUBSCRIBED: 'UNSUBSCRIBED' } as const;

const EMAIL_RE = /^[^\s@<>()[\]\\,;:"]+@[^\s@<>()[\]\\,;:"]+\.[a-z]{2,}$/i;

/** Lower-cased, trimmed email, or null when it is not a usable address. */
export function normalizeLeadEmail(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const email = raw.trim().toLowerCase();
  if (email.length < 6 || email.length > 254 || !EMAIL_RE.test(email)) return null;
  return email;
}

/** Optional display name: trimmed, collapsed spaces, at most 80 characters, no angle brackets. */
export function normalizeLeadName(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const name = raw.replace(/[<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 80);
  return name || null;
}

export function normalizeLeadSource(raw: unknown): LeadSource {
  return (LEAD_SOURCES as readonly string[]).includes(raw as string) ? (raw as LeadSource) : 'footer';
}

/** Adds an interest id once, keeping the existing order. */
export function addInterest(interests: string[], id: string | null | undefined): string[] {
  if (!id || interests.includes(id)) return interests;
  return [...interests, id];
}

/** Masks an email for logs: "ra***@gmail.com". */
export function maskEmail(email: string): string {
  const [user, domain] = email.split('@');
  return `${user.slice(0, 2)}***@${domain ?? ''}`;
}

/** One CSV cell, quoted, with spreadsheet formula injection neutralised. */
export function csvCell(value: unknown): string {
  let s = value === null || value === undefined ? '' : value instanceof Date ? value.toISOString() : String(value);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return `"${s.replace(/"/g, '""')}"`;
}
