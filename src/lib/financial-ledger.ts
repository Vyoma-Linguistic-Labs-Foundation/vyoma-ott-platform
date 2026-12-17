import prisma from '@/lib/prisma';
import {
  computeGstBreakup,
  findGstState,
  formatCustomerLocationLabel,
  getIndianFinancialYear,
  normalizeGstin,
  isValidIndianGstin,
  resolvePlaceOfSupply,
} from '@/lib/invoice';
import {
  buildFxLookupKey,
  computeForexFromConversion,
  resolveBatchFxRatesForOrders,
  roundInr2,
  type FxRateMode,
} from '@/lib/forex';
import {
  auditAndDedupeLedgerRows,
  isLegacyWpOrderRow,
  isTaxEquationBalanced,
} from '@/lib/ledger-audit';
export { isLegacyWpOrderRow };

export type OrderPaymentStatus =
  | 'PAID'
  | 'REFUNDED'
  | 'PARTIAL_REFUND'
  | 'CANCELLED'
  | 'PENDING';

export type FinancialLedgerScope = 'LIVE' | 'LEGACY_WP' | 'ALL';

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
  cgstAmountInr: number;
  sgstAmountInr: number;
  igstAmountInr: number;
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
    city?: string | null;
    gstin?: string | null;
    address?: string | null;
    country?: string | null;
  };
  hsnCode: string;
  billingState: string;
  locationDisplay?: string;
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
  posManuallyUpdated?: boolean;
  customerGstin?: string | null;
  billingAddress?: string | null;
  razorpayOrderId?: string | null;
  razorpayPaymentId?: string | null;
}): UnifiedOrderRow {
  const user = params.user || { id: null, name: 'Guest User', email: 'N/A' };
  const cleanGstin = normalizeGstin(params.customerGstin || user.gstin);
  const validGstin = isValidIndianGstin(cleanGstin) ? cleanGstin : null;
  const resolvedCountry = params.country || params.taxCountry || user.country || 'IN';

  const pos = resolvePlaceOfSupply({
    placeOfSupply: params.placeOfSupply,
    userState: user.state,
    userStateCode: params.stateCode || user.stateCode,
    userCity: user.city,
    billingAddress: params.billingAddress || user.address,
    customerGstin: validGstin,
    country: resolvedCountry,
    currency: params.currency,
    posManuallyUpdated: params.posManuallyUpdated,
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
  const locationDisplay = formatCustomerLocationLabel({
    isExport: pos.isExport,
    country: resolvedCountry,
    stateName: pos.stateName,
    userState: user.state,
    userCity: user.city,
    billingAddress: params.billingAddress || user.address,
    placeOfSupply: params.placeOfSupply,
  });
  const taxableValueInr = pos.isExport
    ? fx.inrAmount
    : billedCurrency === 'INR'
      ? gst.taxableAmount
      : roundInr2(fx.inrAmount / 1.18);
  const totalTaxInr = pos.isExport
    ? 0
    : billedCurrency === 'INR'
      ? gst.totalTax
      : roundInr2(fx.inrAmount - taxableValueInr);
  const cgstAmountInr = pos.isExport
    ? 0
    : pos.isIntraState
      ? billedCurrency === 'INR'
        ? gst.cgstAmount
        : roundInr2(totalTaxInr / 2)
      : 0;
  const sgstAmountInr = pos.isExport
    ? 0
    : pos.isIntraState
      ? billedCurrency === 'INR'
        ? gst.sgstAmount
        : roundInr2(totalTaxInr - cgstAmountInr)
      : 0;
  const igstAmountInr = pos.isExport || pos.isIntraState ? 0 : billedCurrency === 'INR' ? gst.igstAmount : totalTaxInr;

  const taxEquationBalanced = isTaxEquationBalanced({
    taxableAmount: gst.taxableAmount,
    cgstAmount: gst.cgstAmount,
    sgstAmount: gst.sgstAmount,
    igstAmount: gst.igstAmount,
    amount: gst.totalAmount,
  });

  const resolvedInvoiceNumber =
    params.invoiceNumber && params.invoiceNumber.trim()
      ? params.invoiceNumber.trim()
      : params.paymentStatus === 'CANCELLED'
        ? null
        : `REF/${getIndianFinancialYear(params.createdAt)}/${params.id.slice(-6).toUpperCase()}`;

  return {
    id: params.id,
    invoiceNumber: resolvedInvoiceNumber,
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
    cgstAmountInr,
    sgstAmountInr,
    igstAmountInr,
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
    locationDisplay,
    placeOfSupply: pos.placeOfSupplyLabel,
    placeOfSupplyState,
    stateCode: pos.stateCode,
    customerGstin: validGstin,
    billingAddress: params.billingAddress || user.address || 'Registered Account Address',
    razorpayOrderId: params.razorpayOrderId || null,
    razorpayPaymentId: params.razorpayPaymentId || null,
  };
}

type MasterLedgerResult = {
  orders: UnifiedOrderRow[];
  duplicateOrderIdsRemoved: number;
  duplicateGatewayPaymentIds: string[];
  unbalancedOrderIds: string[];
  allTaxEquationsBalanced: boolean;
};

const LEDGER_CACHE_TTL_MS = 5 * 60 * 1000;
const LEGACY_LEDGER_CACHE_TTL_MS = 30 * 60 * 1000;
const globalForLedger = globalThis as typeof globalThis & {
  __vyomaFinancialLedgerCache?: Map<string, { value: MasterLedgerResult; expiresAt: number }>;
  __vyomaFinancialLedgerInFlight?: Map<string, Promise<MasterLedgerResult>>;
  __vyomaFinancialLedgerInvalidationListeners?: Set<() => void>;
};

function getLedgerCacheStore() {
  if (!globalForLedger.__vyomaFinancialLedgerCache) {
    globalForLedger.__vyomaFinancialLedgerCache = new Map();
  }
  return globalForLedger.__vyomaFinancialLedgerCache;
}

function getLedgerInFlightStore() {
  if (!globalForLedger.__vyomaFinancialLedgerInFlight) {
    globalForLedger.__vyomaFinancialLedgerInFlight = new Map();
  }
  return globalForLedger.__vyomaFinancialLedgerInFlight;
}

export function registerFinancialLedgerInvalidationListener(listener: () => void) {
  if (!globalForLedger.__vyomaFinancialLedgerInvalidationListeners) {
    globalForLedger.__vyomaFinancialLedgerInvalidationListeners = new Set();
  }
  globalForLedger.__vyomaFinancialLedgerInvalidationListeners.add(listener);
}

export function invalidateFinancialLedgerCache() {
  globalForLedger.__vyomaFinancialLedgerCache?.clear();
  globalForLedger.__vyomaFinancialLedgerInFlight?.clear();
  globalForLedger.__vyomaFinancialLedgerInvalidationListeners?.forEach((fn) => {
    try {
      fn();
    } catch {}
  });
}

export async function applyFxRateModeToOrders(
  orders: UnifiedOrderRow[],
  fxMode: FxRateMode = 'auto'
): Promise<UnifiedOrderRow[]> {
  const rateMap = await resolveBatchFxRatesForOrders(orders, fxMode);
  if (rateMap.size === 0) return orders;

  const lookupMode: 'daily' | 'monthly' = fxMode === 'monthly' ? 'monthly' : 'daily';
  return orders.map((row) => {
    if (row.currency === 'INR') return row;
    if (
      fxMode === 'auto' &&
      row.fxSource !== 'FALLBACK_RATE' &&
      row.fxSource !== 'RECORDED_FX' &&
      row.exchangeRateApplied > 0
    ) {
      return row;
    }
    if (fxMode === 'daily' && row.fxSource === 'RAZORPAY_BASE_AMOUNT') {
      return row;
    }

    const key = buildFxLookupKey(row.currency, row.createdAt, lookupMode);
    const resolved = rateMap.get(key);
    if (!resolved || resolved.rate <= 0) return row;

    const foreignAmount = row.amountBilledForeign > 0 ? row.amountBilledForeign : row.amount;
    const inrEquivalentAmount = roundInr2(foreignAmount * resolved.rate);
    const taxableValueInr = row.isOverseas ? inrEquivalentAmount : roundInr2(inrEquivalentAmount / 1.18);
    const totalTaxInr = row.isOverseas ? 0 : roundInr2(inrEquivalentAmount - taxableValueInr);
    const cgstAmountInr = row.isOverseas
      ? 0
      : row.isIntraState
        ? roundInr2(totalTaxInr / 2)
        : 0;
    const sgstAmountInr = row.isOverseas
      ? 0
      : row.isIntraState
        ? roundInr2(totalTaxInr - cgstAmountInr)
        : 0;
    const igstAmountInr = row.isOverseas || row.isIntraState ? 0 : totalTaxInr;

    return {
      ...row,
      exchangeRateApplied: resolved.rate,
      inrEquivalentAmount,
      taxableValueInr,
      cgstAmountInr,
      sgstAmountInr,
      igstAmountInr,
      fxSource: resolved.source,
    };
  });
}

/**
 * Loads, deduplicates, and audits all Course, Bundle, Subscription, and Gift orders
 * sorted newest-first along with integrity check metrics. Uses a 60s server TTL cache
 * (invalidated on mutations) for snappy pagination and filtering.
 *
 * @param options.since  Optional: only orders created on/after this date. Leave it out (as every
 *                       existing caller does) to load the full ledger.
 * @param options.fxMode Optional: `'auto'` (default), `'daily'`, or `'monthly'` FX lookup mode.
 * @param options.scope  Optional: `'LIVE'` (default: active platform orders/payments only),
 *                       `'LEGACY_WP'` (closed old WordPress archive), or `'ALL'`.
 */
export async function getMasterSalesAuditReport(
  options: {
    since?: Date | null;
    fxMode?: FxRateMode;
    bypassCache?: boolean;
    scope?: FinancialLedgerScope;
  } = {}
): Promise<MasterLedgerResult> {
  const scope: FinancialLedgerScope = options.scope || 'LIVE';
  const cacheKey = `${scope}::${options.since ? options.since.toISOString() : 'ALL'}`;
  const cacheStore = getLedgerCacheStore();
  const inFlightStore = getLedgerInFlightStore();
  let baseReport: MasterLedgerResult | null = null;

  if (!options.bypassCache) {
    const cached = cacheStore.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      baseReport = cached.value;
    }
  }

  if (!baseReport) {
    const buildReport = async (): Promise<MasterLedgerResult> => {
      const purchaseScopeWhere =
        scope === 'LIVE'
          ? { OR: [{ razorpayPaymentId: null }, { NOT: { razorpayPaymentId: { startsWith: 'WP-' } } }] }
          : scope === 'LEGACY_WP'
            ? { razorpayPaymentId: { startsWith: 'WP-' } }
            : {};

      const telemetryScopeWhere =
        scope === 'LIVE'
          ? { NOT: { id: { startsWith: 'wp-ord-' } } }
          : scope === 'LEGACY_WP'
            ? { id: { startsWith: 'wp-ord-' } }
            : {};

      const [standardPurchases, bundlePurchases, telemetryOrders, settlementItems, creditNotes] =
        await Promise.all([
          prisma.purchase.findMany({
            where: {
              ...purchaseScopeWhere,
              ...(options.since && { createdAt: { gte: options.since } }),
            },
            orderBy: { createdAt: 'desc' },
            include: {
              user: {
                select: {
                  id: true,
                  name: true,
                  email: true,
                  state: true,
                  stateCode: true,
                  city: true,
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
            where: {
              ...purchaseScopeWhere,
              ...(options.since && { createdAt: { gte: options.since } }),
            },
            orderBy: { createdAt: 'desc' },
            include: {
              user: {
                select: {
                  id: true,
                  name: true,
                  email: true,
                  state: true,
                  stateCode: true,
                  city: true,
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
              ...telemetryScopeWhere,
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
            city: true,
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

        const rawMetaAmount =
          meta.amount !== undefined && meta.amount !== null && meta.amount !== ''
            ? Number(meta.amount)
            : NaN;
        const fallbackSubAmount = isCancelled
          ? 0
          : Number.isFinite(rawMetaAmount)
            ? rawMetaAmount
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
            city: typeof meta.city === 'string' ? meta.city : null,
            address: meta.billingAddress || null,
            country,
          },
          hsnCode: meta.sacCode || meta.hsnCode || '998439',
          placeOfSupply: meta.placeOfSupply,
          stateCode: meta.stateCode,
          posManuallyUpdated: Boolean(meta.posManuallyUpdated),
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
    const enrichedAuto = await applyFxRateModeToOrders(audited.rows, 'auto');

    const builtReport: MasterLedgerResult = {
      orders: enrichedAuto,
      duplicateOrderIdsRemoved: audited.duplicateOrderIdsRemoved,
      duplicateGatewayPaymentIds: audited.duplicateGatewayPaymentIds,
      unbalancedOrderIds: audited.unbalancedOrderIds,
      allTaxEquationsBalanced: audited.allTaxEquationsBalanced,
    };

    const ttlMs = scope === 'LEGACY_WP' ? LEGACY_LEDGER_CACHE_TTL_MS : LEDGER_CACHE_TTL_MS;
    cacheStore.set(cacheKey, {
      value: builtReport,
      expiresAt: Date.now() + ttlMs,
    });
    return builtReport;
    };

    if (options.bypassCache) {
      baseReport = await buildReport();
    } else {
      let pending = inFlightStore.get(cacheKey);
      if (!pending) {
        pending = buildReport().finally(() => {
          inFlightStore.delete(cacheKey);
        });
        inFlightStore.set(cacheKey, pending);
      }
      baseReport = await pending;
    }
  }

  const scopedOrders =
    scope === 'ALL'
      ? baseReport.orders
      : baseReport.orders.filter((row) =>
          scope === 'LEGACY_WP' ? isLegacyWpOrderRow(row) : !isLegacyWpOrderRow(row)
        );

  const finalOrders =
    options.fxMode && options.fxMode !== 'auto'
      ? await applyFxRateModeToOrders(scopedOrders, options.fxMode)
      : scopedOrders;

  const scopedSet = new Set(finalOrders.map((o) => o.id));
  const unbalancedOrderIds = baseReport.unbalancedOrderIds.filter((id) => scopedSet.has(id));

  return {
    orders: finalOrders,
    duplicateOrderIdsRemoved:
      scope === 'ALL' ? baseReport.duplicateOrderIdsRemoved : 0,
    duplicateGatewayPaymentIds:
      scope === 'ALL' ? baseReport.duplicateGatewayPaymentIds : [],
    unbalancedOrderIds,
    allTaxEquationsBalanced: unbalancedOrderIds.length === 0,
  };
}

export async function getUnifiedFinancialOrders(
  options: { since?: Date | null; fxMode?: FxRateMode; scope?: FinancialLedgerScope } = {}
): Promise<UnifiedOrderRow[]> {
  const { orders } = await getMasterSalesAuditReport(options);
  return orders;
}
