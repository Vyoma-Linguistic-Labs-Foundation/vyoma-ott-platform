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
