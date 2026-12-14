import prisma from '@/lib/prisma';
import { getRazorpayClient } from '@/lib/razorpay';

/**
 * Stopping Razorpay auto-pay when the platform takes a plan away (refund), and remembering which
 * subscriptions were stopped that way so a late charge on them never grants the plan again.
 */

import { recurringSubscriptionIds, isAlreadyStopped, paidUntil, REFUND_CANCELLED_EVENT, CHARGE_AFTER_REFUND_EVENT } from './subscription-cancel-rules';

export { recurringSubscriptionIds, isAlreadyStopped, paidUntil, REFUND_CANCELLED_EVENT, CHARGE_AFTER_REFUND_EVENT };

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

/** True when the platform stopped this subscription because its payment was refunded. */
export async function wasStoppedByRefund(subscriptionId: string | null | undefined): Promise<boolean> {
  if (!subscriptionId) return false;
  const hit = await prisma.telemetryEvent.findFirst({
    where: { eventType: REFUND_CANCELLED_EVENT, sourceId: subscriptionId },
    select: { id: true },
  });
  return Boolean(hit);
}
