/**
 * Marketing analytics (GA4 / Google Tag Manager). Browser-only helpers.
 *
 * Every event goes to window.dataLayer (GTM reads it; the GA4 gtag snippet reads it too), using
 * GA4's recommended event names so GA4 reports (funnels, monetisation) work without mapping.
 * Nothing personal is sent: no email, name or phone, only ids that GA4 cannot read back.
 * See docs/analytics-tracking-plan.md for the full plan.
 */

type Params = Record<string, unknown>;

declare global {
  interface Window { dataLayer?: unknown[]; gtag?: (...args: unknown[]) => void }
}

export type AnalyticsItem = { item_id: string; item_name: string; item_category: 'subscription' | 'course' | 'bundle' | 'gift'; item_variant?: string; price?: number; quantity?: number };

const CONSENT_KEY = 'cookieConsent';

/** Sends one event (GA4 name + parameters). Safe to call when analytics is not configured. */
export function track(event: string, params: Params = {}) {
  if (typeof window === 'undefined') return;
  try {
    window.dataLayer = window.dataLayer || [];
    // GTM merges dataLayer pushes; clear the previous ecommerce object so items don't leak between events
    if ('ecommerce' in params) window.dataLayer.push({ ecommerce: null });
    window.dataLayer.push({ event, ...params });
  } catch { /* never break the page for analytics */ }
}

/** Consent Mode v2: called by the cookie banner. Analytics storage only after "Accept". */
export function setAnalyticsConsent(granted: boolean) {
  if (typeof window === 'undefined') return;
  const state = granted ? 'granted' : 'denied';
  window.gtag?.('consent', 'update', { analytics_storage: state, ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied' });
  track(granted ? 'consent_granted' : 'consent_denied');
}

export function storedConsent(): 'accept' | 'reject' | null {
  try {
    const v = localStorage.getItem(CONSENT_KEY);
    return v === 'accept' || v === 'reject' ? v : null;
  } catch {
    return null;
  }
}

// Convenience wrappers for the subscription funnel (GA4 ecommerce events) --------------------

export function trackViewPlans(items: AnalyticsItem[], currency: string) {
  track('view_item_list', { item_list_id: 'subscription_plans', item_list_name: 'Subscription plans', currency, ecommerce: { items } });
}
export function trackSelectPlan(item: AnalyticsItem, currency: string) {
  track('select_item', { item_list_id: 'subscription_plans', currency, ecommerce: { items: [item] } });
}
export function trackBeginCheckout(item: AnalyticsItem, value: number, currency: string, coupon?: string) {
  track('begin_checkout', { currency, value, coupon, ecommerce: { currency, value, coupon, items: [item] } });
}
export function trackPurchase(p: { transactionId: string; value: number; currency: string; item: AnalyticsItem; coupon?: string }) {
  track('purchase', { ecommerce: { transaction_id: p.transactionId, value: p.value, currency: p.currency, coupon: p.coupon, items: [p.item] } });
}
/** Drop-off: the payment window was closed, or the payment failed. */
export function trackCheckoutExit(reason: 'dismissed' | 'failed' | 'error', item: AnalyticsItem, detail?: string) {
  track('checkout_exit', { reason, item_category: item.item_category, item_id: item.item_id, detail: detail?.slice(0, 100) });
}

