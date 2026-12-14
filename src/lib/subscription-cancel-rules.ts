/** Pure rules for stopping Razorpay auto-pay (no database), shared with tests. */

export const REFUND_CANCELLED_EVENT = 'SUBSCRIPTION_REFUND_CANCELLED';
export const CHARGE_AFTER_REFUND_EVENT = 'CHARGE_AFTER_REFUND';

/** Razorpay subscription ids worth acting on (manual/admin plans use MANUAL-…). */
export function recurringSubscriptionIds(...ids: (string | null | undefined)[]): string[] {
  return [...new Set(ids.filter((id): id is string => typeof id === 'string' && id.startsWith('sub_')))];
}

/** Razorpay's answer when the subscription is already cancelled or completed: nothing left to stop. */
export function isAlreadyStopped(err: any): boolean {
  const text = `${err?.error?.description || ''} ${err?.message || ''}`.toLowerCase();
  return /not cancellable|already cancelled|cancelled status|completed status|expired status/.test(text);
}

/**
 * When a member stops auto-renew (or cancels the mandate in their bank / UPI app) they keep what
 * they paid for: access runs to the later of our recorded expiry and Razorpay's current cycle end.
 * Never earlier than now. `currentEndUnix` is Razorpay's `current_end` (seconds), if known.
 */
export function paidUntil(planExpiresAt: Date | string | null | undefined, currentEndUnix: number | null | undefined, now = Date.now()): Date {
  const candidates = [now];
  if (planExpiresAt) {
    const t = new Date(planExpiresAt).getTime();
    if (!Number.isNaN(t)) candidates.push(t);
  }
  if (typeof currentEndUnix === 'number' && currentEndUnix > 0) candidates.push(currentEndUnix * 1000);
  return new Date(Math.max(...candidates));
}

export const CANCEL_REASONS = ['Too expensive', 'Not using it enough', 'Missing content I want', 'Technical problems', 'Switching to another plan later', 'Other'] as const;
