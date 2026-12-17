import { getRazorpayClient } from './razorpay';
import { withPaymentLock } from './payments';
import { cancelReplacedSubscription } from './subscription-cancel';
import { computePlanProration, type UpgradePricingMode } from './proration';
import { sendPurchaseSuccess } from './mail';
import { syncContact, trackEvent } from './mailmodo';

/**
 * Applies a VERIFIED first payment of a plan subscription to the user it was created for.
 * Called by activateSubscription (browser checkout) and by the Razorpay webhook (when the
 * browser never came back). Both take the same lock and check the same "already bound?"
 * condition, so the plan is granted exactly once.
 *
 * `notes` are the subscription notes written by createRazorpaySubscription:
 * kind=PLAN, userId, planName, interval, upgradeMode, isUpgrade, firstChargeSubunits.
 *
 * Returns true when this call granted the plan, false when it was already active.
 */
export async function applyVerifiedSubscription(input: {
  userId: string;
  subscriptionId: string;
  paymentId: string;
  /** Major units actually paid */
  amount: number;
  currency: string;
  exchangeRate?: number;
  inrAmount?: number;
  fxSource?: string;
  gatewayFee?: number;
  gatewayTax?: number;
  paymentMethod?: string | null;
  notes: Record<string, string>;
}): Promise<boolean> {
  const { userId, subscriptionId: razorpaySubscriptionId, notes } = input;
  const newPlan = notes.planName;
  const interval = notes.interval;
  const pricingMode: UpgradePricingMode = notes.upgradeMode === 'FLAT' ? 'FLAT' : 'PRORATED';

  if (notes.kind !== 'PLAN' || notes.userId !== userId || !newPlan || !interval) {
    throw new Error(`Subscription ${razorpaySubscriptionId} does not belong to user ${userId}.`);
  }

  const applied = await withPaymentLock(razorpaySubscriptionId, async (tx) => {
    const user = await tx.user.findUnique({ where: { id: userId } });
    if (!user) throw new Error("Target user not found.");

    // Already active (second call, or the other path got here first): nothing more to grant
    if (user.razorpaySubscriptionId === razorpaySubscriptionId) return null;

    const oldPlan = user.plan || 'FREE';
    const oldSubscriptionId = user.razorpaySubscriptionId;

    const allPlans = await tx.plan.findMany().catch(() => []);
    const currency: 'INR' | 'USD' = (input.currency || 'INR').toUpperCase() === 'USD' ? 'USD' : 'INR';
    const planRecord = allPlans.find(
      (p) => p.name.toUpperCase() === newPlan.toUpperCase() && p.interval.toUpperCase() === interval.toUpperCase()
    ) || null;

    const proration = computePlanProration({
      user,
      targetPlanName: newPlan,
      targetInterval: interval,
      plans: allPlans,
      currency,
      pricingMode,
      targetPlanRecord: planRecord,
    });

    const daysToAdd = interval.toUpperCase() === 'YEARLY' ? 365 : 30;
    const now = new Date();
    const isUpgradeTransition = notes.isUpgrade === 'true';

    let newExpiry: Date;
    let newStartedAt: Date;

    if (isUpgradeTransition && proration.keepsCurrentExpiry && user.planExpiresAt && new Date(user.planExpiresAt).getTime() > now.getTime()) {
      // Same-interval mid-cycle upgrade (e.g. Gold Yearly -> Platinum Yearly):
      // Keep the remaining days of the existing cycle; the new recurring sub_... starts automatically at planExpiresAt.
      newExpiry = new Date(user.planExpiresAt);
      newStartedAt = user.planStartedAt ? new Date(user.planStartedAt) : now;
    } else if (isUpgradeTransition) {
      // Longer-interval upgrade (e.g. Monthly -> Yearly with unused credit deducted):
      // Start a fresh full cycle from today; new recurring sub_... starts in +365 days.
      newExpiry = new Date(now.getTime() + daysToAdd * 24 * 60 * 60 * 1000);
      newStartedAt = now;
    } else {
      // Standard new subscription: extend from future expiry or now
      let baseTime = now.getTime();
      if (user.planExpiresAt && new Date(user.planExpiresAt).getTime() > now.getTime()) {
        baseTime = new Date(user.planExpiresAt).getTime();
      }
      newExpiry = new Date(baseTime + daysToAdd * 24 * 60 * 60 * 1000);
      newStartedAt = oldPlan !== 'FREE' && user.planStartedAt ? new Date(user.planStartedAt) : now;
    }

    // Persist new plan + new mandate ID BEFORE cancelling old mandate so incoming cancel webhooks cannot touch new plan
    await tx.user.update({
      where: { id: user.id },
      data: {
        plan: newPlan,
        planInterval: interval,
        razorpaySubscriptionId: razorpaySubscriptionId,
        planStartedAt: newStartedAt,
        planExpiresAt: newExpiry,
        coins: { increment: 200 } // Loyalty reward for subscribing (once per verified subscription)
      }
    });

    // Telemetry for the orders/analytics screens, with the amount actually paid.
    // The webhook's "initial cycle already activated" guard looks for this event by subscription id.
    // Its id is also the invoice id: /invoices/sub-<id>
    const { allocateNextInvoiceNumber } = await import('@/lib/invoice-sequence');
    const { buildInvoiceBillingSnapshot } = await import('@/lib/invoice');
    const { enrichUserLocationFromHeaders } = await import('@/lib/geo-enrichment');
    const { resolvePurchaseForex, resolveTaxCountryLabel, normalizeCountryCode } = await import('@/lib/forex');
    const enrichedUser = await enrichUserLocationFromHeaders(tx, user, currency);
    const invoiceNumber = await allocateNextInvoiceNumber(tx, now);
    const rawCountry = normalizeCountryCode(enrichedUser.country);
    const customerCountry =
      rawCountry !== 'IN' ? rawCountry : currency === 'USD' ? 'INTL' : 'IN';
    const billing = buildInvoiceBillingSnapshot({ ...enrichedUser, country: customerCountry });
    const fx =
      typeof input.exchangeRate === 'number' && input.exchangeRate > 0 && typeof input.inrAmount === 'number'
        ? {
            exchangeRate: input.exchangeRate,
            inrAmount: input.inrAmount,
            fxSource: input.fxSource || 'RECORDED_FX',
            taxCountry: resolveTaxCountryLabel(customerCountry),
          }
        : await resolvePurchaseForex({
            currency: input.currency,
            majorAmount: input.amount,
            country: customerCountry,
            date: now,
          });
    const catalogPrice =
      input.currency === 'INR'
        ? (planRecord?.priceINR ?? input.amount)
        : (planRecord?.priceUSD ?? input.amount);
    // Price list at the time of purchase (from the subscription notes), else today's plan price
    const notedListPrice = Number(notes.listPriceSubunits) / 100;
    const basePriceGross = Math.max(notedListPrice > 0 && !isUpgradeTransition ? notedListPrice : catalogPrice, input.amount);
    const discountGross = Math.max(0, Number((basePriceGross - input.amount).toFixed(2)));

    const upgradeEvent = await tx.telemetryEvent.create({
      data: {
        eventType: 'PLAN_UPGRADE',
        sourceId: `${oldPlan} -> ${newPlan}`,
        userId: user.id,
        metadata: JSON.stringify({
          from: oldPlan,
          to: newPlan,
          interval: interval,
          subscriptionId: razorpaySubscriptionId,
          paymentId: input.paymentId,
          paymentMethod: input.paymentMethod || null,
          paymentStatus: 'PAID',
          gatewayFee: input.gatewayFee ?? 0,
          gatewayTax: input.gatewayTax ?? 0,
          invoiceNumber,
          sacCode: '998439',
          amount: input.amount,
          basePriceGross,
          discountGross,
          ...(notes.offerId ? { offerId: notes.offerId, offerCode: notes.offerCode || null, offerCycles: Number(notes.offerCycles) || 1 } : {}),
          currency: input.currency,
          exchangeRate: fx.exchangeRate,
          inrAmount: fx.inrAmount,
          fxSource: fx.fxSource,
          taxCountry: fx.taxCountry,
          prorated: isUpgradeTransition,
          pricingMode: isUpgradeTransition ? pricingMode : 'FULL',
          prorationCredit: proration.unusedCredit,
          startDate: newStartedAt.toISOString(),
          endDate: newExpiry.toISOString(),
          nextRenewalDate: razorpaySubscriptionId.startsWith('sub_') ? newExpiry.toISOString() : null,
          autoRenew: razorpaySubscriptionId.startsWith('sub_'),
          changeType: isUpgradeTransition ? 'PRORATED_UPGRADE' : 'NEW_SUBSCRIPTION',
          country: customerCountry,
          city: enrichedUser.city || null,
          placeOfSupply: billing.placeOfSupply,
          stateCode: billing.stateCode,
          customerGstin: billing.customerGstin,
          billingAddress: billing.billingAddress,
          email: user.email,
          timestamp: now.toISOString()
        })
      }
    });

    // Offer used: count it towards the offer's limits now that the first payment is verified
    if (notes.offerId) {
      await tx.offerRedemption.updateMany({
        where: { subscriptionId: razorpaySubscriptionId, status: 'PENDING' },
        data: { status: 'REDEEMED', redeemedAt: now },
      });
    }

    return { user, oldSubscriptionId, invoiceId: `sub-${upgradeEvent.id}` };
  });

  if (!applied) return false;
  const { user, oldSubscriptionId, invoiceId } = applied;
  const { invalidateFinancialLedgerCache } = await import('@/lib/financial-ledger');
  invalidateFinancialLedgerCache();

  // Deactivate prior Razorpay recurring mandate AFTER saving new mandate ID (retried; recorded so a
  // late charge on it never grants the old plan back)
  if (oldSubscriptionId && oldSubscriptionId.startsWith('sub_') && oldSubscriptionId !== razorpaySubscriptionId) {
    await cancelReplacedSubscription(oldSubscriptionId, { userId: user.id, newSubscriptionId: razorpaySubscriptionId });
  }

  // Email confirmation with the amount actually paid
  sendPurchaseSuccess(user.email, `${newPlan} (${interval})`, input.amount).catch(() => {});
  syncContact(user.id);
  trackEvent(user.email, 'subscription_purchased', { plan: newPlan, interval, amount: input.amount, currency: input.currency || 'INR' });

  // 💬 WhatsApp order confirmation. Keyed on the payment id, so it is never sent twice.
  const { queueOrderConfirmation, planLabel } = await import('./whatsapp');
  queueOrderConfirmation(user, planLabel(newPlan, interval), input.paymentId, invoiceId);

  return true;
}
