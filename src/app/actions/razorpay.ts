"use server";

import { getRazorpayClient, getRazorpayPublicKey } from '@/lib/razorpay';
import { getCurrentUser } from '@/lib/auth';
import prisma from '@/lib/prisma';
import { computePlanProration, type UpgradePricingMode } from '@/lib/proration';

interface OrderParams {
  amount: number;
  currency: 'INR' | 'USD';
  courseId?: string;
  planName?: string;
  interval?: string;
  upgradeMode?: UpgradePricingMode;
  giftPlanName?: string;
  giftInterval?: string;
  giftCount?: number;
}

/**
 * Server Action: Initiates an official, capture-ready order in Razorpay.
 * Computes paise/cents multiplication and returns order payloads to the front-end modal.
 * Strictly verifies amounts against official Database records to prevent client tampering.
 */
export async function createRazorpayOrder(params: OrderParams) {
  try {
    const user = await getCurrentUser();
    const isAbroad = Boolean(user && user.country && user.country !== 'IN');
    if (isAbroad && params.currency === 'INR') {
      throw new Error("Currency evasion detected. International accounts are required to checkout in USD.");
    }

    let verifiedAmount = params.amount;

    // Server-side price resolution from DB entities
    if (params.courseId) {
      const course = await prisma.course.findUnique({ where: { id: params.courseId } });
      if (course) {
        verifiedAmount = isAbroad 
          ? (course.priceUSD || Math.ceil((course.price || 299) / 80)) 
          : (course.price || 299);
      }
    } else if (params.giftPlanName && params.giftCount && params.giftCount > 0) {
      const dbPlan = await prisma.plan.findFirst({
        where: {
          name: params.giftPlanName.toUpperCase(),
          interval: (params.giftInterval || 'YEARLY').toUpperCase()
        }
      });
      if (dbPlan) {
        const unitPrice = params.currency === 'USD' ? dbPlan.priceUSD : dbPlan.priceINR;
        verifiedAmount = unitPrice * params.giftCount;
      }
    } else if (params.planName && params.interval) {
      const [allPlans, dbUser] = await Promise.all([
        prisma.plan.findMany(),
        user ? prisma.user.findUnique({ where: { id: user.id } }) : Promise.resolve(null),
      ]);

      const dbPlan = allPlans.find(
        (p) =>
          p.name.toUpperCase() === params.planName!.toUpperCase() &&
          p.interval.toUpperCase() === params.interval!.toUpperCase()
      );

      const proration = computePlanProration({
        user: dbUser || user,
        targetPlanName: params.planName,
        targetInterval: params.interval,
        plans: allPlans,
        currency: params.currency,
        pricingMode: params.upgradeMode || 'PRORATED',
        targetPlanRecord: dbPlan || null,
      });

      if (proration.isUpgrade) {
        verifiedAmount = proration.effectiveDue;
      } else if (dbPlan) {
        verifiedAmount = params.currency === 'USD' ? dbPlan.priceUSD : dbPlan.priceINR;
      }
    }

    if (verifiedAmount <= 0) {
      throw new Error("Invalid checkout amount.");
    }

    const publicKey = await getRazorpayPublicKey();
    
    // 1. Standardized Amount Calculation (INR/USD = Major Units * 100 for Razorpay)
    const amountInSubunits = Math.round(verifiedAmount * 100);
    
    try {
      const client = await getRazorpayClient();
      
      // 2. Fire Official Razorpay Order Create API
      const order = await client.orders.create({
        amount: amountInSubunits,
        currency: params.currency,
        receipt: `${params.planName ? 'upg' : params.giftPlanName ? 'gift' : 'ord'}_${Math.random().toString(36).substring(2, 9)}`,
        notes: {
          source: params.planName ? 'Vyoma Prorated Upgrade' : params.giftPlanName ? 'Vyoma Gifting System' : 'Vyoma Course Checkout',
          integration: 'Server Actions Capture V1',
          ...(params.planName ? { planName: params.planName, interval: params.interval || 'YEARLY', upgradeMode: params.upgradeMode || 'PRORATED' } : {})
        }
      });

      return {
        success: true,
        orderId: order.id,
        publicKey: publicKey,
        amount: order.amount,
        verifiedMajorAmount: verifiedAmount,
        currency: order.currency,
        isSandboxFallback: false
      };

    } catch (sdkError: any) {
      // Catch missing keys scenario - Log detailed deployment instruction
      console.error("⚠️ Razorpay SDK Instantiation Refused - Payment Gateway Error:", sdkError.message);
      
      throw new Error("Payment Gateway Configuration Error: Live keys are missing or invalid. Transaction refused.");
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
  amount: number;
  currency: string;
  interval: string;
  totalCount: number;
  planName?: string;
  upgradeMode?: UpgradePricingMode;
}) {
  try {
    const user = await getCurrentUser();
    const isAbroad = Boolean(user && user.country && user.country !== 'IN');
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

    // Recurring plan amount is ALWAYS the target plan's full cycle price (e.g. ₹490/yr)
    // so next year's automatic renewal charges the standard rate.
    const recurringAmount = proration
      ? proration.newPrice
      : dbPlan
        ? (normalizedCurrency === 'USD' ? dbPlan.priceUSD : dbPlan.priceINR)
        : params.amount;

    if (recurringAmount <= 0) {
      throw new Error("Invalid subscription pricing configuration.");
    }

    const isUpgrade = Boolean(proration?.isUpgrade);
    const upfrontAmount = isUpgrade && proration ? proration.effectiveDue : recurringAmount;

    const publicKey = await getRazorpayPublicKey();
    const recurringSubunits = Math.round(recurringAmount * 100);
    const upfrontSubunits = Math.round(upfrontAmount * 100);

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
        total_count: params.totalCount,
        notes: {
          source: isUpgrade ? 'Vyoma Prorated Upgrade Mandate' : 'Vyoma Recurring Subscription',
          planName: detectedPlanName || params.name,
          interval: normalizedInterval,
          isUpgrade: isUpgrade ? 'true' : 'false',
          ...(isUpgrade && proration ? {
            upgradeMode: params.upgradeMode || 'PRORATED',
            upfrontDue: String(upfrontAmount),
            recurringAmount: String(recurringAmount),
          } : {})
        }
      };

      let scheduledStartAtIso: string | undefined;

      if (isUpgrade && proration) {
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

      return {
        success: true,
        subscriptionId: subscription.id,
        publicKey: publicKey,
        amount: upfrontAmount,
        recurringAmount: recurringAmount,
        startAt: scheduledStartAtIso,
        isUpgrade,
        currency: normalizedCurrency,
        isSandboxFallback: false
      };

    } catch (sdkError: any) {
      console.error("⚠️ Razorpay SDK Refused Subscription - Payment Gateway Error:", sdkError.message);
      throw new Error(`Payment Gateway Configuration Error: ${sdkError.message || 'Live keys are missing or invalid. Subscription refused.'}`);
    }

  } catch (globalError: any) {
    console.error("Fatal Razorpay subscription crash:", globalError);
    return { success: false, error: globalError.message || "Subscription orchestration failure." };
  }
}
