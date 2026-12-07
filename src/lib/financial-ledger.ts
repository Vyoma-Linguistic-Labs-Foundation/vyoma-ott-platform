import prisma from '@/lib/prisma';
import {
  computeGstBreakup,
  normalizeGstin,
  isValidIndianGstin,
  resolvePlaceOfSupply,
} from '@/lib/invoice';

export interface UnifiedOrderRow {
  id: string;
  invoiceNumber: string | null;
  invoiceType: 'B2B' | 'B2C' | 'EXPORT';
  type: 'COURSE' | 'BUNDLE' | 'SUBSCRIPTION' | 'GIFT';
  productName: string;
  currency: 'INR' | 'USD';
  basePrice: number;
  discountAmount: number;
  taxableAmount: number;
  cgstRate: number;
  cgstAmount: number;
  sgstRate: number;
  sgstAmount: number;
  igstRate: number;
  igstAmount: number;
  amount: number;
  createdAt: Date;
  user: {
    name?: string | null;
    email?: string | null;
    state?: string | null;
    stateCode?: string | null;
    gstin?: string | null;
    address?: string | null;
    country?: string | null;
  };
  hsnCode: string;
  placeOfSupply: string;
  stateCode: string;
  customerGstin: string | null;
  billingAddress: string;
  razorpayOrderId: string | null;
  razorpayPaymentId: string | null;
}

function buildOrderRow(params: {
  id: string;
  invoiceNumber?: string | null;
  type: UnifiedOrderRow['type'];
  productName: string;
  amount: number;
  basePriceGross?: number | null;
  discountGross?: number | null;
  currency?: 'INR' | 'USD';
  createdAt: Date;
  user?: UnifiedOrderRow['user'] | null;
  hsnCode?: string | null;
  placeOfSupply?: string | null;
  stateCode?: string | null;
  customerGstin?: string | null;
  billingAddress?: string | null;
  razorpayOrderId?: string | null;
  razorpayPaymentId?: string | null;
}): UnifiedOrderRow {
  const user = params.user || { name: 'Guest User', email: 'N/A' };
  const cleanGstin = normalizeGstin(params.customerGstin || user.gstin);
  const validGstin = isValidIndianGstin(cleanGstin) ? cleanGstin : null;

  const pos = resolvePlaceOfSupply({
    placeOfSupply: params.placeOfSupply,
    userState: user.state,
    userStateCode: params.stateCode || user.stateCode,
    customerGstin: validGstin,
    country: user.country,
  });

  const gst = computeGstBreakup({
    paidAmount: params.amount,
    basePriceGross: params.basePriceGross,
    discountGross: params.discountGross,
    isIntraState: pos.isIntraState,
    isExport: pos.isExport,
  });

  const invoiceType: UnifiedOrderRow['invoiceType'] = pos.isExport
    ? 'EXPORT'
    : validGstin
      ? 'B2B'
      : 'B2C';

  return {
    id: params.id,
    invoiceNumber: params.invoiceNumber || null,
    invoiceType,
    type: params.type,
    productName: params.productName,
    currency: params.currency || (pos.isExport ? 'USD' : 'INR'),
    basePrice: gst.basePrice,
    discountAmount: gst.discount,
    taxableAmount: gst.taxableAmount,
    cgstRate: gst.cgstRate,
    cgstAmount: gst.cgstAmount,
    sgstRate: gst.sgstRate,
    sgstAmount: gst.sgstAmount,
    igstRate: gst.igstRate,
    igstAmount: gst.igstAmount,
    amount: gst.totalAmount,
    createdAt: params.createdAt,
    user,
    hsnCode: (params.hsnCode || '998439').trim(),
    placeOfSupply: params.placeOfSupply || pos.placeOfSupplyLabel,
    stateCode: params.stateCode || pos.stateCode,
    customerGstin: validGstin,
    billingAddress: params.billingAddress || user.address || 'Registered Account Address',
    razorpayOrderId: params.razorpayOrderId || null,
    razorpayPaymentId: params.razorpayPaymentId || null,
  };
}

/**
 * Loads and normalizes all Course purchases, Bundle purchases, Subscription ledger events,
 * and Gift voucher purchases sorted newest-first for the Finance dashboard and CSV export.
 */
