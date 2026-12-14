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
