import crypto from 'node:crypto';
import prisma from '@/lib/prisma';
import { getRazorpayClient } from '@/lib/razorpay';
import { cancelSubscriptionsAfterRefund, recurringSubscriptionIds } from '@/lib/subscription-cancel';
import {
  getIndianFinancialYear,
  isValidIndianGstin,
  normalizeGstin,
  resolvePlaceOfSupply,
  roundCurrency,
} from '@/lib/invoice';
import {
  computeCreditNoteGstReversal,
  formatCreditNoteNumber,
} from '@/lib/credit-notes';

type QueryClient = {
  $queryRaw: typeof prisma.$queryRaw;
};

/**
 * Atomically allocates the next unbroken Credit Note number for an Indian Financial Year
 * (e.g. CN/26-27/00001).
 */
export async function allocateNextCreditNoteNumber(
  client: QueryClient = prisma,
  refundDate: Date = new Date()
): Promise<string> {
  const fy = getIndianFinancialYear(refundDate);
  const rows = await client.$queryRaw<Array<{ lastNumber: number }>>`
    INSERT INTO "CreditNoteSequence" ("financialYear", "lastNumber", "updatedAt")
    VALUES (${fy}, 1, NOW())
    ON CONFLICT ("financialYear")
    DO UPDATE SET "lastNumber" = "CreditNoteSequence"."lastNumber" + 1, "updatedAt" = NOW()
    RETURNING "lastNumber"
  `;
  const seq = Number(rows[0]?.lastNumber || 1);
  return formatCreditNoteNumber(fy, seq);
}

export interface ResolvedOriginalOrder {
  originalOrderId: string;
  originalOrderType: 'COURSE' | 'BUNDLE' | 'SUBSCRIPTION' | 'GIFT';
  originalInvoiceNumber: string | null;
  userId: string | null;
  customerName: string | null;
  customerEmail: string | null;
  customerGstin: string | null;
  placeOfSupply: string;
  sacCode: string;
  currency: string;
  exchangeRate: number;
  amount: number;
  isIntraState: boolean;
  isExport: boolean;
  razorpayPaymentId: string | null;
  /** Razorpay subscription the refunded payment belongs to, when known. */
  subscriptionId?: string | null;
}

