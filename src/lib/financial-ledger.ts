import prisma from '@/lib/prisma';
import {
  computeGstBreakup,
  findGstState,
  getIndianFinancialYear,
  normalizeGstin,
  isValidIndianGstin,
  resolvePlaceOfSupply,
} from '@/lib/invoice';
import { computeForexFromConversion, roundInr2 } from '@/lib/forex';
import { auditAndDedupeLedgerRows, isTaxEquationBalanced } from '@/lib/ledger-audit';

export type OrderPaymentStatus =
  | 'PAID'
  | 'REFUNDED'
  | 'PARTIAL_REFUND'
  | 'CANCELLED'
  | 'PENDING';

export interface UnifiedOrderRow {
  id: string;
  invoiceNumber: string | null;
  invoiceType: 'B2B' | 'B2C' | 'EXPORT';
  type: 'COURSE' | 'BUNDLE' | 'SUBSCRIPTION' | 'GIFT';
  financialYear: string;
  productName: string;
  customerId: string;
  customerCountry: string;
  currency: string;
  amountBilledForeign: number;
  exchangeRateApplied: number;
  inrEquivalentAmount: number;
  fxSource: string;
  taxCountryApplied: string;
  isOverseas: boolean;
  isIntraState: boolean;
  zeroRatedGstVerified: boolean;
  basePrice: number;
  discountAmount: number;
  taxableAmount: number;
  taxableValueInr: number;
  cgstRate: number;
  cgstAmount: number;
  sgstRate: number;
  sgstAmount: number;
  igstRate: number;
  igstAmount: number;
  totalTaxAmount: number;
  amount: number;
  taxEquationBalanced: boolean;
  paymentStatus: OrderPaymentStatus;
  paymentMethod: string;
  gatewayFee: number;
  gatewayTax: number;
  gatewayTotalFees: number;
  createdAt: Date;
  user: {
    id?: string | null;
    name?: string | null;
    email?: string | null;
    state?: string | null;
    stateCode?: string | null;
    gstin?: string | null;
    address?: string | null;
    country?: string | null;
  };
  hsnCode: string;
  billingState: string;
  placeOfSupply: string;
  placeOfSupplyState: string;
  stateCode: string;
  customerGstin: string | null;
  billingAddress: string;
  razorpayOrderId: string | null;
  razorpayPaymentId: string | null;
}

function inferPaymentMethod(params: {
  explicit?: string | null;
  settledMethod?: string | null;
  razorpayPaymentId?: string | null;
  razorpayOrderId?: string | null;
  amount: number;
}): string {
  const raw = (params.explicit || params.settledMethod || '').trim();
  if (raw) return raw.toUpperCase();
  const payId = (params.razorpayPaymentId || '').trim();
  const ordId = (params.razorpayOrderId || '').trim();
  if (payId.startsWith('pay_')) return 'RAZORPAY';
  if (ordId.startsWith('sub_') || payId.startsWith('sub_')) return 'RAZORPAY_MANDATE';
  if (payId.startsWith('WP-') || ordId.startsWith('WP-')) return 'LEGACY_WP';
  if (params.amount === 0) return 'ADMIN_SYSTEM';
  return 'RAZORPAY';
}

