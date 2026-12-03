"use server";

import prisma from '@/lib/prisma';
import { revalidatePath } from 'next/cache';
import { sendPurchaseSuccess, sendCancelNotification } from '@/lib/mail';

import { getRazorpayClient, verifyRazorpayOrderSignature, verifyRazorpaySubscriptionSignature } from '@/lib/razorpay';
import { requireAdmin, getCurrentUser } from '@/lib/auth';
import { computePlanProration, type UpgradePricingMode } from '@/lib/proration';

export async function adminUpdateUserPlan(userId: string, newPlan: string) {
  await requireAdmin();
  try {
    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new Error("Target user not found.");

    const oldPlan = user.plan;
    const isPaid = newPlan !== 'FREE';
    const oneYearFromNow = new Date(Date.now() + 365 * 24 * 60 * 60 * 1000);

    // Dynamic write with plan expiration setting
    await prisma.user.update({
      where: { id: userId },
      data: { 
        plan: newPlan,
        ...(isPaid ? { planExpiresAt: oneYearFromNow } : { planExpiresAt: new Date() })
      }
    });

    // Dispatch telemetry logging & emails based on state shift
    if (newPlan === 'FREE' && oldPlan !== 'FREE') {
      // Downgrade / Cancel detected
      sendCancelNotification(user.email).catch(e => {});
      await prisma.telemetryEvent.create({
        data: {
          eventType: 'SUBSCRIPTION_CANCELLED',
          sourceId: `${oldPlan} -> FREE`,
          userId: user.id,
          metadata: JSON.stringify({
            previousPlan: oldPlan,
            userId: user.id,
            email: user.email,
            country: user.country || 'IN',
            timestamp: new Date().toISOString()
          })
        }
      }).catch(e => console.error("Telemetry error:", e));
    } else if (newPlan !== 'FREE') {
      // Upgrade / Activation detected
      sendPurchaseSuccess(user.email, newPlan, newPlan === 'GOLD' ? 4900 : 8900).catch(e => {});
      await prisma.telemetryEvent.create({
        data: {
          eventType: 'PLAN_UPGRADE',
          sourceId: `${oldPlan || 'FREE'} -> ${newPlan}`,
          userId: user.id,
          metadata: JSON.stringify({
            from: oldPlan || 'FREE',
            to: newPlan,
            country: user.country || 'IN',
            email: user.email,
            timestamp: new Date().toISOString()
          })
        }
      }).catch(e => console.error("Telemetry error:", e));
    }

    revalidatePath(`/admin/users/${userId}`);
    return { success: true };
  } catch (e: any) {
    return { success: false, error: e.message };
  }
}