export async function resolveOrderForRefund(params: {
  originalOrderId?: string | null;
  gatewayPaymentId?: string | null;
  gatewayOrderId?: string | null;
  email?: string | null;
}): Promise<ResolvedOriginalOrder | null> {
  const { originalOrderId, gatewayPaymentId, gatewayOrderId, email } = params;

  // 1. Direct lookup by Purchase.id or Razorpay Payment/Order ID
  const purchase = await prisma.purchase.findFirst({
    where: {
      OR: [
        ...(originalOrderId ? [{ id: originalOrderId }] : []),
        ...(gatewayPaymentId ? [{ razorpayPaymentId: gatewayPaymentId }] : []),
        ...(gatewayOrderId ? [{ razorpayOrderId: gatewayOrderId }] : []),
      ],
    },
    include: { user: true, course: true },
  });

  if (purchase) {
    const cleanGstin = normalizeGstin(purchase.customerGstin || purchase.user?.gstin);
    const validGstin = isValidIndianGstin(cleanGstin) ? cleanGstin : null;
    const pos = resolvePlaceOfSupply({
      placeOfSupply: purchase.placeOfSupply,
      userState: purchase.user?.state,
      userStateCode: purchase.stateCode || purchase.user?.stateCode,
      customerGstin: validGstin,
      country: purchase.user?.country,
    });
    return {
      originalOrderId: purchase.id,
      originalOrderType: 'COURSE',
      originalInvoiceNumber: purchase.invoiceNumber ?? null,
      userId: purchase.userId,
      customerName: purchase.user?.name ?? null,
      customerEmail: purchase.user?.email ?? null,
      customerGstin: validGstin,
      placeOfSupply: purchase.placeOfSupply || pos.placeOfSupplyLabel,
      sacCode: purchase.hsnCode || '998439',
      currency: purchase.currency || 'INR',
      exchangeRate: purchase.exchangeRate || 1,
      amount: Number(purchase.amount ?? purchase.course?.price ?? 0),
      isIntraState: pos.isIntraState,
      isExport: pos.isExport,
      razorpayPaymentId: purchase.razorpayPaymentId ?? null,
    };
  }

  // 2. BundlePurchase lookup
  const bundlePurchase = await prisma.bundlePurchase.findFirst({
    where: {
      OR: [
        ...(originalOrderId ? [{ id: originalOrderId }] : []),
        ...(gatewayPaymentId ? [{ razorpayPaymentId: gatewayPaymentId }] : []),
        ...(gatewayOrderId ? [{ razorpayOrderId: gatewayOrderId }] : []),
      ],
    },
    include: { user: true, bundle: true },
  });

  if (bundlePurchase) {
    const cleanGstin = normalizeGstin(bundlePurchase.customerGstin || bundlePurchase.user?.gstin);
    const validGstin = isValidIndianGstin(cleanGstin) ? cleanGstin : null;
    const pos = resolvePlaceOfSupply({
      placeOfSupply: bundlePurchase.placeOfSupply,
      userState: bundlePurchase.user?.state,
      userStateCode: bundlePurchase.stateCode || bundlePurchase.user?.stateCode,
      customerGstin: validGstin,
      country: bundlePurchase.user?.country,
    });
    return {
      originalOrderId: bundlePurchase.id,
      originalOrderType: 'BUNDLE',
      originalInvoiceNumber: bundlePurchase.invoiceNumber ?? null,
      userId: bundlePurchase.userId,
      customerName: bundlePurchase.user?.name ?? null,
      customerEmail: bundlePurchase.user?.email ?? null,
      customerGstin: validGstin,
      placeOfSupply: bundlePurchase.placeOfSupply || pos.placeOfSupplyLabel,
      sacCode: bundlePurchase.hsnCode || '998439',
      currency: bundlePurchase.currency || 'INR',
      exchangeRate: bundlePurchase.exchangeRate || 1,
      amount: Number(bundlePurchase.amount ?? bundlePurchase.bundle?.price ?? 0),
      isIntraState: pos.isIntraState,
      isExport: pos.isExport,
      razorpayPaymentId: bundlePurchase.razorpayPaymentId ?? null,
    };
  }

  // 3. Telemetry orders (`sub-*`, `gift-*`, or matching `paymentId`)
  const cleanEventId = originalOrderId?.replace(/^(sub-|gift-)/, '');
  let matchedEvent: Awaited<ReturnType<typeof prisma.telemetryEvent.findFirst>> = null;

  if (cleanEventId && originalOrderId && (originalOrderId.startsWith('sub-') || originalOrderId.startsWith('gift-'))) {
    matchedEvent = await prisma.telemetryEvent.findUnique({ where: { id: cleanEventId } });
  } else if (gatewayPaymentId) {
    matchedEvent = await prisma.telemetryEvent.findFirst({
      where: {
        eventType: { in: ['PLAN_UPGRADE', 'AUTO_RENEWAL', 'GIFT_PURCHASED'] },
        metadata: { contains: gatewayPaymentId },
      },
      orderBy: { createdAt: 'desc' },
    });
  } else if (email) {
    const u = await prisma.user.findUnique({ where: { email } });
    if (u) {
      matchedEvent = await prisma.telemetryEvent.findFirst({
        where: {
          userId: u.id,
          eventType: { in: ['PLAN_UPGRADE', 'AUTO_RENEWAL', 'GIFT_PURCHASED'] },
        },
        orderBy: { createdAt: 'desc' },
      });
    }
  }

  if (matchedEvent) {
    let meta: Record<string, any> = {};
    try {
      meta = matchedEvent.metadata ? JSON.parse(matchedEvent.metadata) : {};
    } catch {}
    const user = matchedEvent.userId
      ? await prisma.user.findUnique({ where: { id: matchedEvent.userId } })
      : null;

    const isGift = matchedEvent.eventType === 'GIFT_PURCHASED';
    const orderId = isGift ? `gift-${matchedEvent.id}` : `sub-${matchedEvent.id}`;
    const cleanGstin = normalizeGstin(meta.customerGstin || user?.gstin);
    const validGstin = isValidIndianGstin(cleanGstin) ? cleanGstin : null;
    const country = meta.country || user?.country || 'IN';
    const pos = resolvePlaceOfSupply({
      placeOfSupply: meta.placeOfSupply,
      userState: user?.state,
      userStateCode: meta.stateCode || user?.stateCode,
      customerGstin: validGstin,
      country,
    });

    return {
      originalOrderId: orderId,
      originalOrderType: isGift ? 'GIFT' : 'SUBSCRIPTION',
      originalInvoiceNumber: typeof meta.invoiceNumber === 'string' ? meta.invoiceNumber : null,
      userId: user?.id ?? matchedEvent.userId ?? null,
      customerName: user?.name ?? meta.senderName ?? null,
      customerEmail: user?.email ?? meta.email ?? email ?? null,
      customerGstin: validGstin,
      placeOfSupply: meta.placeOfSupply || pos.placeOfSupplyLabel,
      sacCode: meta.sacCode || meta.hsnCode || '998439',
      currency: typeof meta.currency === 'string' ? meta.currency : pos.isExport ? 'USD' : 'INR',
      exchangeRate: typeof meta.exchangeRate === 'number' && meta.exchangeRate > 0 ? meta.exchangeRate : 1,
      amount: typeof meta.amount === 'number' ? meta.amount : 0,
      isIntraState: pos.isIntraState,
      isExport: pos.isExport,
      razorpayPaymentId: meta.paymentId || meta.razorpayPaymentId || null,
      subscriptionId: typeof meta.subscriptionId === 'string' ? meta.subscriptionId : null,
    };
  }

  // 4. Fallback User lookup by email if gateway webhook had no internal order
  if (email) {
    const user = await prisma.user.findUnique({ where: { email } });
    if (user) {
      const pos = resolvePlaceOfSupply({
        userState: user.state,
        userStateCode: user.stateCode,
        customerGstin: user.gstin,
        country: user.country,
      });
      return {
        originalOrderId: gatewayOrderId || gatewayPaymentId || `USER-${user.id}`,
        originalOrderType: 'SUBSCRIPTION',
        originalInvoiceNumber: null,
        userId: user.id,
        customerName: user.name,
        customerEmail: user.email,
        customerGstin: isValidIndianGstin(user.gstin) ? normalizeGstin(user.gstin) : null,
        placeOfSupply: pos.placeOfSupplyLabel,
        sacCode: '998439',
        currency: pos.isExport ? 'USD' : 'INR',
        exchangeRate: 1,
        amount: 0,
        isIntraState: pos.isIntraState,
        isExport: pos.isExport,
        razorpayPaymentId: gatewayPaymentId ?? null,
      };
    }
  }

  return null;
}