export async function getUnifiedFinancialOrders(): Promise<UnifiedOrderRow[]> {
  const [standardPurchases, bundlePurchases, telemetryOrders] = await Promise.all([
    prisma.purchase.findMany({
      orderBy: { createdAt: 'desc' },
      include: { user: true, course: true },
    }),
    prisma.bundlePurchase.findMany({
      orderBy: { createdAt: 'desc' },
      include: { user: true, bundle: true },
    }),
    prisma.telemetryEvent.findMany({
      where: { eventType: { in: ['PLAN_UPGRADE', 'AUTO_RENEWAL', 'GIFT_PURCHASED'] } },
      orderBy: { createdAt: 'desc' },
    }),
  ]);

  const userIds = [...new Set(telemetryOrders.map((e) => e.userId).filter(Boolean))] as string[];
  const telemetryUsers = userIds.length
    ? await prisma.user.findMany({ where: { id: { in: userIds } } })
    : [];
  const userMap = new Map(telemetryUsers.map((u) => [u.id, u]));

  const rawLedger: UnifiedOrderRow[] = [
    ...standardPurchases.map((p) =>
      buildOrderRow({
        id: p.id,
        invoiceNumber: p.invoiceNumber,
        type: 'COURSE',
        productName: p.course?.title || 'Unknown Course',
        amount: Number(p.amount ?? p.course?.price ?? 0),
        basePriceGross: p.basePrice ?? p.course?.price ?? null,
        discountGross: p.discountAmount ?? 0,
        createdAt: p.createdAt,
        user: p.user,
        hsnCode: p.hsnCode,
        placeOfSupply: p.placeOfSupply,
        stateCode: p.stateCode,
        customerGstin: p.customerGstin,
        billingAddress: p.billingAddress,
        razorpayOrderId: p.razorpayOrderId,
        razorpayPaymentId: p.razorpayPaymentId,
      })
    ),
    ...bundlePurchases.map((p) =>
      buildOrderRow({
        id: p.id,
        invoiceNumber: p.invoiceNumber,
        type: 'BUNDLE',
        productName: p.bundle?.title || 'Unknown Bundle',
        amount: Number(p.amount ?? p.bundle?.price ?? 0),
        basePriceGross: p.basePrice ?? p.bundle?.price ?? null,
        discountGross: p.discountAmount ?? 0,
        createdAt: p.createdAt,
        user: p.user,
        hsnCode: p.hsnCode,
        placeOfSupply: p.placeOfSupply,
        stateCode: p.stateCode,
        customerGstin: p.customerGstin,
        billingAddress: p.billingAddress,
        razorpayOrderId: p.razorpayOrderId,
        razorpayPaymentId: p.razorpayPaymentId,
      })
    ),
    ...telemetryOrders.map((e) => {
      let meta: Record<string, any> = {};
      try {
        meta = JSON.parse(e.metadata || '{}');
      } catch {}
      const user = e.userId ? userMap.get(e.userId) : null;
      const isGift = e.eventType === 'GIFT_PURCHASED';

      const productName = isGift
        ? `Gift Membership: ${meta.planName || 'PLATINUM'} (${meta.months || 12}M × ${meta.quantity || 1})`
        : meta.productName ||
          `Vyoma ${meta.to || meta.plan || user?.plan || 'Membership'} (${meta.interval || user?.planInterval || 'YEARLY'})`;

      const fallbackSubAmount =
        typeof meta.amount === 'number'
          ? meta.amount
          : meta.plan === 'PLATINUM' || meta.to === 'PLATINUM'
            ? meta.interval === 'YEARLY' ? 490 : 49
            : 390;

      const currency: 'INR' | 'USD' =
        meta.currency === 'USD' ? 'USD' : 'INR';

      return buildOrderRow({
        id: isGift ? `gift-${e.id}` : `sub-${e.id}`,
        invoiceNumber: typeof meta.invoiceNumber === 'string' ? meta.invoiceNumber : null,
        type: isGift ? 'GIFT' : 'SUBSCRIPTION',
        productName,
        amount: isGift ? Number(meta.amount || 0) : Number(fallbackSubAmount),
        basePriceGross: typeof meta.basePriceGross === 'number' ? meta.basePriceGross : null,
        discountGross: typeof meta.discountGross === 'number' ? meta.discountGross : 0,
        currency,
        createdAt: e.createdAt,
        user: user || { name: meta.senderName || 'Subscriber', email: meta.email || 'N/A', country: meta.country || 'IN' },
        hsnCode: meta.sacCode || meta.hsnCode || '998439',
        placeOfSupply: meta.placeOfSupply,
        stateCode: meta.stateCode,
        customerGstin: meta.customerGstin,
        billingAddress: meta.billingAddress,
        razorpayOrderId: meta.razorpayOrderId || meta.orderId || meta.subscriptionId || `REF-${e.sourceId}`,
        razorpayPaymentId: meta.razorpayPaymentId || meta.paymentId || meta.orderId || null,
      });
    }),
  ];

  return rawLedger.sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );
}
