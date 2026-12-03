export interface PlanPriceRecord {
  id?: string;
  name: string;
  interval: string;
  priceINR: number;
  priceUSD: number;
}

export interface ProrationUserContext {
  plan?: string | null;
  planInterval?: string | null;
  planStartedAt?: string | Date | null;
  planExpiresAt?: string | Date | null;
  createdAt?: string | Date | null;
}

export type UpgradePricingMode = 'PRORATED' | 'FLAT';

export interface ProrationResult {
  isUpgrade: boolean;
  hasActivePaidPlan: boolean;
  isSameIntervalUpgrade: boolean;
  keepsCurrentExpiry: boolean;
  currentPlan: string;
  currentInterval: string;
  targetPlan: string;
  targetInterval: string;
  currency: 'INR' | 'USD';
  oldPrice: number;
  newPrice: number;
  currentDays: number;
  targetDays: number;
  daysUsed: number;
  remainingDays: number;
  dailyOld: number;
  dailyNew: number;
  unusedCredit: number;
  newProRatedCost: number;
  proratedDue: number;
  flatDifference: number;
  effectiveDue: number;
}

export function getDaysForInterval(interval?: string | null): number {
  switch ((interval || 'MONTHLY').toUpperCase()) {
    case 'YEARLY':
      return 365;
    case 'QUARTERLY':
      return 90;
    case 'MONTHLY':
      return 30;
    case 'WEEKLY':
      return 7;
    case 'DAILY':
      return 1;
    default:
      return 30;
  }
}

export function getPlanTierRank(planName?: string | null): number {
  switch ((planName || 'FREE').toUpperCase()) {
    case 'PLATINUM':
      return 2;
    case 'GOLD':
      return 1;
    default:
      return 0;
  }
}

export function getDefaultPlanPrice(
  name: string,
  interval: string,
  currency: 'INR' | 'USD'
): number {
  const n = name.toUpperCase();
  const inv = interval.toUpperCase();
  if (n === 'GOLD') {
    if (currency === 'USD') return inv === 'YEARLY' ? 25 : 3;
    return inv === 'YEARLY' ? 390 : 39;
  }
  if (n === 'PLATINUM') {
    if (currency === 'USD') return inv === 'YEARLY' ? 50 : 5;
    return inv === 'YEARLY' ? 490 : 49;
  }
  return 0;
}

export function resolvePlanPrice(
  name: string,
  interval: string,
  currency: 'INR' | 'USD',
  plans: PlanPriceRecord[],
  fallbackPlan?: PlanPriceRecord | null
): number {
  const n = name.toUpperCase();
  const inv = interval.toUpperCase();
  const match = plans.find(
    (p) => p.name.toUpperCase() === n && p.interval.toUpperCase() === inv
  ) || (fallbackPlan && fallbackPlan.name.toUpperCase() === n && fallbackPlan.interval.toUpperCase() === inv ? fallbackPlan : null);

  if (match) {
    const val = currency === 'USD' ? match.priceUSD : match.priceINR;
    if (typeof val === 'number' && val > 0) return val;
  }
  return getDefaultPlanPrice(n, inv, currency);
}

function roundMoney(value: number): number {
  return Math.round(value * 100) / 100;
}

/**
 * Computes exact, deterministic subscription upgrade proration across client and server.
 * - Same-interval upgrades (e.g., GOLD YEARLY ₹390 -> PLATINUM YEARLY ₹490):
 *   - PRORATED: pays daily difference for remaining days of current cycle; keeps current expiry.
 *   - FLAT: pays flat difference (newPrice - oldPrice, e.g. ₹100); keeps current expiry.
 * - Interval upgrades (e.g., GOLD MONTHLY -> PLATINUM YEARLY):
 *   - Deducts unused credit of current monthly cycle from full yearly price; starts new 365-day cycle.
 */