export async function activateSubscription(
  userId: string, 
  newPlan: string, 
  interval: string, 
  razorpaySubscriptionId: string,
  verification?: {
    razorpay_payment_id?: string;
    razorpay_signature?: string;
    razorpay_order_id?: string;
  },
  options?: {
    pricingMode?: UpgradePricingMode;
    paidAmount?: number;
  }
) {
  try {
    const actor = await getCurrentUser();
    if (!actor || (actor.id !== userId && actor.role !== 'SUPER_ADMIN' && actor.role !== 'ADMIN')) {
      throw new Error("UNAUTHORIZED: Cannot activate subscription for another account.");
    }

    const isAdmin = actor.role === 'SUPER_ADMIN' || actor.role === 'ADMIN';

    // Verify payment authenticity for non-admin invocations
    if (!isAdmin && verification?.razorpay_signature) {
      let isVerified = false;
      if (razorpaySubscriptionId.startsWith('sub_') && verification.razorpay_payment_id) {
        isVerified = await verifyRazorpaySubscriptionSignature(
          razorpaySubscriptionId,
          verification.razorpay_payment_id,
          verification.razorpay_signature
        );
      } else if (verification.razorpay_order_id && verification.razorpay_payment_id) {
        isVerified = await verifyRazorpayOrderSignature(
          verification.razorpay_order_id,
          verification.razorpay_payment_id,
          verification.razorpay_signature
        );
      }

      if (!isVerified) {
        // Fallback: query Razorpay API directly to verify payment capture
        try {
          const client = await getRazorpayClient();
          if (verification.razorpay_payment_id) {
            const payment = await client.payments.fetch(verification.razorpay_payment_id);
            if (payment && (payment.status === 'captured' || payment.status === 'authorized')) {
              isVerified = true;
            }
          }
        } catch (apiErr) {
          console.warn("[Razorpay Auth API Verification Error]:", apiErr);
        }
      }

      if (!isVerified) {
        throw new Error("Payment signature verification failed. Subscription activation refused.");
      }
    }

    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new Error("Target user not found.");

    const oldPlan = user.plan || 'FREE';
    const oldSubscriptionId = user.razorpaySubscriptionId;

    const allPlans = await prisma.plan.findMany().catch(() => []);
    const isIndia = (user.country || 'IN').toUpperCase() === 'IN';
    const currency = isIndia ? 'INR' : 'USD';
    const planRecord = allPlans.find(
      (p) => p.name.toUpperCase() === newPlan.toUpperCase() && p.interval.toUpperCase() === interval.toUpperCase()
    ) || null;

    const proration = computePlanProration({
      user,
      targetPlanName: newPlan,
      targetInterval: interval,
      plans: allPlans,
      currency,
      pricingMode: options?.pricingMode || 'PRORATED',
      targetPlanRecord: planRecord,
    });

    const daysToAdd = interval.toUpperCase() === 'YEARLY' ? 365 : 30;
    const now = new Date();
    const isUpgradeTransition = proration.isUpgrade;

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
      // Standard new subscription or recurring renewal: extend from future expiry or now
      let baseTime = now.getTime();
      if (user.planExpiresAt && new Date(user.planExpiresAt).getTime() > now.getTime()) {
        baseTime = new Date(user.planExpiresAt).getTime();
      }
      newExpiry = new Date(baseTime + daysToAdd * 24 * 60 * 60 * 1000);
      newStartedAt = oldPlan !== 'FREE' && user.planStartedAt ? new Date(user.planStartedAt) : now;
    }

    // Persist new plan + new mandate ID BEFORE cancelling old mandate so incoming cancel webhooks cannot touch new plan
    await prisma.user.update({
      where: { id: userId },
      data: { 
        plan: newPlan,
        planInterval: interval,
        razorpaySubscriptionId: razorpaySubscriptionId,
        planStartedAt: newStartedAt,
        planExpiresAt: newExpiry,
        coins: { increment: 200 } // Loyalty reward for subscribing
      }
    });

    // Deactivate prior Razorpay recurring mandate AFTER saving new mandate ID
    if (oldSubscriptionId && oldSubscriptionId.startsWith('sub_') && oldSubscriptionId !== razorpaySubscriptionId) {
      try {
        const client = await getRazorpayClient();
        await client.subscriptions.cancel(oldSubscriptionId);
        console.log(`[Mandate Transition] Successfully cancelled prior mandate ${oldSubscriptionId} for user ${userId}`);
      } catch (err: any) {
        console.warn(`[Mandate Transition] Note: Prior mandate ${oldSubscriptionId} cancellation logged:`, err.message);
      }
    }

    // Calculate dynamic verified charge amount for telemetry & receipt email
    const defaultPrice = newPlan.toUpperCase() === 'PLATINUM' 
      ? (interval.toUpperCase() === 'YEARLY' ? 490 : 49) 
      : (interval.toUpperCase() === 'YEARLY' ? 390 : 39);
    const fullAmount = isIndia ? (planRecord?.priceINR || defaultPrice) : (planRecord?.priceUSD || 50);
    const amount = isUpgradeTransition
      ? (typeof options?.paidAmount === 'number' && options.paidAmount > 0 ? options.paidAmount : proration.effectiveDue)
      : fullAmount;

    // Record Telemetry Event for Upgrade / Transition (its id is also the invoice id: /invoices/sub-<id>)
    const upgradeEvent = await prisma.telemetryEvent.create({
      data: {
        eventType: 'PLAN_UPGRADE',
        sourceId: `${oldPlan} -> ${newPlan}`,
        userId: user.id,
        metadata: JSON.stringify({
          from: oldPlan,
          to: newPlan,
          interval: interval,
          subscriptionId: razorpaySubscriptionId,
          amount: amount,
          prorated: isUpgradeTransition,
          pricingMode: isUpgradeTransition ? (options?.pricingMode || 'PRORATED') : 'FULL',
          country: user.country || 'IN',
          email: user.email,
          timestamp: new Date().toISOString()
        })
      }
    }).catch(e => console.error("Telemetry error:", e));

    // Fire email confirmation with exact amount
    sendPurchaseSuccess(user.email, `${newPlan} (${interval})`, amount).catch(e => {});

    // 💬 WhatsApp order confirmation, only for a real payment. Activations without a payment id
    // (e.g. mandate-only flows) are covered by the Razorpay subscription.charged webhook instead.
    // Keyed on the payment id, so the webhook never sends a second message for the same payment.
    if (verification?.razorpay_payment_id) {
      const { queueOrderConfirmation, planLabel } = await import('@/lib/whatsapp');
      queueOrderConfirmation(
        user,
        planLabel(newPlan, interval),
        verification.razorpay_payment_id,
        upgradeEvent ? `sub-${upgradeEvent.id}` : `sub-${user.id}`
      );
    }

    revalidatePath(`/profile`);
    revalidatePath(`/`);
    return { success: true };
  } catch (e: any) {
    return { success: false, error: e.message };
  }
}

/**
 * Retrieves the currently active plans and their admin-configured pricing from the database.
 */
export async function getActivePlans() {
  try {
    const plans = await prisma.plan.findMany();
    if (plans && plans.length > 0) return plans;
  } catch (err) {
    console.warn("Could not load plans from database, using defaults:", err);
  }
  return [
    { id: 'gold-monthly', name: 'GOLD', interval: 'MONTHLY', priceINR: 39, priceUSD: 3, updatedAt: new Date() },
    { id: 'gold-yearly', name: 'GOLD', interval: 'YEARLY', priceINR: 390, priceUSD: 25, updatedAt: new Date() },
    { id: 'plat-monthly', name: 'PLATINUM', interval: 'MONTHLY', priceINR: 49, priceUSD: 5, updatedAt: new Date() },
    { id: 'plat-yearly', name: 'PLATINUM', interval: 'YEARLY', priceINR: 490, priceUSD: 50, updatedAt: new Date() },
  ];
}

