import prisma from './prisma';
import { getRazorpayClient, verifyRazorpayOrderSignature, verifyRazorpaySubscriptionSignature } from './razorpay';
import { normalizeRazorpayFeeAndTax } from './reconciliation';
import { resolvePurchaseForex } from './forex';

/**
 * Payment-linked access, decided on the server only.
 *
 * When the server creates a Razorpay order or subscription it writes WHAT is being bought into
 * the Razorpay `notes` (kind, user, course or plan, quantity, expected charge). Razorpay stores
 * them; the browser cannot change them. On completion we verify the signature, then fetch the
 * order/subscription and the payment from Razorpay and check user, item, amount and status.
 * The caller grants exactly what the notes say, never what the browser sends.
 */

export type CheckoutKind = 'COURSE' | 'GIFT' | 'PLAN';

/** Statuses of a payment that has gone through. Subscription payments can briefly be "authorized". */
const PAID_STATUSES = new Set(['captured', 'authorized']);

export class PaymentVerificationError extends Error {}

export interface VerifiedOrder {
  orderId: string;
  paymentId: string;
  /** Major units (e.g. rupees or USD) actually paid */
  amount: number;
  currency: string;
  exchangeRate: number;
  inrAmount: number;
  fxSource: string;
  gatewayFee: number;
  gatewayTax: number;
  paymentMethod: string | null;
  paymentStatus: string;
  notes: Record<string, string>;
}

function asNotes(raw: unknown): Record<string, string> {
  const out: Record<string, string> = {};
  if (raw && typeof raw === 'object') {
    for (const [k, v] of Object.entries(raw as Record<string, unknown>)) out[k] = String(v ?? '');
  }
  return out;
}

/**
 * Verifies a one-time order payment (course, gift) against the order created by the server.
 * Throws PaymentVerificationError with a user-safe message when anything does not match.
 */
export async function verifyOrderPayment(input: {
  orderId?: string;
  paymentId?: string;
  signature?: string;
  kind: Exclude<CheckoutKind, 'PLAN'>;
  userId: string;
}): Promise<VerifiedOrder> {
  const { orderId, paymentId, signature } = input;
  if (!orderId || !paymentId || !signature) {
    throw new PaymentVerificationError('Payment details are missing.');
  }
  if (!(await verifyRazorpayOrderSignature(orderId, paymentId, signature))) {
    throw new PaymentVerificationError('Payment signature is invalid.');
  }

  const client = await getRazorpayClient();
  const [order, payment]: [any, any] = await Promise.all([
    client.orders.fetch(orderId),
    client.payments.fetch(paymentId),
  ]);
  const notes = asNotes(order?.notes);

  if (notes.kind !== input.kind || notes.userId !== input.userId) {
    throw new PaymentVerificationError('This payment was made for a different purchase.');
  }
  if (payment?.order_id !== orderId || !PAID_STATUSES.has(payment?.status)) {
    throw new PaymentVerificationError('Payment has not gone through.');
  }
  if (payment.amount !== order.amount || payment.currency !== order.currency) {
    throw new PaymentVerificationError('Paid amount does not match the order.');
  }

  const feeBreakdown = normalizeRazorpayFeeAndTax(payment?.fee, payment?.tax);
  const forex = await resolvePurchaseForex({
    currency: order.currency,
    majorAmount: order.amount / 100,
    baseAmountSubunits: typeof payment?.base_amount === 'number' ? payment.base_amount : null,
    baseCurrency: payment?.base_currency,
  });

  return {
    orderId,
    paymentId,
    amount: order.amount / 100,
    currency: order.currency,
    exchangeRate: forex.exchangeRate,
    inrAmount: forex.inrAmount,
    fxSource: forex.fxSource,
    gatewayFee: feeBreakdown.commissionFee,
    gatewayTax: feeBreakdown.gstOnCommission,
    paymentMethod: typeof payment?.method === 'string' ? payment.method.toUpperCase() : null,
    paymentStatus: 'PAID',
    notes,
  };
}

