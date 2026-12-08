/**
 * Shared by Admin → Users → Sign-ups by Source and the User & Role Management list, so a row in
 * the report and the filtered user list it links to always mean exactly the same set of users.
 */

export const SIGNUP_PERIODS = [
  { id: '7d', label: '7 days', days: 7 },
  { id: '30d', label: '30 days', days: 30 },
  { id: '90d', label: '90 days', days: 90 },
  { id: '12m', label: '12 months', days: 365 },
  { id: 'all', label: 'All time', days: 0 },
] as const;

export type SignupPeriodId = (typeof SIGNUP_PERIODS)[number]['id'];

/** URL value meaning "this field is empty" (e.g. accounts with no tracked source). */
export const NOT_TRACKED_PARAM = '__none__';

/** Start of the period, or null for all time / unknown ids. */
export function periodStart(id: string | undefined | null): Date | null {
  const period = SIGNUP_PERIODS.find(p => p.id === id);
  if (!period || period.days <= 0) return null;
  return new Date(Date.now() - period.days * 24 * 60 * 60 * 1000);
}

export function periodLabel(id: string | undefined | null): string | null {
  return SIGNUP_PERIODS.find(p => p.id === id)?.label ?? null;
}

/**
 * Link from a report row to the matching users. Medium and campaign are always included
 * (NOT_TRACKED_PARAM when empty) so the list matches the row exactly.
 */
export function sourceListHref(opts: {
  source: string;
  medium?: string | null;
  campaign?: string | null;
  period?: string | null;
}): string {
  const params = new URLSearchParams();
  params.set('role', 'USER'); // the report only counts customer accounts
  params.set('source', opts.source);
  if (opts.source !== NOT_TRACKED_PARAM) {
    params.set('medium', opts.medium || NOT_TRACKED_PARAM);
    params.set('campaign', opts.campaign || NOT_TRACKED_PARAM);
  }
  if (opts.period && opts.period !== 'all') params.set('joined', opts.period);
  return `/admin/users?${params.toString()}`;
}

/** Prisma where-conditions for the source filters in the users list URL. */
export function signupSourceWhere(sp: {
  source?: string;
  medium?: string;
  campaign?: string;
  joined?: string;
}): Record<string, unknown> {
  const where: Record<string, unknown> = {};
  // Exact match, like the report's grouping ("Instagram" and "instagram" are separate rows there)
  const field = (value: string | undefined) => (value === NOT_TRACKED_PARAM ? null : value);

  const source = sp.source?.trim();
  if (source) where.signupSource = field(source);
  if (sp.medium !== undefined && sp.medium !== '') where.signupMedium = field(sp.medium.trim());
  if (sp.campaign !== undefined && sp.campaign !== '') where.signupCampaign = field(sp.campaign.trim());

  const since = periodStart(sp.joined);
  if (since) where.createdAt = { gte: since };
  return where;
}
