import prisma from '@/lib/prisma';
import { getRazorpayClient } from '@/lib/razorpay';

/**
 * Stopping Razorpay auto-pay when the platform takes a plan away (refund), and remembering which
 * subscriptions were stopped that way so a late charge on them never grants the plan again.
 */

import { recurringSubscriptionIds, isAlreadyStopped, paidUntil, REFUND_CANCELLED_EVENT, CHARGE_AFTER_REFUND_EVENT, SUBSCRIPTION_REPLACED_EVENT } from './subscription-cancel-rules';

export { recurringSubscriptionIds, isAlreadyStopped, paidUntil, REFUND_CANCELLED_EVENT, CHARGE_AFTER_REFUND_EVENT, SUBSCRIPTION_REPLACED_EVENT };

/**
 * Cancels each subscription immediately (not at cycle end) and records it. Never throws: a failure
 * is logged at error level (CloudWatch alarm) so finance can cancel it in the Razorpay dashboard.
 */
export async function cancelSubscriptionsAfterRefund(
  subscriptionIds: string[],
  ctx: { userId: string | null; creditNoteNumber: string; reason: string },
): Promise<{ id: string; cancelled: boolean; error?: string }[]> {
  const results: { id: string; cancelled: boolean; error?: string }[] = [];
  for (const id of subscriptionIds) {
    let cancelled = false;
    let error: string | undefined;
    try {
      const client = await getRazorpayClient();
      await client.subscriptions.cancel(id, false);
      cancelled = true;
    } catch (e: any) {
      if (isAlreadyStopped(e)) cancelled = true;
      else error = e?.error?.description || e?.message || String(e);
    }
    // Recorded even when the API call failed: the webhook must still refuse to re-grant the plan.
    await prisma.telemetryEvent.create({
      data: {
        eventType: REFUND_CANCELLED_EVENT,
        sourceId: id,
        userId: ctx.userId,
        metadata: JSON.stringify({ subscriptionId: id, cancelled, error: error ?? null, creditNoteNumber: ctx.creditNoteNumber, reason: ctx.reason, at: new Date().toISOString() }),
      },
    }).catch(e => console.error('Refund cancel telemetry error:', e));
    if (cancelled) {
      console.log(JSON.stringify({ level: 'info', event: 'refund_autopay', msg: 'subscription cancelled after refund', subscriptionId: id, creditNoteNumber: ctx.creditNoteNumber }));
    } else {
      console.error(JSON.stringify({ level: 'error', event: 'refund_autopay', msg: 'FAILED to cancel subscription after refund - cancel it in the Razorpay dashboard', subscriptionId: id, creditNoteNumber: ctx.creditNoteNumber, error }));
    }
    results.push({ id, cancelled, error });
  }
  return results;
}

/**
 * Why the platform stopped this subscription, if it did: refunded, or replaced by an upgrade.
 * Such a subscription must never grant a plan again, even if Razorpay still charges it.
 */
export async function stoppedSubscriptionReason(subscriptionId: string | null | undefined): Promise<'refunded' | 'replaced' | null> {
  if (!subscriptionId) return null;
  const hit = await prisma.telemetryEvent.findFirst({
    where: { eventType: { in: [REFUND_CANCELLED_EVENT, SUBSCRIPTION_REPLACED_EVENT] }, sourceId: subscriptionId },
    select: { eventType: true },
  });
  if (!hit) return null;
  return hit.eventType === REFUND_CANCELLED_EVENT ? 'refunded' : 'replaced';
}

/**
 * Cancels the subscription an upgrade replaced. Retries (0.5 s, 1 s, 2 s) because a failure leaves
 * two active mandates. Recorded either way; a final failure is logged at error level for finance.
 */
export async function cancelReplacedSubscription(oldId: string, ctx: { userId: string; newSubscriptionId: string }): Promise<boolean> {
  let cancelled = false;
  let error: string | undefined;
  for (let attempt = 0; attempt < 4 && !cancelled; attempt++) {
    if (attempt > 0) await new Promise(r => setTimeout(r, 500 * 2 ** (attempt - 1)));
    try {
      const client = await getRazorpayClient();
      await client.subscriptions.cancel(oldId, false);
      cancelled = true;
    } catch (e: any) {
      if (isAlreadyStopped(e)) cancelled = true;
      else error = e?.error?.description || e?.message || String(e);
    }
  }
  await prisma.telemetryEvent.create({
    data: {
      eventType: SUBSCRIPTION_REPLACED_EVENT,
      sourceId: oldId,
      userId: ctx.userId,
      metadata: JSON.stringify({ subscriptionId: oldId, replacedBy: ctx.newSubscriptionId, cancelled, error: error ?? null, at: new Date().toISOString() }),
    },
  }).catch(e => console.error('Replaced-subscription telemetry error:', e));
  if (cancelled) {
    console.log(JSON.stringify({ level: 'info', event: 'mandate_transition', msg: 'old subscription cancelled', subscriptionId: oldId, userId: ctx.userId }));
  } else {
    console.error(JSON.stringify({ level: 'error', event: 'mandate_transition', msg: 'FAILED to cancel old subscription after upgrade - cancel it in the Razorpay dashboard', subscriptionId: oldId, userId: ctx.userId, error }));
  }
  return cancelled;
}
