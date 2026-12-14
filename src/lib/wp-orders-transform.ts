import type { findGstState, getIndianFinancialYear, isValidIndianGstin, normalizeGstin, resolvePlaceOfSupply } from './invoice.ts';
import type { computeForexFromConversion } from './forex.ts';

export interface WpOrderItem {
  name?: string;
  product_id?: number;
  total?: string;
}

export interface WpOrderPayload {
  ID: number | string;
  status?: string;
  currency?: string;
  total?: string;
  customer_id?: number;
  billing_email?: string;
  billing_address?: string;
  billing_city?: string;
  billing_state?: string;
  billing_country?: string;
  date_created?: string;
  items?: WpOrderItem[];
}

export interface WpDbUserMatch {
  id: string;
  email: string;
  name: string | null;
  state: string | null;
  stateCode: string | null;
  gstin: string | null;
  address: string | null;
  country: string;
}

export interface WpTransformHelpers {
  findGstState: typeof findGstState;
  getIndianFinancialYear: typeof getIndianFinancialYear;
  isValidIndianGstin: typeof isValidIndianGstin;
  normalizeGstin: typeof normalizeGstin;
  resolvePlaceOfSupply: typeof resolvePlaceOfSupply;
  computeForexFromConversion: typeof computeForexFromConversion;
}

export function parseWpDateIst(raw?: string | null): Date {
  const s = (raw || '').trim();
  if (!s) return new Date();
  const isoCandidate = s.includes('T') ? s : s.replace(' ', 'T') + '+05:30';
  const parsed = new Date(isoCandidate);
  return Number.isFinite(parsed.getTime()) ? parsed : new Date();
}

export function inferWpOrderProductDetails(order: WpOrderPayload, amount: number, currency: string) {
  const items = Array.isArray(order.items) ? order.items : [];
  const itemNames = items.map((i) => (i.name || '').trim()).filter(Boolean);
  const rawJoined = itemNames.join(' + ');
  const lower = rawJoined.toLowerCase();

  let plan: 'GOLD' | 'PLATINUM' = 'PLATINUM';
  let interval: 'MONTHLY' | 'YEARLY' = 'YEARLY';

  if (lower.includes('gold')) plan = 'GOLD';
  if (lower.includes('monthly') || lower.includes('month')) interval = 'MONTHLY';

  if (!rawJoined) {
    if (currency === 'INR') {
      if (Math.abs(amount - 490) < 0.5 || Math.abs(amount - 499) < 0.5) {
        plan = 'PLATINUM';
        interval = 'YEARLY';
      } else if (Math.abs(amount - 49) < 0.5) {
        plan = 'PLATINUM';
        interval = 'MONTHLY';
      } else if (Math.abs(amount - 390) < 0.5 || Math.abs(amount - 399) < 0.5) {
        plan = 'GOLD';
        interval = 'YEARLY';
      } else if (Math.abs(amount - 39) < 0.5) {
        plan = 'GOLD';
        interval = 'MONTHLY';
      }
    } else if (currency === 'USD' && amount <= 12) {
      interval = 'MONTHLY';
    }
  }

  const productName = rawJoined || `Vyoma ${plan} Plan (${interval}) [WP-${order.ID}]`;
  return { plan, interval, productName };
}

export function buildWpTelemetryEventRow(
  order: WpOrderPayload,
  user: WpDbUserMatch | null,
  allocateInvoiceNumber: (fy: string) => string,
  helpers: WpTransformHelpers,
  explicitFx?: { rate: number; source: string } | null
) {
  const orderId = String(order.ID).trim();
  const eventId = `wp-ord-${orderId}`;
  const orderDate = parseWpDateIst(order.date_created);
  const rawStatus = String(order.status || 'completed').toLowerCase().trim();
  const isCancelledOrFailed = rawStatus === 'cancelled' || rawStatus === 'failed';
  const isPending = rawStatus === 'pending';

  const rawTotal = parseFloat(String(order.total || '0'));
  const safeOrderTotal = Number.isFinite(rawTotal) && rawTotal >= 0 ? rawTotal : 0;
  const paidAmount = isCancelledOrFailed ? 0 : safeOrderTotal;

  const email = order.billing_email ? String(order.billing_email).toLowerCase().trim() : '';
  const currency = (order.currency || 'INR').trim().toUpperCase() || 'INR';
  const wpCountryRaw = (order.billing_country || '').trim().toUpperCase();
  const wpStateRaw = (order.billing_state || '').trim();
  const matchedState = helpers.findGstState(wpStateRaw);

  let country = wpCountryRaw || (matchedState ? 'IN' : currency !== 'INR' ? 'US' : user?.country || 'IN');
  if (country === 'INDIA') country = 'IN';

  const cleanGstin = helpers.normalizeGstin(user?.gstin);
  const validGstin = helpers.isValidIndianGstin(cleanGstin) ? cleanGstin : null;

  const billingAddress =
    (order.billing_address || '').trim() ||
    [order.billing_city, order.billing_state, order.billing_country]
      .map((x) => (x || '').trim())
      .filter(Boolean)
      .join(', ') ||
    user?.address ||
    'Registered Subscriber';

  const pos = helpers.resolvePlaceOfSupply({
    placeOfSupply: wpStateRaw || user?.state,
    userStateCode: matchedState?.code || user?.stateCode,
    userCity: order.billing_city,
    billingAddress,
    customerGstin: validGstin,
    country,
  });

  const fx = helpers.computeForexFromConversion({
    currency,
    majorAmount: paidAmount,
    country,
    explicitRate: explicitFx?.rate ?? null,
    fxSource:
      currency === 'INR'
        ? 'DOMESTIC_INR'
        : explicitFx?.source || 'HISTORICAL_FX_API',
  });

  const { plan, interval, productName } = inferWpOrderProductDetails(order, safeOrderTotal, currency);

  const invoiceNumber = isCancelledOrFailed
    ? null
    : allocateInvoiceNumber(helpers.getIndianFinancialYear(orderDate));

  const paymentStatus = isCancelledOrFailed ? 'CANCELLED' : isPending ? 'PENDING' : 'PAID';

  const meta = {
    wpOrder: true,
    wpStatus: rawStatus,
    plan,
    interval,
    amount: paidAmount,
    originalOrderTotal: safeOrderTotal,
    currency: fx.currency,
    orderId: `WP-${orderId}`,
    productName: isCancelledOrFailed ? `${productName} (${rawStatus.toUpperCase()})` : productName,
    status: rawStatus === 'completed' ? 'Paid' : rawStatus.charAt(0).toUpperCase() + rawStatus.slice(1),
    paymentStatus,
    paymentMethod: 'LEGACY_WP',
    email: email || user?.email || 'N/A',
    customerName: user?.name || (email ? email.split('@')[0] : `WP Customer #${order.customer_id || orderId}`),
    billingAddress,
    placeOfSupply: pos.placeOfSupplyLabel,
    stateCode: pos.stateCode,
    hsnCode: '998439',
    sacCode: '998439',
    customerGstin: validGstin,
    basePriceGross: paidAmount,
    discountGross: 0,
    country: fx.customerCountry,
    exchangeRate: fx.exchangeRate,
    inrAmount: fx.inrAmount,
    fxSource: fx.fxSource,
    taxCountry: fx.taxCountry,
    invoiceNumber,
  };

  return {
    id: eventId,
    eventType: 'PLAN_UPGRADE',
    sourceId: orderId,
    userId: user ? user.id : null,
    metadata: JSON.stringify(meta),
    createdAt: orderDate,
  };
}
