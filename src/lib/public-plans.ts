/**
 * Strict filtering for public subscription & gift plans so QA/test or internal
 * plans configured in Admin never leak into `/gift`, `/subscribe`, checkout, or LLM feeds.
 */

export interface PlanRecordLike {
  name?: string | null;
  interval?: string | null;
  priceINR?: number | null;
  priceUSD?: number | null;
}

const PUBLIC_MEMBERSHIP_NAMES = new Set(['GOLD', 'PLATINUM']);
const PUBLIC_MEMBERSHIP_INTERVALS = new Set(['MONTHLY', 'YEARLY']);
const TEST_PLAN_PATTERN =
  /(?:^|[_\s-])(qa|test|testing|sandbox|staging|internal|debug|dummy|sample|demo|dev)(?:$|[_\s-])/i;

export function isTestingOrInternalPlanName(name?: string | null): boolean {
  const normalized = (name || '').trim();
  if (!normalized) return true;
  if (normalized.toUpperCase() === 'FREE') return true;
  return TEST_PLAN_PATTERN.test(normalized);
}

export function isPublicMembershipPlan(plan: PlanRecordLike): boolean {
  const name = (plan.name || '').trim().toUpperCase();
  const interval = (plan.interval || '').trim().toUpperCase();
  if (isTestingOrInternalPlanName(name)) return false;
  if (!PUBLIC_MEMBERSHIP_NAMES.has(name)) return false;
  if (!PUBLIC_MEMBERSHIP_INTERVALS.has(interval)) return false;
  return true;
}

export function filterPublicGiftPlans<T extends PlanRecordLike>(plans: T[]): T[] {
  const seen = new Set<string>();
  const result: T[] = [];

  for (const plan of plans) {
    if (!isPublicMembershipPlan(plan)) continue;
    const key = `${(plan.name || '').trim().toUpperCase()}_${(plan.interval || '').trim().toUpperCase()}`;
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(plan);
  }

  return result;
}

export function getGiftPlanMonths(interval?: string | null): number {
  switch ((interval || '').trim().toUpperCase()) {
    case 'YEARLY':
      return 12;
    case 'QUARTERLY':
      return 3;
    default:
      return 1;
  }
}

export const DEFAULT_PUBLIC_PLANS = [
  { name: 'GOLD', interval: 'MONTHLY', priceINR: 39, priceUSD: 3 },
  { name: 'GOLD', interval: 'YEARLY', priceINR: 390, priceUSD: 25 },
  { name: 'PLATINUM', interval: 'MONTHLY', priceINR: 49, priceUSD: 5 },
  { name: 'PLATINUM', interval: 'YEARLY', priceINR: 490, priceUSD: 50 },
] as const;