/**
 * Records a refund, revokes platform course/subscription access non-destructively (preserving
 * original tax invoice audit records), and automatically issues a sequential GST Credit Note.
 */
export async function processRefundAndIssueCreditNote(input: {
  gatewayRefundId?: string | null;
  gatewayPaymentId?: string | null;
  gatewayOrderId?: string | null;
  email?: string | null;
  originalOrderId?: string | null;
  refundAmount?: number | null;
  refundDate?: Date;
  reason?: string | null;
  acquirerRrn?: string | null;
  status?: string;
  revokeAccess?: boolean;
}) {
  if (input.gatewayRefundId) {
    const existing = await prisma.creditNote.findUnique({
      where: { gatewayRefundId: input.gatewayRefundId },
    });
    if (existing) {
      return existing;
    }
  }

  const original = await resolveOrderForRefund({
    originalOrderId: input.originalOrderId,
    gatewayPaymentId: input.gatewayPaymentId,
    gatewayOrderId: input.gatewayOrderId,
    email: input.email,
  });

  const refundDate = input.refundDate || new Date();
  const refundAmount = roundCurrency(
    input.refundAmount && input.refundAmount > 0
      ? input.refundAmount
      : original?.amount || 0
  );

  const exchangeRate = original?.exchangeRate || 1;
  const currency = original?.currency || 'INR';
  const inrRefundAmount = roundCurrency(refundAmount * exchangeRate);
  const isIntraState = original?.isIntraState ?? true;
  const isExport = original?.isExport ?? false;

  const gstReversal = computeCreditNoteGstReversal({
    refundAmount: currency === 'INR' ? refundAmount : inrRefundAmount,
    isIntraState,
    isExport,
  });

  const reason = (input.reason || 'Refund Processed').trim();
  const gatewayRefundId =
    input.gatewayRefundId || `MANUAL_RFND_${crypto.randomBytes(6).toString('hex').toUpperCase()}`;

  // Razorpay subscriptions to stop once the plan is taken away (filled inside the transaction)
  let subscriptionsToStop: string[] = [];

  const creditNote = await prisma.$transaction(async (tx) => {
    const creditNoteNumber = await allocateNextCreditNoteNumber(tx, refundDate);

    const creditNote = await tx.creditNote.create({
      data: {
        creditNoteNumber,
        refundDate,
        originalOrderId:
          original?.originalOrderId ||
          input.originalOrderId ||
          input.gatewayOrderId ||
          input.gatewayPaymentId ||
          'UNKNOWN',
        originalOrderType: original?.originalOrderType || 'COURSE',
        originalInvoiceNumber: original?.originalInvoiceNumber || null,
        userId: original?.userId || null,
        customerName: original?.customerName || null,
        customerEmail: original?.customerEmail || input.email || null,
        customerGstin: original?.customerGstin || null,
        placeOfSupply: original?.placeOfSupply || 'Karnataka (29)',
        sacCode: original?.sacCode || '998439',
        currency,
        exchangeRate,
        refundAmount,
        inrRefundAmount,
        taxableReversed: gstReversal.taxableReversed,
        cgstRate: gstReversal.cgstRate,
        cgstReversed: gstReversal.cgstReversed,
        sgstRate: gstReversal.sgstRate,
        sgstReversed: gstReversal.sgstReversed,
        igstRate: gstReversal.igstRate,
        igstReversed: gstReversal.igstReversed,
        reason,
        gatewayRefundId,
        gatewayPaymentId: input.gatewayPaymentId || original?.razorpayPaymentId || null,
        acquirerRrn: input.acquirerRrn || null,
        status: input.status || 'PROCESSED',
      },
    });

    if (input.revokeAccess !== false && original) {
      if (original.originalOrderType === 'COURSE') {
        await tx.purchase
          .update({
            where: { id: original.originalOrderId },
            data: { accessRevoked: true, paymentStatus: 'REFUNDED', refundedAt: refundDate },
          })
          .catch(() => null);
      } else if (original.originalOrderType === 'BUNDLE') {
        await tx.bundlePurchase
          .update({
            where: { id: original.originalOrderId },
            data: { accessRevoked: true, paymentStatus: 'REFUNDED', refundedAt: refundDate },
          })
          .catch(() => null);
      } else if (original.originalOrderType === 'SUBSCRIPTION' && original.userId) {
        const u = await tx.user.findUnique({ where: { id: original.userId } });
        // The refunded subscription and the user's current one: both must stop charging, or the
        // next renewal bills a refunded customer and the webhook grants the plan again.
        subscriptionsToStop = recurringSubscriptionIds(original.subscriptionId, u?.razorpaySubscriptionId);
        if (u && u.plan !== 'FREE') {
          await tx.user.update({
            where: { id: u.id },
            data: {
              plan: 'FREE',
              planInterval: null,
              razorpaySubscriptionId: null,
              planExpiresAt: refundDate,
            },
          });
        }
      }
    }

    return creditNote;
  });

  if (subscriptionsToStop.length > 0) {
    await cancelSubscriptionsAfterRefund(subscriptionsToStop, {
      userId: original?.userId ?? null,
      creditNoteNumber: creditNote.creditNoteNumber,
      reason,
    });
  }
  return creditNote;
}

