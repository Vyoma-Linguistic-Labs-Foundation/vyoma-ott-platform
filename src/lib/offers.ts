/**
 * Offers & coupons: pure rules (no database), shared by the subscribe page, the server actions
 * and the admin page.
 *
 * How an offer works: Razorpay applies the discount to the first `cycles` payments of the
 * subscription (a "Limited number of cycles" Subscription Offer, linked via razorpayOfferId).
 * The Razorpay plan and the UPI/card mandate stay at the normal price, so after the discounted
 * payments the subscription simply continues at the normal price. Only new INR subscriptions
 * get offers (not upgrades, not USD: Razorpay Subscription Offers are India-only).
 */

export type OfferDiscountType = 'PERCENT' | 'FLAT';
export type OfferEligibility = 'ALL' | 'NEW' | 'FREE';

export interface OfferRules {
  id: string;
  name: string;
  displayText?: string | null;
  code?: string | null;
  razorpayOfferId: string;
  discountType: string;
  discountValue: number;
  cycles: number;
  paymentMethod?: string;
  plans: string;
  eligibility: string;
  startsAt?: Date | string | null;
  endsAt?: Date | string | null;
  maxRedemptions?: number | null;
  perUserLimit: number;
  active: boolean;
}

export interface OfferContext {
  planName: string;
  interval: string;
  currency: string;
  isUpgrade: boolean;
  /** User is currently on the Free plan */
  isFreeUser: boolean;
  /** User has never paid for a plan before */
  isNewCustomer: boolean;
  /** Redeemed uses of this offer, all customers */
  totalRedemptions: number;
  /** Redeemed uses of this offer by this user */
  userRedemptions: number;
  now: Date;
}

export const OFFER_PLAN_KEYS = ['GOLD_MONTHLY', 'GOLD_YEARLY', 'PLATINUM_MONTHLY', 'PLATINUM_YEARLY'] as const;

/** Razorpay refuses offers that bring a payment to ₹1 or less. */
export const MIN_CHARGE_INR = 2;

export function normalizeOfferCode(raw: string | null | undefined): string {
  return (raw || '').trim().toUpperCase().replace(/\s+/g, '');
}

export function planKey(planName: string, interval: string): string {
  return `${planName.trim().toUpperCase()}_${interval.trim().toUpperCase()}`;
}

export function parseOfferPlans(plans: string | null | undefined): string[] {
  return (plans || '')
    .split(',')
    .map((p) => p.trim().toUpperCase())
    .filter(Boolean);
}

/** Price of one discounted payment, rounded to the rupee like Razorpay amounts we show. */
export function discountedPrice(offer: Pick<OfferRules, 'discountType' | 'discountValue'>, listPrice: number): number {
  const value = Number(offer.discountValue) || 0;
  const raw = offer.discountType === 'FLAT' ? listPrice - value : listPrice * (1 - value / 100);
  return Math.max(0, Math.round(raw * 100) / 100);
}

export function describeOfferDiscount(offer: Pick<OfferRules, 'discountType' | 'discountValue' | 'cycles'>, intervalLabel = 'payment'): string {
  const amount = offer.discountType === 'FLAT' ? `₹${offer.discountValue} off` : `${offer.discountValue}% off`;
  const cycles = Math.max(1, offer.cycles);
  return cycles === 1 ? `${amount} your first ${intervalLabel}` : `${amount} your first ${cycles} ${intervalLabel}s`;
}

