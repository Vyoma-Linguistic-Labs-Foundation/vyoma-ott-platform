"use server";

import { describeRazorpayError } from '@/lib/razorpay-errors';

import { getRazorpayClient, getRazorpayPublicKey } from '@/lib/razorpay';
import { getCurrentUser } from '@/lib/auth';
import prisma from '@/lib/prisma';
import { resolveOfferForCheckout } from '@/lib/offer-resolve';
import { computePlanProration, type UpgradePricingMode } from '@/lib/proration';

interface OrderParams {
  /** Ignored: the price always comes from the database. Kept so existing callers compile. */
  amount?: number;
  currency: 'INR' | 'USD';
  courseId?: string;
  giftPlanName?: string;
  giftInterval?: string;
  giftCount?: number;
}

const MAX_GIFT_QUANTITY = 50;

/**
 * Server Action: creates a Razorpay order for a course or a gift.
 * The price comes from the database only, and WHAT is being bought (kind, user, course or gift
 * plan/months/quantity) is written into the order notes. Completion (checkout page, gift action)
 * verifies the payment against those notes, so the browser cannot change price or item.
 * Plans are bought as subscriptions (createRazorpaySubscription), not orders.
 */
export async function createRazorpayOrder(params: OrderParams) {
  try {
    const user = await getCurrentUser();
    if (!user) throw new Error("Please sign in to continue.");

    const rawCountry = (user.country || '').trim().toUpperCase();
    const isAbroad = Boolean(
      (rawCountry && rawCountry !== 'IN' && rawCountry !== 'INDIA') ||
      user.stateCode === '96'
    );
    if (isAbroad && params.currency === 'INR') {
      throw new Error("Currency evasion detected. International accounts are required to checkout in USD.");
    }
    const currency: 'INR' | 'USD' = params.currency === 'USD' || isAbroad ? 'USD' : 'INR';

    let amount: number;
    let notes: Record<string, string>;

    if (params.courseId) {
      const course = await prisma.course.findUnique({ where: { id: params.courseId } });
      if (!course) throw new Error("Course not found.");
      amount = currency === 'USD'
        ? (course.priceUSD || Math.ceil((course.price || 299) / 80))
        : (course.price || 299);
      notes = { kind: 'COURSE', userId: user.id, courseId: course.id };
    } else if (params.giftPlanName) {
      const quantity = Math.floor(Number(params.giftCount));
      if (!Number.isFinite(quantity) || quantity < 1 || quantity > MAX_GIFT_QUANTITY) {
        throw new Error(`Gift quantity must be between 1 and ${MAX_GIFT_QUANTITY}.`);
      }
      const interval = (params.giftInterval || 'YEARLY').toUpperCase();
      const { getGiftPlanMonths, isPublicMembershipPlan } = await import('@/lib/public-plans');
      if (!isPublicMembershipPlan({ name: params.giftPlanName, interval })) {
        throw new Error("This subscription plan is not available for gifting.");
      }
      const dbPlan = await prisma.plan.findFirst({
        where: { name: params.giftPlanName.toUpperCase(), interval }
      });
      if (!dbPlan) throw new Error("Gift plan not found.");
      amount = (currency === 'USD' ? dbPlan.priceUSD : dbPlan.priceINR) * quantity;
      notes = {
        kind: 'GIFT',
        userId: user.id,
        giftPlanName: dbPlan.name.toUpperCase(),
        giftMonths: String(getGiftPlanMonths(interval)),
        giftCount: String(quantity),
      };
    } else {
      throw new Error("Nothing to purchase.");
    }

    if (!(amount > 0)) {
      throw new Error("Invalid checkout amount.");
    }

    const publicKey = await getRazorpayPublicKey();
    
    try {
      const client = await getRazorpayClient();
      const order = await client.orders.create({
        amount: Math.round(amount * 100),
        currency,
        receipt: `${notes.kind === 'GIFT' ? 'gift' : 'ord'}_${Math.random().toString(36).substring(2, 9)}`,
        notes
      });

      return {
        success: true,
        orderId: order.id,
        publicKey: publicKey,
        amount: order.amount,
        verifiedMajorAmount: amount,
        currency: order.currency,
        isSandboxFallback: false
      };

    } catch (sdkError: any) {
      // Catch missing keys scenario - Log detailed deployment instruction
      console.error("⚠️ Razorpay order failed:", sdkError?.statusCode, sdkError?.error?.description || sdkError?.message);
      throw new Error(describeRazorpayError(sdkError));
    }

  } catch (globalError: any) {
    console.error("Fatal Razorpay action crash:", globalError);
    return { success: false, error: globalError.message || "Orchestration layer failure." };
  }
}

