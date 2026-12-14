import type { PlanCycleSummary } from './access';

export const ALLOWED_USER_PAGE_SIZES = [50, 100, 250, 500, 1000] as const;

export type UsersDirectoryFilterInput = {
  plan?: string;
  planStatus?: string;
  role?: string;
  q?: string;
  region?: string;
  source?: string;
  medium?: string;
  campaign?: string;
  joined?: string;
};

export function normalizeUsersPageSize(raw?: string | number | null): number {
  const n = typeof raw === 'number' ? raw : parseInt(String(raw || '100'), 10);
  if (ALLOWED_USER_PAGE_SIZES.includes(n as (typeof ALLOWED_USER_PAGE_SIZES)[number])) {
    return n;
  }
  return 100;
}

export function buildAdminUsersWhere(
  filters: UsersDirectoryFilterInput & { sourceWhere?: Record<string, any> },
  now: Date = new Date()
): Record<string, any> {
  const andConditions: Record<string, any>[] = [];
  if (filters.sourceWhere && Object.keys(filters.sourceWhere).length > 0) {
    andConditions.push(filters.sourceWhere);
  }

  const filterPlan = (filters.plan || '').trim().toUpperCase();
  if (filterPlan === 'PAID') {
    andConditions.push({ plan: { in: ['GOLD', 'PLATINUM'] } });
  } else if (filterPlan === 'FREE' || filterPlan === 'GOLD' || filterPlan === 'PLATINUM') {
    andConditions.push({ plan: filterPlan });
  }

  const filterStatus = (filters.planStatus || '').trim().toUpperCase();
  if (filterStatus === 'ACTIVE') {
    andConditions.push({
      plan: { in: ['GOLD', 'PLATINUM'] },
      OR: [{ planExpiresAt: null }, { planExpiresAt: { gt: now } }],
    });
  } else if (filterStatus === 'EXPIRING_SOON') {
    const soon = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
    andConditions.push({
      plan: { in: ['GOLD', 'PLATINUM'] },
      planExpiresAt: { gt: now, lte: soon },
    });
  } else if (filterStatus === 'EXPIRED') {
    andConditions.push({
      plan: { in: ['GOLD', 'PLATINUM'] },
      planExpiresAt: { lte: now },
    });
  }

  const filterRole = (filters.role || '').trim().toUpperCase();
  if (filterRole) {
    andConditions.push({ role: filterRole });
  }

  const filterRegion = (filters.region || '').trim().toUpperCase();
  if (filterRegion === 'DOMESTIC') {
    andConditions.push({ country: 'IN' });
  } else if (filterRegion === 'ABROAD') {
    andConditions.push({ country: { not: 'IN' } });
  }

  const searchQuery = (filters.q || '').trim();
  if (searchQuery) {
    andConditions.push({
      OR: [
        { email: { contains: searchQuery, mode: 'insensitive' } },
        { name: { contains: searchQuery, mode: 'insensitive' } },
      ],
    });
  }

  if (andConditions.length === 0) return {};
  if (andConditions.length === 1) return andConditions[0];
  return { AND: andConditions };
}

export function formatIstDate(date: Date | string | null | undefined): string {
  if (!date) return '–';
  const dt = date instanceof Date ? date : new Date(date);
  if (!Number.isFinite(dt.getTime())) return '–';
  return dt.toLocaleDateString('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export interface FormattedUserDirectoryRow {
  id: string;
  name: string;
  email: string;
  role: string;
  plan: string;
  interval: 'MONTHLY' | 'YEARLY' | null;
  isPaid: boolean;
  expired: boolean;
  remainingDays: number;
  startDateLabel: string;
  endDateLabel: string;
  joinedDateLabel: string;
  statusLabel: string;
  country: string;
  signupSource: string | null;
  signupMedium: string | null;
  signupCampaign: string | null;
}

export function formatUserDirectoryRow(
  user: {
    id: string;
    name: string | null;
    email: string;
    role: string;
    plan: string;
    planInterval: string | null;
    planStartedAt: Date | string | null;
    planExpiresAt: Date | string | null;
    createdAt: Date | string;
    country: string;
    signupSource?: string | null;
    signupMedium?: string | null;
    signupCampaign?: string | null;
  },
  cycle: PlanCycleSummary
): FormattedUserDirectoryRow {
  const plan = (user.plan || 'FREE').toUpperCase();

  let statusLabel = 'Free Tier';
  if (cycle.isPaid) {
    if (cycle.expired) {
      statusLabel = 'Expired';
    } else if (cycle.expiresAt) {
      statusLabel = `Active (${cycle.remainingDays}d left)`;
    } else {
      statusLabel = 'Active';
    }
  }

  return {
    id: user.id,
    name: user.name?.trim() || 'Anonymous',
    email: user.email,
    role: user.role || 'USER',
    plan,
    interval: cycle.interval,
    isPaid: cycle.isPaid,
    expired: cycle.expired,
    remainingDays: cycle.remainingDays,
    startDateLabel: cycle.isPaid ? formatIstDate(cycle.startedAt) : '–',
    endDateLabel: cycle.isPaid ? formatIstDate(cycle.expiresAt) : '–',
    joinedDateLabel: formatIstDate(user.createdAt),
    statusLabel,
    country: user.country || 'IN',
    signupSource: user.signupSource || null,
    signupMedium: user.signupMedium || null,
    signupCampaign: user.signupCampaign || null,
  };
}
