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

export interface UnifiedOrderRow {
  id: string;
  invoiceNumber: string | null;
  invoiceType: 'B2B' | 'B2C' | 'EXPORT';
  type: 'COURSE' | 'BUNDLE' | 'SUBSCRIPTION' | 'GIFT';
  financialYear: string;
  productName: string;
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
  gatewayFee: number;
  gatewayTax: number;
  gatewayTotalFees: number;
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
  billingState: string;
  placeOfSupply: string;
  placeOfSupplyState: string;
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
  currency?: string | null;
  exchangeRate?: number | null;
  inrAmount?: number | null;
  fxSource?: string | null;
  taxCountry?: string | null;
  country?: string | null;
  gatewayFee?: number | null;
  gatewayTax?: number | null;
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

  return {
    id: params.id,
    invoiceNumber: params.invoiceNumber || null,
    invoiceType,
    type: params.type,
    financialYear: getIndianFinancialYear(params.createdAt),
    productName: params.productName,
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
 * Loads and normalizes all Course purchases, Bundle purchases, Subscription ledger events,
 * and Gift voucher purchases sorted newest-first for Finance dashboards and CSV exports.
 */
export async function getUnifiedFinancialOrders(): Promise<UnifiedOrderRow[]> {
  const [standardPurchases, bundlePurchases, telemetryOrders, settlementItems] = await Promise.all([
    prisma.purchase.findMany({
      orderBy: { createdAt: 'desc' },
      include: { user: true, course: true },
    }),
    prisma.bundlePurchase.findMany({
      orderBy: { createdAt: 'desc' },
      include: { user: true, bundle: true },
    }),
    prisma.telemetryEvent.findMany({
      where: { eventType: { in: ['PLAN_UPGRADE', 'AUTO_RENEWAL', 'SUBSCRIPTION_CANCELLED', 'GIFT_PURCHASED'] } },
      orderBy: { createdAt: 'desc' },
    }),
    prisma.gatewaySettlementItem
      .findMany({
        where: { platformOrderId: { not: null } },
        select: { platformOrderId: true, gatewayFee: true, gstOnFee: true },
      })
      .catch(() => []),
  ]);

  const settledFeeMap = new Map<string, { fee: number; tax: number }>();
  for (const si of settlementItems) {
    if (!si.platformOrderId) continue;
    const prev = settledFeeMap.get(si.platformOrderId) || { fee: 0, tax: 0 };
    settledFeeMap.set(si.platformOrderId, {
      fee: roundInr2(prev.fee + si.gatewayFee),
      tax: roundInr2(prev.tax + si.gstOnFee),
    });
  }

  const userIds = [...new Set(telemetryOrders.map((e) => e.userId).filter(Boolean))] as string[];
  const telemetryUsers = userIds.length
    ? await prisma.user.findMany({ where: { id: { in: userIds } } })
    : [];
  const userMap = new Map(telemetryUsers.map((u) => [u.id, u]));

  const rawLedger: UnifiedOrderRow[] = [
    ...standardPurchases.map((p) => {
      const settled = settledFeeMap.get(p.id);
      return buildOrderRow({
        id: p.id,
        invoiceNumber: p.invoiceNumber,
        type: 'COURSE',
        productName: p.course?.title || 'Unknown Course',
        amount: Number(p.amount ?? p.course?.price ?? 0),
        basePriceGross: p.basePrice ?? p.course?.price ?? null,
        discountGross: p.discountAmount ?? 0,
        currency: p.currency,
        exchangeRate: p.exchangeRate,
        inrAmount: p.inrAmount,
        taxCountry: p.taxCountry,
        country: p.user?.country,
        gatewayFee: p.gatewayFee ?? settled?.fee ?? 0,
        gatewayTax: p.gatewayTax ?? settled?.tax ?? 0,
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
      const settled = settledFeeMap.get(p.id);
      return buildOrderRow({
        id: p.id,
        invoiceNumber: p.invoiceNumber,
        type: 'BUNDLE',
        productName: p.bundle?.title || 'Unknown Bundle',
        amount: Number(p.amount ?? p.bundle?.price ?? 0),
        basePriceGross: p.basePrice ?? p.bundle?.price ?? null,
        discountGross: p.discountAmount ?? 0,
        currency: p.currency,
        exchangeRate: p.exchangeRate,
        inrAmount: p.inrAmount,
        taxCountry: p.taxCountry,
        country: p.user?.country,
        gatewayFee: p.gatewayFee ?? settled?.fee ?? 0,
        gatewayTax: p.gatewayTax ?? settled?.tax ?? 0,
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
      const isCancelled = e.eventType === 'SUBSCRIPTION_CANCELLED';
      const orderId = isGift ? `gift-${e.id}` : `sub-${e.id}`;
      const settled = settledFeeMap.get(orderId);

      const productName = isGift
        ? `Gift Membership: ${meta.planName || 'PLATINUM'} (${meta.months || 12}M × ${meta.quantity || 1})`
        : isCancelled
          ? `Subscription Change: ${e.sourceId || `${meta.previousPlan || 'PAID'} -> FREE`} (Cancelled / Downgraded)`
          : meta.productName ||
            `Vyoma ${meta.to || meta.plan || user?.plan || 'Membership'} (${meta.interval || user?.planInterval || 'YEARLY'})`;

      const fallbackSubAmount = isCancelled
        ? 0
        : typeof meta.amount === 'number'
          ? meta.amount
          : meta.plan === 'PLATINUM' || meta.to === 'PLATINUM'
            ? meta.interval === 'YEARLY' ? 490 : 49
            : 390;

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
        amount: isGift ? Number(meta.amount || 0) : Number(fallbackSubAmount),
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
        createdAt: e.createdAt,
        user: user || { name: meta.senderName || 'Subscriber', email: meta.email || 'N/A', country },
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