export function computePlanProration(params: {
  user?: ProrationUserContext | null;
  targetPlanName: string;
  targetInterval: string;
  plans: PlanPriceRecord[];
  currency: 'INR' | 'USD';
  pricingMode?: UpgradePricingMode;
  targetPlanRecord?: PlanPriceRecord | null;
  nowMs?: number;
}): ProrationResult {
  const nowMs = params.nowMs ?? Date.now();
  const mode: UpgradePricingMode = params.pricingMode || 'PRORATED';
  const currentPlan = (params.user?.plan || 'FREE').toUpperCase();
  const currentInterval = (params.user?.planInterval || 'YEARLY').toUpperCase();
  const targetPlan = params.targetPlanName.toUpperCase();
  const targetInterval = params.targetInterval.toUpperCase();

  const currentDays = getDaysForInterval(currentInterval);
  const targetDays = getDaysForInterval(targetInterval);
  const oldPrice = currentPlan === 'FREE' ? 0 : resolvePlanPrice(currentPlan, currentInterval, params.currency, params.plans);
  const newPrice = resolvePlanPrice(targetPlan, targetInterval, params.currency, params.plans, params.targetPlanRecord);

  // Determine remaining days from planExpiresAt first (authoritative), else planStartedAt / createdAt
  let remainingDays = 0;
  let hasActivePaidPlan = false;

  if (currentPlan !== 'FREE') {
    if (params.user?.planExpiresAt) {
      const expiresAtMs = new Date(params.user.planExpiresAt).getTime();
      if (!Number.isNaN(expiresAtMs) && expiresAtMs > nowMs) {
        hasActivePaidPlan = true;
        const rawDaysLeft = Math.ceil((expiresAtMs - nowMs) / (1000 * 60 * 60 * 24));
        remainingDays = Math.max(1, Math.min(currentDays, rawDaysLeft));
      }
    } else if (params.user?.planStartedAt || params.user?.createdAt) {
      const refMs = new Date((params.user.planStartedAt || params.user.createdAt) as string | Date).getTime();
      if (!Number.isNaN(refMs)) {
        const elapsedDays = Math.max(0, Math.floor((nowMs - refMs) / (1000 * 60 * 60 * 24)));
        remainingDays = Math.max(0, currentDays - elapsedDays);
        hasActivePaidPlan = remainingDays > 0;
      }
    }
  }

  const isHigherTier = getPlanTierRank(targetPlan) > getPlanTierRank(currentPlan);
  const isLongerIntervalSameTier = targetPlan === currentPlan && targetDays > currentDays;
  const isUpgrade =
    hasActivePaidPlan &&
    oldPrice > 0 &&
    newPrice > oldPrice &&
    (isHigherTier || isLongerIntervalSameTier);

  if (!isUpgrade) {
    return {
      isUpgrade: false,
      hasActivePaidPlan,
      isSameIntervalUpgrade: false,
      keepsCurrentExpiry: false,
      currentPlan,
      currentInterval,
      targetPlan,
      targetInterval,
      currency: params.currency,
      oldPrice,
      newPrice,
      currentDays,
      targetDays,
      daysUsed: 0,
      remainingDays: hasActivePaidPlan ? remainingDays : targetDays,
      dailyOld: 0,
      dailyNew: roundMoney(newPrice / targetDays),
      unusedCredit: 0,
      newProRatedCost: newPrice,
      proratedDue: newPrice,
      flatDifference: newPrice,
      effectiveDue: newPrice,
    };
  }

  const daysUsed = Math.max(0, currentDays - remainingDays);
  const dailyOld = oldPrice / currentDays;
  const dailyNew = newPrice / targetDays;
  const unusedCredit = roundMoney(dailyOld * remainingDays);
  const isSameIntervalUpgrade = targetDays === currentDays;

  let newProRatedCost: number;
  let proratedDue: number;
  let keepsCurrentExpiry: boolean;

  if (isSameIntervalUpgrade) {
    newProRatedCost = roundMoney(dailyNew * remainingDays);
    proratedDue = Math.max(1, roundMoney(newProRatedCost - unusedCredit));
    keepsCurrentExpiry = true;
  } else {
    // Upgrading from shorter cycle (e.g. Monthly) to longer cycle (Yearly) -> credit unused monthly balance toward a full new year
    newProRatedCost = newPrice;
    proratedDue = Math.max(1, roundMoney(newPrice - unusedCredit));
    keepsCurrentExpiry = false;
  }

  const flatDifference = Math.max(1, roundMoney(newPrice - oldPrice));
  const effectiveDue = mode === 'FLAT' ? flatDifference : proratedDue;

  return {
    isUpgrade: true,
    hasActivePaidPlan,
    isSameIntervalUpgrade,
    keepsCurrentExpiry,
    currentPlan,
    currentInterval,
    targetPlan,
    targetInterval,
    currency: params.currency,
    oldPrice,
    newPrice,
    currentDays,
    targetDays,
    daysUsed,
    remainingDays,
    dailyOld: roundMoney(dailyOld),
    dailyNew: roundMoney(dailyNew),
    unusedCredit,
    newProRatedCost,
    proratedDue,
    flatDifference,
    effectiveDue,
  };
}
