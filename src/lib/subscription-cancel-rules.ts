/** Pure rules for stopping Razorpay auto-pay (no database), shared with tests. */

export const REFUND_CANCELLED_EVENT = 'SUBSCRIPTION_REFUND_CANCELLED';
export const CHARGE_AFTER_REFUND_EVENT = 'CHARGE_AFTER_REFUND';
/** An old subscription replaced by an upgrade / plan change (cancel result in metadata). */
export const SUBSCRIPTION_REPLACED_EVENT = 'SUBSCRIPTION_REPLACED';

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

/** Days a member keeps access after the plan end while Razorpay retries a failed renewal. */
export const RENEWAL_GRACE_DAYS = 3;

/**
 * When the plan really ends: the end date itself, or, while auto-renew is still on (a renewal is
 * due or being retried), the end date plus the grace period.
 */
export function effectivePlanEnd(end: Date, razorpaySubscriptionId: string | null | undefined): Date {
  const autoRenewOn = typeof razorpaySubscriptionId === 'string' && razorpaySubscriptionId.startsWith('sub_');
  return autoRenewOn ? new Date(end.getTime() + RENEWAL_GRACE_DAYS * 24 * 60 * 60 * 1000) : end;
}

/** Published policy windows (Shipping, Cancellation & Refund Policy page). */
export const CANCEL_WINDOW_HOURS = 12;
export const ANNUAL_GUARANTEE_DAYS = 30;

export type RefundEligibility = { code: 'CANCEL_12H' | 'GUARANTEE_30D' | 'OUTSIDE'; text: string };

/**
 * What the policy says about refunding an order. The decision stays with finance ("case-by-case");
 * this only shows which rule applies.
 * - within 12 hours of purchase and nothing watched/read since → cancellation allowed
 * - annual subscription, the member's first subscription, within 30 days → 30-day guarantee
 * - otherwise outside the published policy
 */
export function refundEligibility(o: {
  type: string;
  productName: string;
  createdAt: Date;
  usedSincePurchase: boolean;
  isFirstSubscription: boolean;
  now?: number;
}): RefundEligibility {
  const now = o.now ?? Date.now();
  const hours = (now - o.createdAt.getTime()) / 3_600_000;
  if (hours <= CANCEL_WINDOW_HOURS && !o.usedSincePurchase) {
    return { code: 'CANCEL_12H', text: `Within ${CANCEL_WINDOW_HOURS} h of purchase and not used: cancellation allowed` };
  }
  const annual = /YEAR|ANNUAL/i.test(o.productName);
  if (o.type === 'SUBSCRIPTION' && annual && o.isFirstSubscription && hours <= ANNUAL_GUARANTEE_DAYS * 24) {
    const daysLeft = Math.max(0, Math.ceil(ANNUAL_GUARANTEE_DAYS - hours / 24));
    return { code: 'GUARANTEE_30D', text: `First annual subscription, ${daysLeft} day(s) left of the 30-day full refund guarantee` };
  }
  const why = hours <= CANCEL_WINDOW_HOURS ? 'content used since purchase' : o.type === 'SUBSCRIPTION' && annual && !o.isFirstSubscription ? 'not the first subscription' : `bought ${Math.floor(hours / 24)} day(s) ago`;
  return { code: 'OUTSIDE', text: `Outside the published policy (${why}): case-by-case` };
}