function buildOrderRow(params: {
  id: string;
  invoiceNumber?: string | null;
  type: UnifiedOrderRow['type'];
  productName: string;
  amount: number;
  basePriceGross?: number | null;
  discountGross?: number | null;
  currency?: string | null;
  exchangeRate?: number | null;
  inrAmount?: number | null;
  fxSource?: string | null;
  taxCountry?: string | null;
  country?: string | null;
  gatewayFee?: number | null;
  gatewayTax?: number | null;
  paymentStatus?: OrderPaymentStatus;
  paymentMethod?: string | null;
  settledMethod?: string | null;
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
  const user = params.user || { id: null, name: 'Guest User', email: 'N/A' };
  const cleanGstin = normalizeGstin(params.customerGstin || user.gstin);
  const validGstin = isValidIndianGstin(cleanGstin) ? cleanGstin : null;
  const resolvedCountry = params.country || user.country || 'IN';

  const pos = resolvePlaceOfSupply({
    placeOfSupply: params.placeOfSupply,
    userState: user.state,
    userStateCode: params.stateCode || user.stateCode,
    customerGstin: validGstin,
    country: resolvedCountry,
  });

  const gst = computeGstBreakup({
    paidAmount: params.amount,
    basePriceGross: params.basePriceGross,
    discountGross: params.discountGross,
    isIntraState: pos.isIntraState,
    isExport: pos.isExport,
  });

  const billedCurrency =
    params.currency && params.currency.trim()
      ? params.currency.trim().toUpperCase()
      : pos.isExport
        ? 'USD'
        : 'INR';

  const fx = computeForexFromConversion({
    currency: billedCurrency,
    majorAmount: gst.totalAmount,
    explicitRate: params.exchangeRate,
    explicitInrAmount: params.inrAmount,
    fxSource: params.fxSource,
    country: resolvedCountry,
  });

  const invoiceType: UnifiedOrderRow['invoiceType'] = pos.isExport
    ? 'EXPORT'
    : validGstin
      ? 'B2B'
      : 'B2C';

  const gatewayFee = roundInr2(Number(params.gatewayFee) || 0);
  const gatewayTax = roundInr2(Number(params.gatewayTax) || 0);
  const billingMatched = findGstState(user.state) || findGstState(user.stateCode);
  const billingState = pos.isExport
    ? `Foreign (${fx.customerCountry})`
    : billingMatched
      ? `${billingMatched.name} (${billingMatched.code})`
      : (user.state || '').trim() || pos.placeOfSupplyLabel;
  const placeOfSupplyState = pos.placeOfSupplyLabel;
  const taxableValueInr = pos.isExport
    ? fx.inrAmount
    : billedCurrency === 'INR'
      ? gst.taxableAmount
      : roundInr2(gst.taxableAmount * fx.exchangeRate);

  const taxEquationBalanced = isTaxEquationBalanced({
    taxableAmount: gst.taxableAmount,
    cgstAmount: gst.cgstAmount,
    sgstAmount: gst.sgstAmount,
    igstAmount: gst.igstAmount,
    amount: gst.totalAmount,
  });

  return {
    id: params.id,
    invoiceNumber: params.invoiceNumber || null,
    invoiceType,
    type: params.type,
    financialYear: getIndianFinancialYear(params.createdAt),
    productName: params.productName,
    customerId: user.id || 'GUEST',
    customerCountry: fx.customerCountry,
    currency: fx.currency,
    amountBilledForeign: fx.amountForeign,
    exchangeRateApplied: fx.exchangeRate,
    inrEquivalentAmount: fx.inrAmount,
    fxSource: fx.fxSource,
    taxCountryApplied: params.taxCountry || fx.taxCountry,
    isOverseas: fx.isOverseasZeroRated,
    isIntraState: pos.isIntraState,
    zeroRatedGstVerified: fx.isOverseasZeroRated ? gst.totalTax === 0 : true,
    basePrice: gst.basePrice,
    discountAmount: gst.discount,
    taxableAmount: gst.taxableAmount,
    taxableValueInr,
    cgstRate: gst.cgstRate,
    cgstAmount: gst.cgstAmount,
    sgstRate: gst.sgstRate,
    sgstAmount: gst.sgstAmount,
    igstRate: gst.igstRate,
    igstAmount: gst.igstAmount,
    totalTaxAmount: gst.totalTax,
    amount: gst.totalAmount,
    taxEquationBalanced,
    paymentStatus: params.paymentStatus || 'PAID',
    paymentMethod: inferPaymentMethod({
      explicit: params.paymentMethod,
      settledMethod: params.settledMethod,
      razorpayPaymentId: params.razorpayPaymentId,
      razorpayOrderId: params.razorpayOrderId,
      amount: gst.totalAmount,
    }),
    gatewayFee,
    gatewayTax,
    gatewayTotalFees: roundInr2(gatewayFee + gatewayTax),
    createdAt: params.createdAt,
    user,
    hsnCode: (params.hsnCode || '998439').trim(),
    billingState,
    placeOfSupply: params.placeOfSupply || pos.placeOfSupplyLabel,
    placeOfSupplyState,
    stateCode: params.stateCode || pos.stateCode,
    customerGstin: validGstin,
    billingAddress: params.billingAddress || user.address || 'Registered Account Address',
    razorpayOrderId: params.razorpayOrderId || null,
    razorpayPaymentId: params.razorpayPaymentId || null,
  };
}

/**
 * Loads, deduplicates, and audits all Course, Bundle, Subscription, and Gift orders
 * sorted newest-first along with integrity check metrics.
 */
/**
 * @param options.since  Optional: only orders created on/after this date. Leave it out (as every
 *                       existing caller does) to load the full ledger.
 */
export async function getMasterSalesAuditReport(options: { since?: Date | null } = {}): Promise<{
  orders: UnifiedOrderRow[];
  duplicateOrderIdsRemoved: number;
  duplicateGatewayPaymentIds: string[];
  unbalancedOrderIds: string[];
  allTaxEquationsBalanced: boolean;
}> {
  const [standardPurchases, bundlePurchases, telemetryOrders, settlementItems, creditNotes] =
    await Promise.all([
      prisma.purchase.findMany({
        ...(options.since && { where: { createdAt: { gte: options.since } } }),
        orderBy: { createdAt: 'desc' },
        include: {
          user: {
            select: {
              id: true,
              name: true,
              email: true,
              state: true,
              stateCode: true,
              gstin: true,
              address: true,
              country: true,
            },
          },
          course: {
            select: {
              title: true,
              price: true,
            },
          },
        },
      }),
      prisma.bundlePurchase.findMany({
        ...(options.since && { where: { createdAt: { gte: options.since } } }),
        orderBy: { createdAt: 'desc' },
        include: {
          user: {
            select: {
              id: true,
              name: true,
              email: true,
              state: true,
              stateCode: true,
              gstin: true,
              address: true,
              country: true,
            },
          },
          bundle: {
            select: {
              title: true,
              price: true,
            },
          },
        },
      }),
      prisma.telemetryEvent.findMany({
        where: {
          eventType: {
            in: ['PLAN_UPGRADE', 'AUTO_RENEWAL', 'SUBSCRIPTION_CANCELLED', 'GIFT_PURCHASED'],
          },
          ...(options.since && { createdAt: { gte: options.since } }),
        },
        select: {
          id: true,
          eventType: true,
          sourceId: true,
          userId: true,
          metadata: true,
          createdAt: true,
        },
        orderBy: { createdAt: 'desc' },
      }),
      prisma.gatewaySettlementItem
        .findMany({
          where: { platformOrderId: { not: null } },
          select: { platformOrderId: true, gatewayFee: true, gstOnFee: true, method: true },
        })
        .catch(() => []),
      prisma.creditNote
        .findMany({
          where: { status: { not: 'FAILED' } },
          select: { originalOrderId: true, refundAmount: true },
        })
        .catch(() => []),
    ]);

  const settledMap = new Map<string, { fee: number; tax: number; method: string | null }>();
  for (const si of settlementItems) {
    if (!si.platformOrderId) continue;
    const prev = settledMap.get(si.platformOrderId) || { fee: 0, tax: 0, method: null };
    settledMap.set(si.platformOrderId, {
      fee: roundInr2(prev.fee + si.gatewayFee),
      tax: roundInr2(prev.tax + si.gstOnFee),
      method: prev.method || si.method || null,
    });
  }

  const refundedByOrder = new Map<string, number>();
  for (const cn of creditNotes) {
    refundedByOrder.set(
      cn.originalOrderId,
      roundInr2((refundedByOrder.get(cn.originalOrderId) || 0) + cn.refundAmount)
    );
  }

  const userIds = [...new Set(telemetryOrders.map((e) => e.userId).filter(Boolean))] as string[];
  const telemetryUsers = userIds.length
    ? await prisma.user.findMany({
        where: { id: { in: userIds } },
        select: {
          id: true,
          name: true,
          email: true,
          plan: true,
          planInterval: true,
          state: true,
          stateCode: true,
          gstin: true,
          address: true,
          country: true,
        },
      })
    : [];
  const userMap = new Map(telemetryUsers.map((u) => [u.id, u]));

  const resolveStatus = (
    orderId: string,
    paidAmount: number,
    explicitRevoked?: boolean,
    explicitStatus?: string | null,
    isCancelled?: boolean
  ): OrderPaymentStatus => {
    if (isCancelled) return 'CANCELLED';
    const refundedAmt = refundedByOrder.get(orderId) || 0;
    if (explicitRevoked || explicitStatus === 'REFUNDED' || (paidAmount > 0 && refundedAmt >= paidAmount - 0.01)) {
      return 'REFUNDED';
    }
    if (refundedAmt > 0) return 'PARTIAL_REFUND';
    if (explicitStatus === 'PENDING') return 'PENDING';
    return 'PAID';
  };

  const rawLedger: UnifiedOrderRow[] = [
    ...standardPurchases.map((p) => {
      const settled = settledMap.get(p.id);
      const amt = Number(p.amount ?? p.course?.price ?? 0);
      return buildOrderRow({
        id: p.id,
        invoiceNumber: p.invoiceNumber,
        type: 'COURSE',
        productName: p.course?.title || 'Unknown Course',
        amount: amt,
        basePriceGross: p.basePrice ?? p.course?.price ?? null,
        discountGross: p.discountAmount ?? 0,
        currency: p.currency,
        exchangeRate: p.exchangeRate,
        inrAmount: p.inrAmount,
        taxCountry: p.taxCountry,
        country: p.user?.country,
        gatewayFee: p.gatewayFee ?? settled?.fee ?? 0,
        gatewayTax: p.gatewayTax ?? settled?.tax ?? 0,
        paymentMethod: p.paymentMethod,
        settledMethod: settled?.method,
        paymentStatus: resolveStatus(p.id, amt, p.accessRevoked, p.paymentStatus),
        createdAt: p.createdAt,
        user: p.user,
        hsnCode: p.hsnCode,
        placeOfSupply: p.placeOfSupply,
        stateCode: p.stateCode,
        customerGstin: p.customerGstin,
        billingAddress: p.billingAddress,
        razorpayOrderId: p.razorpayOrderId,
        razorpayPaymentId: p.razorpayPaymentId,
      });
    }),
    ...bundlePurchases.map((p) => {
      const settled = settledMap.get(p.id);
      const amt = Number(p.amount ?? p.bundle?.price ?? 0);
      return buildOrderRow({
        id: p.id,
        invoiceNumber: p.invoiceNumber,
        type: 'BUNDLE',
        productName: p.bundle?.title || 'Unknown Bundle',
        amount: amt,
        basePriceGross: p.basePrice ?? p.bundle?.price ?? null,
        discountGross: p.discountAmount ?? 0,
        currency: p.currency,
        exchangeRate: p.exchangeRate,
        inrAmount: p.inrAmount,
        taxCountry: p.taxCountry,
        country: p.user?.country,
        gatewayFee: p.gatewayFee ?? settled?.fee ?? 0,
        gatewayTax: p.gatewayTax ?? settled?.tax ?? 0,
        paymentMethod: p.paymentMethod,
        settledMethod: settled?.method,
        paymentStatus: resolveStatus(p.id, amt, p.accessRevoked, p.paymentStatus),
        createdAt: p.createdAt,
        user: p.user,
        hsnCode: p.hsnCode,
        placeOfSupply: p.placeOfSupply,
        stateCode: p.stateCode,
        customerGstin: p.customerGstin,
        billingAddress: p.billingAddress,
        razorpayOrderId: p.razorpayOrderId,
        razorpayPaymentId: p.razorpayPaymentId,
      });
    }),
    ...telemetryOrders.map((e) => {
      let meta: Record<string, any> = {};
      try {
        meta = JSON.parse(e.metadata || '{}');
      } catch {}
      const user = e.userId ? userMap.get(e.userId) : null;
      const isGift = e.eventType === 'GIFT_PURCHASED';
      const metaStatus =
        typeof meta.paymentStatus === 'string' ? meta.paymentStatus.trim().toUpperCase() : null;
      const isCancelled =
        e.eventType === 'SUBSCRIPTION_CANCELLED' ||
        metaStatus === 'CANCELLED' ||
        metaStatus === 'FAILED';
      const orderId = isGift ? `gift-${e.id}` : `sub-${e.id}`;
      const settled = settledMap.get(orderId);

      const productName = isGift
        ? `Gift Membership: ${meta.planName || 'PLATINUM'} (${meta.months || 12}M × ${meta.quantity || 1})`
        : isCancelled
          ? meta.productName ||
            `Subscription Change: ${e.sourceId || `${meta.previousPlan || 'PAID'} -> FREE`} (Cancelled / Downgraded)`
          : meta.productName ||
            `Vyoma ${meta.to || meta.plan || user?.plan || 'Membership'} (${meta.interval || user?.planInterval || 'YEARLY'})`;

      const fallbackSubAmount = isCancelled
        ? 0
        : typeof meta.amount === 'number'
          ? meta.amount
          : meta.plan === 'PLATINUM' || meta.to === 'PLATINUM'
            ? meta.interval === 'YEARLY' ? 490 : 49
            : meta.interval === 'MONTHLY' ? 39 : 390;

      const amt = isCancelled ? 0 : isGift ? Number(meta.amount || 0) : Number(fallbackSubAmount);
      const country = meta.country || user?.country || 'IN';
      const isCountryIndia = String(country).trim().toUpperCase() === 'IN';
      const currency =
        typeof meta.currency === 'string' && meta.currency.trim()
          ? meta.currency.trim().toUpperCase()
          : isCountryIndia
            ? 'INR'
            : 'USD';

      return buildOrderRow({
        id: orderId,
        invoiceNumber: typeof meta.invoiceNumber === 'string' ? meta.invoiceNumber : null,
        type: isGift ? 'GIFT' : 'SUBSCRIPTION',
        productName,
        amount: amt,
        basePriceGross: typeof meta.basePriceGross === 'number' ? meta.basePriceGross : null,
        discountGross: typeof meta.discountGross === 'number' ? meta.discountGross : 0,
        currency,
        exchangeRate: typeof meta.exchangeRate === 'number' ? meta.exchangeRate : null,
        inrAmount: typeof meta.inrAmount === 'number' ? meta.inrAmount : null,
        fxSource: typeof meta.fxSource === 'string' ? meta.fxSource : null,
        taxCountry: typeof meta.taxCountry === 'string' ? meta.taxCountry : null,
        country,
        gatewayFee: typeof meta.gatewayFee === 'number' ? meta.gatewayFee : settled?.fee ?? 0,
        gatewayTax: typeof meta.gatewayTax === 'number' ? meta.gatewayTax : settled?.tax ?? 0,
        paymentMethod: typeof meta.paymentMethod === 'string' ? meta.paymentMethod : null,
        settledMethod: settled?.method,
        paymentStatus: resolveStatus(
          orderId,
          amt,
          false,
          metaStatus,
          isCancelled
        ),
        createdAt: e.createdAt,
        user: user || {
          id: e.userId || null,
          name: meta.customerName || meta.senderName || (meta.email ? String(meta.email).split('@')[0] : 'WordPress Customer'),
          email: meta.email || 'N/A',
          state: meta.placeOfSupply || null,
          stateCode: meta.stateCode || null,
          address: meta.billingAddress || null,
          country,
        },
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

  const typePriority: Record<UnifiedOrderRow['type'], number> = {
    COURSE: 0,
    BUNDLE: 1,
    GIFT: 2,
    SUBSCRIPTION: 3,
  };
  rawLedger.sort((a, b) => {
    const diff = new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    if (diff !== 0) return diff;
    return (typePriority[a.type] ?? 9) - (typePriority[b.type] ?? 9);
  });
  const audited = auditAndDedupeLedgerRows(rawLedger);

  return {
    orders: audited.rows,
    duplicateOrderIdsRemoved: audited.duplicateOrderIdsRemoved,
    duplicateGatewayPaymentIds: audited.duplicateGatewayPaymentIds,
    unbalancedOrderIds: audited.unbalancedOrderIds,
    allTaxEquationsBalanced: audited.allTaxEquationsBalanced,
  };
}

export async function getUnifiedFinancialOrders(options: { since?: Date | null } = {}): Promise<UnifiedOrderRow[]> {
  const { orders } = await getMasterSalesAuditReport(options);
  return orders;
}
