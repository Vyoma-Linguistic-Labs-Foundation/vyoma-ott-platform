/** Validation for Admin → Subscriptions "Add New Subscription Plan" (pure; shared by form, server and tests). */

export type PlanFormValues = { name: string; interval: string; priceINR: string; priceUSD: string };
export type PlanFormErrors = Partial<Record<keyof PlanFormValues, string>>;

export const PLAN_INTERVALS = ['MONTHLY', 'YEARLY', 'QUARTERLY', 'WEEKLY', 'DAILY'] as const;

function price(raw: string, label: string): string | undefined {
  if (!raw.trim()) return `${label} price is required.`;
  const n = Number(raw);
  if (!Number.isFinite(n) || n <= 0) return `${label} price must be a number greater than 0.`;
  if (Math.round(n * 100) !== n * 100) return `${label} price can have at most 2 decimals.`;
  return undefined;
}

/** Every problem at once, keyed by field (empty object = valid). */
export function validatePlanForm(v: PlanFormValues): PlanFormErrors {
  const e: PlanFormErrors = {};
  const name = v.name.trim();
  if (!name) e.name = 'Plan name is required.';
  else if (!/^[A-Za-z][A-Za-z0-9 _-]{1,29}$/.test(name)) e.name = 'Use 2-30 letters, numbers, spaces, - or _ (start with a letter).';
  if (!(PLAN_INTERVALS as readonly string[]).includes(v.interval.toUpperCase())) e.interval = 'Choose a billing cycle.';
  const inr = price(v.priceINR, 'Domestic (INR)');
  if (inr) e.priceINR = inr;
  const usd = price(v.priceUSD, 'Abroad (USD)');
  if (usd) e.priceUSD = usd;
  return e;
}
