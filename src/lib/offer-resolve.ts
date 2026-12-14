import prisma from './prisma';
import {
  bestAutomaticOffer,
  checkOffer,
  normalizeOfferCode,
  planKey,
  type OfferCheck,
  type OfferContext,
} from './offers';

export interface ResolvedOffer {
  offerId: string;
  name: string;
  displayText: string | null;
  code: string | null;
  razorpayOfferId: string;
  cycles: number;
  paymentMethod: string;
  listPrice: number;
  discountedPrice: number;
  discountPerPayment: number;
}

export type OfferResolution =
  | { ok: true; offer: ResolvedOffer }
  | { ok: false; reason: string }
  | { ok: null }; // no code entered and no automatic offer applies

/** Paid for a plan before (first subscription payment or a renewal)? */
async function hasPaidBefore(userId: string): Promise<boolean> {
  const n = await prisma.telemetryEvent.count({
    where: { userId, eventType: { in: ['PLAN_UPGRADE', 'AUTO_RENEWAL'] } },
  });
  return n > 0;
}

async function redemptionCounts(offerId: string, userId: string) {
  const [total, mine] = await Promise.all([
    prisma.offerRedemption.count({ where: { offerId, status: 'REDEEMED' } }),
    prisma.offerRedemption.count({ where: { offerId, userId, status: 'REDEEMED' } }),
  ]);
  return { total, mine };
}

/**
 * Finds the offer for a checkout: the one matching `code`, or with no code the best automatic
 * offer. Everything is checked on the server; the browser only sends the code.
 */
export async function resolveOfferForCheckout(input: {
  user: { id: string; plan?: string | null };
  code?: string | null;
  planName: string;
  interval: string;
  currency: string;
  isUpgrade: boolean;
  listPrice: number;
}): Promise<OfferResolution> {
  const code = normalizeOfferCode(input.code);
  const now = new Date();
  const isFreeUser = !input.user.plan || input.user.plan === 'FREE';
  const isNewCustomer = !(await hasPaidBefore(input.user.id));

  const contextFor = async (offerId: string): Promise<OfferContext> => {
    const counts = await redemptionCounts(offerId, input.user.id);
    return {
      planName: input.planName,
      interval: input.interval,
      currency: input.currency,
      isUpgrade: input.isUpgrade,
      isFreeUser,
      isNewCustomer,
      totalRedemptions: counts.total,
      userRedemptions: counts.mine,
      now,
    };
  };

  const toResolved = (offer: any, check: Extract<OfferCheck, { ok: true }>): ResolvedOffer => ({
    offerId: offer.id,
    name: offer.name,
    displayText: offer.displayText ?? null,
    code: offer.code ?? null,
    razorpayOfferId: offer.razorpayOfferId,
    cycles: Math.max(1, offer.cycles),
    paymentMethod: offer.paymentMethod || 'UPI',
    listPrice: check.listPrice,
    discountedPrice: check.discountedPrice,
    discountPerPayment: check.discountPerPayment,
  });

  if (code) {
    const offer = await prisma.offer.findUnique({ where: { code } });
    if (!offer) return { ok: false, reason: 'This code is not valid.' };
    const check = checkOffer(offer, await contextFor(offer.id), input.listPrice);
    return check.ok ? { ok: true, offer: toResolved(offer, check) } : { ok: false, reason: check.reason };
  }

  // Automatic offers: only worth looking up for checkouts that can take an offer at all
  if (input.currency !== 'INR' || input.isUpgrade) return { ok: null };
  const automatic = await prisma.offer.findMany({
    where: {
      code: null,
      active: true,
      OR: [{ startsAt: null }, { startsAt: { lte: now } }],
      AND: [{ OR: [{ endsAt: null }, { endsAt: { gte: now } }] }],
    },
  });
  if (!automatic.length) return { ok: null };
  const contexts = new Map<string, OfferContext>();
  for (const o of automatic) contexts.set(o.id, await contextFor(o.id));
  const best = bestAutomaticOffer(automatic, (o) => contexts.get(o.id)!, input.listPrice);
  return best ? { ok: true, offer: toResolved(best.offer, best.check) } : { ok: null };
}

export { planKey };