/**
 * Server Action: Initiates a Native AutoPay Subscription via Razorpay.
 * Creates an ad-hoc Plan internally, then binds a Subscription to it for automated billing.
 * Enforces server-side Plan pricing from the database to stop price manipulation.
 */
export async function createRazorpaySubscription(params: { 
  name: string;
  description: string;
  /** Ignored: the price always comes from the database. */
  amount?: number;
  currency: string;
  interval: string;
  /** Ignored: the number of billing cycles is decided on the server. */
  totalCount?: number;
  planName?: string;
  upgradeMode?: UpgradePricingMode;
  /** Coupon code typed by the customer. Without one, the best automatic offer (if any) applies. */
  offerCode?: string;
}) {
  try {
    const user = await getCurrentUser();
    if (!user) throw new Error("Please sign in to subscribe.");
    const rawCountry = (user.country || '').trim().toUpperCase();
    const isAbroad = Boolean(
      (rawCountry && rawCountry !== 'IN' && rawCountry !== 'INDIA') ||
      user.stateCode === '96'
    );
    if (isAbroad && params.currency === 'INR') {
      throw new Error("Currency evasion detected. International accounts are required to checkout in USD.");
    }

    // Determine target plan name
    let detectedPlanName = params.planName;
    if (!detectedPlanName) {
      const upper = params.name.toUpperCase();
      if (upper.includes('PLATINUM')) detectedPlanName = 'PLATINUM';
      else if (upper.includes('GOLD')) detectedPlanName = 'GOLD';
    }

    const normalizedInterval = params.interval.toUpperCase();
    const normalizedCurrency = (params.currency.toUpperCase() === 'USD' ? 'USD' : 'INR') as 'INR' | 'USD';

    const [allPlans, dbUser] = await Promise.all([
      prisma.plan.findMany().catch(() => []),
      user ? prisma.user.findUnique({ where: { id: user.id } }).catch(() => null) : Promise.resolve(null),
    ]);

    const dbPlan = detectedPlanName
      ? allPlans.find(
          (p) => p.name.toUpperCase() === detectedPlanName!.toUpperCase() && p.interval.toUpperCase() === normalizedInterval
        ) || null
      : null;

    const proration = detectedPlanName
      ? computePlanProration({
          user: dbUser || user,
          targetPlanName: detectedPlanName,
          targetInterval: normalizedInterval,
          plans: allPlans,
          currency: normalizedCurrency,
          pricingMode: params.upgradeMode || 'PRORATED',
          targetPlanRecord: dbPlan,
        })
      : null;

    // Only plans that exist in the database can be bought; the price never comes from the browser.
    if (!detectedPlanName || !dbPlan || !proration) {
      throw new Error("Plan not found.");
    }

    // Recurring plan amount is ALWAYS the target plan's full cycle price (e.g. ₹490/yr)
    // so next year's automatic renewal charges the standard rate.
    const recurringAmount = proration.newPrice;

    if (recurringAmount <= 0) {
      throw new Error("Invalid subscription pricing configuration.");
    }

    const isUpgrade = proration.isUpgrade;

    // Offers: new INR subscriptions only. Razorpay applies the discount (offer_id) to the first
    // N payments; the plan and the mandate stay at the full price, so billing returns to normal after.
    const offerResult = await resolveOfferForCheckout({
      user: dbUser || user,
      code: params.offerCode,
      planName: detectedPlanName,
      interval: normalizedInterval,
      currency: normalizedCurrency,
      isUpgrade,
      listPrice: recurringAmount,
    });
    if (offerResult.ok === false) throw new Error(offerResult.reason);
    const appliedOffer = offerResult.ok ? offerResult.offer : null;

    const upfrontAmount = isUpgrade
      ? proration.effectiveDue
      : appliedOffer ? appliedOffer.discountedPrice : recurringAmount;

    const publicKey = await getRazorpayPublicKey();
    const recurringSubunits = Math.round(recurringAmount * 100);
    const upfrontSubunits = Math.round(upfrontAmount * 100);

    // Billing cycles before the mandate ends (10 years), decided here rather than by the browser
    const totalCount = normalizedInterval === 'YEARLY' ? 10 : normalizedInterval === 'QUARTERLY' ? 40 : 120;

    let period = params.interval.toLowerCase();
    let rzpInterval = 1;

    // Map business logic intervals to Razorpay native periods
    if (period === 'quarterly') {
      period = 'monthly';
      rzpInterval = 3;
    } else if (!['daily', 'weekly', 'monthly', 'yearly'].includes(period)) {
      period = 'monthly';
    }
    
    try {
      const client = await getRazorpayClient();
      
      // 1. Create native recurring plan at the full cycle rate (₹490/yr, ₹49/mo, etc.)
      const plan = await client.plans.create({
        period: period as "daily" | "weekly" | "monthly" | "yearly",
        interval: rzpInterval,
        item: {
          name: params.name,
          description: params.description,
          amount: recurringSubunits,
          currency: normalizedCurrency
        }
      });

      // 2. Build subscription mandate payload
      const subscriptionPayload: any = {
        plan_id: plan.id,
        customer_notify: 1,
        total_count: totalCount,
        // Read back by activateSubscription and the webhook: what was bought, for whom, and the
        // first charge to expect. Written only here, on the server.
        notes: {
          source: isUpgrade ? 'Vyoma Prorated Upgrade Mandate' : 'Vyoma Recurring Subscription',
          kind: 'PLAN',
          userId: user.id,
          planName: detectedPlanName.toUpperCase(),
          interval: normalizedInterval,
          currency: normalizedCurrency,
          firstChargeSubunits: String(upfrontSubunits),
          upgradeMode: params.upgradeMode || 'PRORATED',
          isUpgrade: isUpgrade ? 'true' : 'false',
          listPriceSubunits: String(recurringSubunits),
          ...(appliedOffer ? {
            offerId: appliedOffer.offerId,
            offerCode: appliedOffer.code || 'AUTO',
            offerCycles: String(appliedOffer.cycles),
            offerPriceSubunits: String(Math.round(appliedOffer.discountedPrice * 100)),
          } : {}),
          ...(isUpgrade ? {
            upfrontDue: String(upfrontAmount),
            recurringAmount: String(recurringAmount),
          } : {})
        }
      };

      if (appliedOffer) subscriptionPayload.offer_id = appliedOffer.razorpayOfferId;

      let scheduledStartAtIso: string | undefined;

      if (isUpgrade) {
        const nowMs = Date.now();
        let startAtMs: number;
        if (proration.keepsCurrentExpiry && (dbUser?.planExpiresAt || user?.planExpiresAt)) {
          const existingExp = new Date((dbUser?.planExpiresAt || user?.planExpiresAt) as Date | string).getTime();
          startAtMs = Math.max(nowMs + 3600 * 1000, existingExp);
        } else {
          // New full-cycle upfront (e.g. Monthly -> Yearly) starts recurring charge after targetDays
          startAtMs = nowMs + proration.targetDays * 24 * 60 * 60 * 1000;
        }
        const startAtSec = Math.floor(startAtMs / 1000);
        scheduledStartAtIso = new Date(startAtSec * 1000).toISOString();

        // Charge ONLY the prorated difference today as an upfront add-on; next cycle auto-renews at recurringAmount
        subscriptionPayload.start_at = startAtSec;
        subscriptionPayload.addons = [
          {
            item: {
              name: `Prorated ${proration.currentPlan} to ${detectedPlanName} Upgrade`,
              amount: upfrontSubunits,
              currency: normalizedCurrency
            }
          }
        ];
      }

      // 3. Create subscription tied to this plan (and deferred start_at + upfront addon if upgrade)
      const subscription = await client.subscriptions.create(subscriptionPayload);

      if (appliedOffer) {
        await prisma.offerRedemption.create({
          data: {
            offerId: appliedOffer.offerId,
            userId: user.id,
            subscriptionId: subscription.id,
            planKey: `${detectedPlanName.toUpperCase()}_${normalizedInterval}`,
            listPrice: recurringAmount,
            discountedPrice: appliedOffer.discountedPrice,
            cycles: appliedOffer.cycles,
          },
        }).catch((e) => console.error('Offer redemption record failed:', e));
      }

      return {
        success: true,
        subscriptionId: subscription.id,
        publicKey: publicKey,
        amount: upfrontAmount,
        recurringAmount: recurringAmount,
        startAt: scheduledStartAtIso,
        isUpgrade,
        currency: normalizedCurrency,
        offer: appliedOffer ? {
          name: appliedOffer.name,
          code: appliedOffer.code,
          cycles: appliedOffer.cycles,
          listPrice: appliedOffer.listPrice,
          discountedPrice: appliedOffer.discountedPrice,
        } : null,
        isSandboxFallback: false
      };

    } catch (sdkError: any) {
      console.error("⚠️ Razorpay subscription failed:", sdkError?.statusCode, sdkError?.error?.description || sdkError?.message);
      // The Razorpay offer has its own minimum order amount (e.g. ₹50 off needs a bigger plan)
      if (appliedOffer && /offer/i.test(String(sdkError?.error?.description || ''))) {
        throw new Error('This offer cannot be used on the selected plan. Remove the code to continue at the normal price, or choose another plan.');
      }
      throw new Error(describeRazorpayError(sdkError));
    }

  } catch (globalError: any) {
    console.error("Fatal Razorpay subscription crash:", globalError);
    return { success: false, error: globalError.message || "Subscription orchestration failure." };
  }
}