/** Problems with an offer's own settings (used by the admin form). Empty = valid. */
export function validateOfferSettings(input: {
  name: string;
  code?: string | null;
  razorpayOfferId: string;
  discountType: string;
  discountValue: number;
  cycles: number;
  paymentMethod?: string;
  plans: string[];
  eligibility: string;
  startsAt?: Date | null;
  endsAt?: Date | null;
  maxRedemptions?: number | null;
  perUserLimit: number;
}): Record<string, string> {
  const errors: Record<string, string> = {};
  if (!input.name.trim()) errors.name = 'Enter a name.';
  if (input.code != null && input.code !== '' && !/^[A-Z0-9_-]{3,30}$/.test(input.code)) {
    errors.code = 'Use 3-30 letters, numbers, - or _ (no spaces).';
  }
  if (!/^offer_[A-Za-z0-9]+$/.test(input.razorpayOfferId.trim())) {
    errors.razorpayOfferId = 'Paste the Razorpay offer ID (starts with offer_).';
  }
  if (input.discountType !== 'PERCENT' && input.discountType !== 'FLAT') {
    errors.discountType = 'Choose percentage or flat amount.';
  }
  if (!Number.isFinite(input.discountValue) || input.discountValue <= 0) {
    errors.discountValue = 'Enter a discount greater than 0.';
  } else if (input.discountType === 'PERCENT' && input.discountValue >= 100) {
    errors.discountValue = 'A percentage discount must be below 100.';
  }
  if (!Number.isInteger(input.cycles) || input.cycles < 1 || input.cycles > 120) {
    errors.cycles = 'Number of discounted payments must be 1-120.';
  }
  const badPlan = input.plans.find((p) => !(OFFER_PLAN_KEYS as readonly string[]).includes(p));
  if (badPlan) errors.plans = `Unknown plan ${badPlan}.`;
  if (!['ALL', 'NEW', 'FREE'].includes(input.eligibility)) errors.eligibility = 'Choose who can use it.';
  if (input.paymentMethod != null && !['UPI', 'CARD', 'ANY'].includes(input.paymentMethod)) errors.paymentMethod = 'Choose UPI, card or both.';
  if (input.startsAt && input.endsAt && input.endsAt.getTime() <= input.startsAt.getTime()) {
    errors.endsAt = 'The end date must be after the start date.';
  }
  if (input.maxRedemptions != null && (!Number.isInteger(input.maxRedemptions) || input.maxRedemptions < 1)) {
    errors.maxRedemptions = 'Total uses must be a whole number of at least 1, or empty for unlimited.';
  }
  if (!Number.isInteger(input.perUserLimit) || input.perUserLimit < 1) {
    errors.perUserLimit = 'Uses per customer must be at least 1.';
  }
  return errors;
}

export type OfferCheck =
  | { ok: true; listPrice: number; discountedPrice: number; discountPerPayment: number }
  | { ok: false; reason: string };

/** Can this customer use this offer on this plan right now? */
export function checkOffer(offer: OfferRules, ctx: OfferContext, listPrice: number): OfferCheck {
  const toTime = (d: Date | string | null | undefined) => (d ? new Date(d).getTime() : null);
  const now = ctx.now.getTime();

  if (!offer.active) return { ok: false, reason: 'This offer is no longer available.' };
  const starts = toTime(offer.startsAt);
  const ends = toTime(offer.endsAt);
  if (starts != null && now < starts) return { ok: false, reason: 'This offer has not started yet.' };
  if (ends != null && now > ends) return { ok: false, reason: 'This offer has ended.' };
  if (ctx.currency !== 'INR') return { ok: false, reason: 'Offers are available for payments in India (INR) only.' };
  if (ctx.isUpgrade) return { ok: false, reason: 'Offers apply to new subscriptions, not upgrades.' };

  const plans = parseOfferPlans(offer.plans);
  if (plans.length && !plans.includes(planKey(ctx.planName, ctx.interval))) {
    return { ok: false, reason: 'This offer does not apply to the selected plan.' };
  }
  if (offer.eligibility === 'NEW' && !ctx.isNewCustomer) return { ok: false, reason: 'This offer is for first-time subscribers only.' };
  if (offer.eligibility === 'FREE' && !ctx.isFreeUser) return { ok: false, reason: 'This offer is for members on the Free plan only.' };
  if (offer.maxRedemptions != null && ctx.totalRedemptions >= offer.maxRedemptions) {
    return { ok: false, reason: 'This offer has been fully used.' };
  }
  if (ctx.userRedemptions >= Math.max(1, offer.perUserLimit)) {
    return { ok: false, reason: 'You have already used this offer.' };
  }
  if (!(listPrice > 0)) return { ok: false, reason: 'This plan is not available.' };

  const price = discountedPrice(offer, listPrice);
  if (price < MIN_CHARGE_INR) return { ok: false, reason: 'This offer cannot be applied to the selected plan.' };
  return { ok: true, listPrice, discountedPrice: price, discountPerPayment: Math.round((listPrice - price) * 100) / 100 };
}

/** Among automatic offers that apply, the one giving the lowest first payment. */
export function bestAutomaticOffer<T extends OfferRules>(
  offers: T[],
  contextFor: (offer: T) => OfferContext,
  listPrice: number,
): { offer: T; check: Extract<OfferCheck, { ok: true }> } | null {
  let best: { offer: T; check: Extract<OfferCheck, { ok: true }> } | null = null;
  for (const offer of offers) {
    if (offer.code) continue;
    const check = checkOffer(offer, contextFor(offer), listPrice);
    if (!check.ok) continue;
    if (!best || check.discountedPrice < best.check.discountedPrice) best = { offer, check };
  }
  return best;
}
