/**
 * Plan / purchase access check for a course or episode access level.
 * Shared by the watch page, the media gate (/media/[episodeId]), the offline and video proxies
 * and the shorts feed, so they all decide the same way.
 */
export interface AccessUser {
  plan?: string | null;
  planInterval?: string | null;
  planStartedAt?: Date | string | null;
  planExpiresAt?: Date | string | null;
  purchases?: { courseId: string | null; accessRevoked?: boolean | null }[] | null;
  /** Bundles the user bought, with the courses they contain */
  bundlePurchases?: {
    expiresAt?: Date | string | null;
    accessRevoked?: boolean | null;
    bundle?: { courses?: { id: string }[] | null } | null;
  }[] | null;
}

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Billing interval of the user's plan. When it is not recorded (older or migrated accounts),
 * it is inferred from the length of the paid period: more than ~2 months is yearly. With no
 * dates at all it is treated as MONTHLY, so yearly-only content is never unlocked by default.
 */
export function effectiveInterval(user: AccessUser | null | undefined): 'MONTHLY' | 'YEARLY' {
  const recorded = (user?.planInterval || '').toUpperCase();
  if (recorded === 'YEARLY' || recorded === 'MONTHLY') return recorded;
  if (user?.planStartedAt && user?.planExpiresAt) {
    const days = (new Date(user.planExpiresAt).getTime() - new Date(user.planStartedAt).getTime()) / DAY_MS;
    if (days > 62) return 'YEARLY';
  }
  return 'MONTHLY';
}

export interface PlanCycleSummary {
  isPaid: boolean;
  interval: 'MONTHLY' | 'YEARLY' | null;
  startedAt: Date | null;
  expiresAt: Date | null;
  remainingDays: number;
  expired: boolean;
}

/**
 * Computes consistent subscription start date, end date, and remaining days
 * from `User` plan metadata (`plan`, `planInterval`, `planStartedAt`, `planExpiresAt`).
 */
export function getPlanCycleSummary(
  user:
    | (Pick<AccessUser, 'plan' | 'planInterval' | 'planStartedAt' | 'planExpiresAt'> & {
        createdAt?: Date | string | null;
      })
    | null
    | undefined,
  now: Date = new Date()
): PlanCycleSummary {
  const plan = (user?.plan || 'FREE').toUpperCase();
  if (plan === 'FREE') {
    return { isPaid: false, interval: null, startedAt: null, expiresAt: null, remainingDays: 0, expired: false };
  }

  const interval = effectiveInterval(user);
  const startedAtRaw = user?.planStartedAt || user?.createdAt || null;
  const startedAt = startedAtRaw ? new Date(startedAtRaw) : null;

  let expiresAt: Date | null = null;
  if (user?.planExpiresAt) {
    expiresAt = new Date(user.planExpiresAt);
  } else if (startedAt && Number.isFinite(startedAt.getTime())) {
    const totalDays = interval === 'YEARLY' ? 365 : 30;
    expiresAt = new Date(startedAt.getTime() + totalDays * DAY_MS);
  }

  if (!expiresAt || !Number.isFinite(expiresAt.getTime())) {
    return { isPaid: true, interval, startedAt, expiresAt: null, remainingDays: 0, expired: false };
  }

  const diffMs = expiresAt.getTime() - now.getTime();
  const remainingDays = diffMs <= 0 ? 0 : Math.ceil(diffMs / DAY_MS);
  return {
    isPaid: true,
    interval,
    startedAt: startedAt && Number.isFinite(startedAt.getTime()) ? startedAt : null,
    expiresAt,
    remainingDays,
    expired: diffMs <= 0,
  };
}

/** True when the user owns the course outright: an individual purchase or a valid bundle containing it. */
export function ownsCourse(user: AccessUser | null | undefined, courseId?: string | null): boolean {
  if (!courseId || !user) return false;
  if (user.purchases?.some(p => p.courseId === courseId && !p.accessRevoked)) return true;
  const now = Date.now();
  return Boolean(user.bundlePurchases?.some(bp =>
    !bp.accessRevoked &&
    (!bp.expiresAt || new Date(bp.expiresAt).getTime() > now) &&
    bp.bundle?.courses?.some(c => c.id === courseId)
  ));
}

const ACCESS_RANK: Record<string, number> = {
  FREE: 0, GOLD: 1, GOLD_MONTHLY: 1, GOLD_YEARLY: 2, PLATINUM: 3, PLATINUM_MONTHLY: 3, PLATINUM_YEARLY: 4, PAID: 5,
};

/** How restrictive an access level is (higher = fewer people can open it). */
export function accessRank(level: string | null | undefined): number {
  return ACCESS_RANK[level || 'FREE'] ?? 0;
}

/** The stricter of two access levels, i.e. the one a user must satisfy to open both. */
export function stricterAccessLevel(a: string | null | undefined, b: string | null | undefined): string {
  return accessRank(b) > accessRank(a) ? (b || 'FREE') : (a || 'FREE');
}

export function hasAccess(user: AccessUser | null | undefined, required: string | null | undefined, courseId?: string | null): boolean {
  if (!required || required === 'FREE') return true;

  const tier = user?.plan || 'FREE';
  const interval = effectiveInterval(user);

  // Gold Base Verification (Matches Gold or Platinum users)
  if (required === 'GOLD' || required === 'GOLD_MONTHLY') {
    return tier === 'GOLD' || tier === 'PLATINUM';
  }
  if (required === 'GOLD_YEARLY') {
    if (tier === 'PLATINUM') return true; // Platinum overrides Gold Year
    return tier === 'GOLD' && interval === 'YEARLY';
  }

  // Platinum Base Verification (Matches Platinum users only)
  if (required === 'PLATINUM' || required === 'PLATINUM_MONTHLY') {
    return tier === 'PLATINUM';
  }
  if (required === 'PLATINUM_YEARLY') {
    return tier === 'PLATINUM' && interval === 'YEARLY';
  }

  // Individual Course Checkout Verification (own purchase or a bundle that contains the course)
  if (required === 'PAID') {
    return ownsCourse(user, courseId);
  }

  return false;
}
