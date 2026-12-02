/**
 * Plan / purchase access check for a course or episode access level.
 * Shared by the watch page and the media gate (/media/[episodeId]) so both decide the same way.
 */
export interface AccessUser {
  plan?: string | null;
  planInterval?: string | null;
  purchases?: { courseId: string | null }[] | null;
}

export function hasAccess(user: AccessUser | null | undefined, required: string | null | undefined, courseId?: string | null): boolean {
  if (!required || required === 'FREE') return true;

  const tier = user?.plan || 'FREE';
  const interval = user?.planInterval || 'YEARLY';

  // ABROAD / International members hold full PLATINUM-equivalent access
  if (tier === 'ABROAD') return true;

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

  // Individual Course Checkout Verification
  if (required === 'PAID') {
    return user?.purchases?.some(p => p.courseId === courseId) || false;
  }

  return false;
}