/**
 * Finance Admin action: optionally triggers live Razorpay refund API (`client.payments.refund`)
 * or records an offline/bank refund, and issues a sequential Credit Note with GST reversal.
 */
export async function issueAdminRefundAndCreditNote(params: {
  originalOrderId: string;
  refundAmount?: number;
  reason: string;
  executeGatewayRefund: boolean;
}) {
  const original = await resolveOrderForRefund({ originalOrderId: params.originalOrderId });
  if (!original) {
    throw new Error(`Order ${params.originalOrderId} was not found.`);
  }

  const existingCredits = await prisma.creditNote.findMany({
    where: { originalOrderId: original.originalOrderId, status: { not: 'FAILED' } },
    select: { refundAmount: true },
  });
  const refundedSoFar = existingCredits.reduce((s, c) => s + c.refundAmount, 0);
  const remainingRefundable = roundCurrency(original.amount - refundedSoFar);

  if (remainingRefundable <= 0) {
    throw new Error(
      `Order ${original.originalInvoiceNumber || original.originalOrderId} has already been fully refunded.`
    );
  }

  const requestedAmount = roundCurrency(
    params.refundAmount && params.refundAmount > 0 ? params.refundAmount : remainingRefundable
  );
  if (requestedAmount > remainingRefundable + 0.01) {
    throw new Error(
      `Refund amount (${requestedAmount.toFixed(2)}) exceeds remaining refundable balance (${remainingRefundable.toFixed(2)}).`
    );
  }

  let gatewayRefundId: string | null = null;
  let acquirerRrn: string | null = null;
  let refundDate = new Date();
  let status = 'PROCESSED';

  if (params.executeGatewayRefund) {
    if (!original.razorpayPaymentId || !original.razorpayPaymentId.startsWith('pay_')) {
      throw new Error(
        'Cannot execute Razorpay API refund because this order does not have a live Razorpay payment ID (pay_...). Uncheck live gateway refund to issue an offline Credit Note.'
      );
    }

    const client = await getRazorpayClient();
    const refundRes: any = await client.payments.refund(original.razorpayPaymentId, {
      amount: Math.round(requestedAmount * 100),
      notes: {
        reason: params.reason,
        originalOrderId: original.originalOrderId,
        invoiceNumber: original.originalInvoiceNumber || '',
      },
    });
    gatewayRefundId = refundRes?.id || null;
    acquirerRrn = refundRes?.acquirer_data?.arn || refundRes?.acquirer_data?.rrn || null;
    if (typeof refundRes?.created_at === 'number') {
      refundDate = new Date(refundRes.created_at * 1000);
    }
    status = String(refundRes?.status || 'processed').toUpperCase();
  }

  return processRefundAndIssueCreditNote({
    gatewayRefundId,
    gatewayPaymentId: original.razorpayPaymentId,
    originalOrderId: original.originalOrderId,
    refundAmount: requestedAmount,
    refundDate,
    reason: params.reason,
    acquirerRrn,
    status,
    revokeAccess: requestedAmount >= remainingRefundable - 0.01,
  });
}
