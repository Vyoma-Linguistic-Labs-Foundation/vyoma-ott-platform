'use server';

import { revalidatePath } from 'next/cache';
import prisma from '@/lib/prisma';
import { getCurrentUser } from '@/lib/auth';
import { getRazorpayClient } from '@/lib/razorpay';
import { sendCancelNotification } from '@/lib/mail';
import { syncContact, trackEvent } from '@/lib/mailmodo';
import { isAlreadyStopped, paidUntil, CANCEL_REASONS } from '@/lib/subscription-cancel-rules';

/**
 * Profile → "Cancel auto-renew". Stops the Razorpay subscription now, so nothing is charged again,
 * and keeps the plan until the end of the period already paid for. To continue after that the
 * member subscribes again (Razorpay cannot un-cancel a subscription).
 */
export async function cancelAutoRenew(reasonInput?: string): Promise<{ success: true; accessUntil: string } | { success: false; error: string }> {
  const user = await getCurrentUser();
  if (!user) return { success: false, error: 'Please sign in again.' };

  const subscriptionId = user.razorpaySubscriptionId;
  if (!subscriptionId || !subscriptionId.startsWith('sub_')) {
    return { success: false, error: 'Auto-renew is already off for your plan.' };
  }
  const reason = (CANCEL_REASONS as readonly string[]).includes(reasonInput ?? '') ? reasonInput! : 'Not given';

  let client: Awaited<ReturnType<typeof getRazorpayClient>>;
  let currentEnd: number | null = null;
  try {
    client = await getRazorpayClient();
    const sub: any = await client.subscriptions.fetch(subscriptionId).catch(() => null);
    currentEnd = typeof sub?.current_end === 'number' ? sub.current_end : null;
  } catch (e: any) {
    console.error(JSON.stringify({ level: 'error', event: 'cancel_autorenew', msg: 'Razorpay unavailable', userId: user.id, error: e?.message }));
    return { success: false, error: 'We could not stop auto-renew right now. Please try again, or email support@vyomalabs.in.' };
  }
  const accessUntil = paidUntil(user.planExpiresAt, currentEnd);

  // Detach the subscription first, so the "cancelled" webhook Razorpay sends next finds no user
  // to act on (no duplicate email). Only if it is still this subscription.
  const detached = await prisma.user.updateMany({
    where: { id: user.id, razorpaySubscriptionId: subscriptionId },
    data: { razorpaySubscriptionId: null, planExpiresAt: accessUntil },
  });
  if (detached.count === 0) return { success: false, error: 'Your plan changed in the meantime. Please refresh the page.' };

  try {
    await client.subscriptions.cancel(subscriptionId, false);
  } catch (e: any) {
    if (!isAlreadyStopped(e)) {
      // Put it back: auto-renew is still on in Razorpay
      await prisma.user.update({ where: { id: user.id }, data: { razorpaySubscriptionId: subscriptionId, planExpiresAt: user.planExpiresAt } });
      console.error(JSON.stringify({ level: 'error', event: 'cancel_autorenew', msg: 'Razorpay cancel failed', userId: user.id, subscriptionId, error: e?.error?.description || e?.message }));
      return { success: false, error: 'We could not stop auto-renew right now. Please try again, or email support@vyomalabs.in.' };
    }
  }

  const now = new Date();
  await prisma.telemetryEvent.create({
    data: {
      eventType: 'SUBSCRIPTION_CANCELLED',
      sourceId: `${user.plan} (no renewal)`,
      userId: user.id,
      metadata: JSON.stringify({
        subscriptionId,
        email: user.email,
        previousPlan: user.plan,
        plan: user.plan,
        interval: user.planInterval,
        country: user.country || 'IN',
        amount: 0,
        prorationCredit: 0,
        startDate: user.planStartedAt ? new Date(user.planStartedAt).toISOString() : now.toISOString(),
        endDate: accessUntil.toISOString(),
        nextRenewalDate: null,
        autoRenew: false,
        changeType: 'AUTO_RENEW_OFF',
        reason,
        cancelledBy: 'member',
        timestamp: now.toISOString(),
      }),
    },
  }).catch(e => console.error('Cancel telemetry error:', e));

  sendCancelNotification(user.email, accessUntil).catch(() => {});
  syncContact(user.id);
  trackEvent(user.email, 'auto_renew_cancelled', { plan: user.plan, reason });
  revalidatePath('/profile');
  return { success: true, accessUntil: accessUntil.toISOString() };
}