export interface VerifiedSubscription {
  subscriptionId: string;
  paymentId: string;
  amount: number;
  currency: string;
  exchangeRate: number;
  inrAmount: number;
  fxSource: string;
  gatewayFee: number;
  gatewayTax: number;
  paymentMethod: string | null;
  paymentStatus: string;
  notes: Record<string, string>;
}

/**
 * Verifies the first payment of a subscription created by the server for this user.
 * Plan, interval and upgrade mode come from the subscription notes.
 */
export async function verifySubscriptionPayment(input: {
  subscriptionId?: string;
  paymentId?: string;
  signature?: string;
  userId: string;
}): Promise<VerifiedSubscription> {
  const { subscriptionId, paymentId, signature } = input;
  if (!subscriptionId?.startsWith('sub_') || !paymentId || !signature) {
    throw new PaymentVerificationError('Payment details are missing.');
  }
  if (!(await verifyRazorpaySubscriptionSignature(subscriptionId, paymentId, signature))) {
    throw new PaymentVerificationError('Payment signature is invalid.');
  }

  const client = await getRazorpayClient();
  const [subscription, payment]: [any, any] = await Promise.all([
    client.subscriptions.fetch(subscriptionId),
    client.payments.fetch(paymentId),
  ]);
  const notes = asNotes(subscription?.notes);

  if (notes.kind !== 'PLAN' || notes.userId !== input.userId || !notes.planName || !notes.interval) {
    throw new PaymentVerificationError('This payment was made for a different subscription.');
  }
  if (!PAID_STATUSES.has(payment?.status)) {
    throw new PaymentVerificationError('Payment has not gone through.');
  }
  const expected = Number(notes.firstChargeSubunits);
  // With an offer, Razorpay applies the discount itself (offer_id), so accept anything from the
  // discounted price up to the full price: the subscription and its notes were created by the
  // server, so the amount cannot come from the browser.
  const listPrice = Number(notes.listPriceSubunits) || expected;
  const amountOk = notes.offerId
    ? payment.amount >= 100 && payment.amount <= listPrice
    : payment.amount === expected;
  if (!expected || !amountOk || (notes.currency && payment.currency !== notes.currency)) {
    throw new PaymentVerificationError('Paid amount does not match the subscription.');
  }
  if (notes.offerId && payment.amount !== expected) {
    console.warn(JSON.stringify({ level: 'warn', event: 'offer_amount_mismatch', subscriptionId, expected, paid: payment.amount, offerId: notes.offerId, msg: 'Razorpay offer discount differs from the offer saved in admin - check both match' }));
  }

  const feeBreakdown = normalizeRazorpayFeeAndTax(payment?.fee, payment?.tax);
  const forex = await resolvePurchaseForex({
    currency: payment.currency,
    majorAmount: payment.amount / 100,
    baseAmountSubunits: typeof payment?.base_amount === 'number' ? payment.base_amount : null,
    baseCurrency: payment?.base_currency,
  });

  return {
    subscriptionId,
    paymentId,
    amount: payment.amount / 100,
    currency: payment.currency,
    exchangeRate: forex.exchangeRate,
    inrAmount: forex.inrAmount,
    fxSource: forex.fxSource,
    gatewayFee: feeBreakdown.commissionFee,
    gatewayTax: feeBreakdown.gstOnCommission,
    paymentMethod: typeof payment?.method === 'string' ? payment.method.toUpperCase() : null,
    paymentStatus: 'PAID',
    notes,
  };
}

type Tx = Omit<typeof prisma, '$connect' | '$disconnect' | '$on' | '$transaction' | '$use' | '$extends'>;

/**
 * Runs `fn` in a transaction holding a Postgres advisory lock for `key` (a payment, order or
 * subscription id), so two concurrent completions of the same payment cannot both grant access.
 * `fn` must check "already granted?" with `tx` before granting.
 */
export async function withPaymentLock<T>(key: string, fn: (tx: Tx) => Promise<T>): Promise<T> {
  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${key}))`;
    return fn(tx as Tx);
  }, { timeout: 20000 });
}
