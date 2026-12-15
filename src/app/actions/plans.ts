"use server";

import prisma from '@/lib/prisma';
import { revalidatePath, revalidateTag } from 'next/cache';
import { sendPurchaseSuccess, sendCancelNotification } from '@/lib/mail';
import { invalidateFinancialLedgerCache } from '@/lib/financial-ledger';

import { verifySubscriptionPayment, PaymentVerificationError } from '@/lib/payments';
import { applyVerifiedSubscription } from '@/lib/subscription-activation';
import { requireAdmin, getCurrentUser } from '@/lib/auth';

export async function adminUpdateUserPlan(userId: string, newPlan: string) {
  await requireAdmin();
  try {
    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new Error("Target user not found.");

    const oldPlan = user.plan;
    const isPaid = newPlan !== 'FREE';
    const now = new Date();
    const oneYearFromNow = new Date(now.getTime() + 365 * 24 * 60 * 60 * 1000);

    // Dynamic write with clean cycle metadata
    await prisma.user.update({
      where: { id: userId },
      data: {
        plan: newPlan,
        ...(isPaid
          ? { planInterval: 'YEARLY', planStartedAt: now, planExpiresAt: oneYearFromNow }
          : { planInterval: null, planStartedAt: null, planExpiresAt: null }),
      },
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
            subscriptionId: user.razorpaySubscriptionId || `MANUAL-${user.id.slice(0, 8)}`,
            previousPlan: oldPlan,
            plan: 'FREE',
            interval: user.planInterval,
            userId: user.id,
            email: user.email,
            country: user.country || 'IN',
            amount: 0,
            prorationCredit: 0,
            startDate: user.planStartedAt ? new Date(user.planStartedAt).toISOString() : now.toISOString(),
            endDate: now.toISOString(),
            nextRenewalDate: null,
            autoRenew: false,
            changeType: 'ADMIN_DOWNGRADE_CANCEL',
            timestamp: now.toISOString()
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
            subscriptionId: user.razorpaySubscriptionId || `MANUAL-${user.id.slice(0, 8)}`,
            from: oldPlan || 'FREE',
            to: newPlan,
            interval: 'YEARLY',
            country: user.country || 'IN',
            email: user.email,
            amount: 0,
            prorationCredit: 0,
            startDate: now.toISOString(),
            endDate: oneYearFromNow.toISOString(),
            nextRenewalDate: null,
            autoRenew: false,
            changeType: oldPlan === 'FREE' ? 'ADMIN_ACTIVATION' : 'ADMIN_PLAN_CHANGE',
            timestamp: now.toISOString()
          })
        }
      }).catch(e => console.error("Telemetry error:", e));
    }

    invalidateFinancialLedgerCache();
    revalidateTag('admin-dashboard', 'max');
    revalidatePath('/admin');
    revalidatePath('/admin/orders');
    revalidatePath(`/admin/users/${userId}`);
    return { success: true };
  } catch (e: any) {
    return { success: false, error: e.message };
  }
}

/**
 * Activates the plan a user has just paid for, from the Razorpay checkout response.
 * Plan, interval and amount come from the subscription the server created (its notes) and the
 * payment fetched from Razorpay; nothing about the purchase is taken from the browser.
 * Safe to call twice: a subscription already active for the user is not applied again.
 * (Admins change plans with adminUpdateUserPlan.)
 */
export async function activateSubscription(verification: {
  razorpay_subscription_id?: string;
  razorpay_payment_id?: string;
  razorpay_signature?: string;
}) {
  try {
    const actor = await getCurrentUser();
    if (!actor) throw new Error("Please sign in to activate your plan.");

    const paid = await verifySubscriptionPayment({
      subscriptionId: verification?.razorpay_subscription_id,
      paymentId: verification?.razorpay_payment_id,
      signature: verification?.razorpay_signature,
      userId: actor.id,
    });
    const newPlan = paid.notes.planName;
    const interval = paid.notes.interval;
    const razorpaySubscriptionId = paid.subscriptionId;

    await applyVerifiedSubscription({
      userId: actor.id,
      subscriptionId: razorpaySubscriptionId,
      paymentId: paid.paymentId,
      amount: paid.amount,
      currency: paid.currency,
      exchangeRate: paid.exchangeRate,
      inrAmount: paid.inrAmount,
      fxSource: paid.fxSource,
      gatewayFee: paid.gatewayFee,
      gatewayTax: paid.gatewayTax,
      paymentMethod: paid.paymentMethod,
      notes: paid.notes,
    });

    revalidatePath(`/profile`);
    revalidatePath(`/`);
    return { success: true, plan: newPlan, interval };
  } catch (e: any) {
    console.error("[activateSubscription] refused:", e.message);
    return { success: false, error: e instanceof PaymentVerificationError ? e.message : (e.message || "Activation failed.") };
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

