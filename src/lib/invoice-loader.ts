import prisma from '@/lib/prisma';
import type { TaxInvoiceRecord } from '@/components/TaxInvoiceDocument';
import { normalizeCountryCode } from '@/lib/forex';
import { resolveInvoiceCurrency } from '@/lib/invoice';

function resolveEffectiveCountry(
  metaCountry: string | null | undefined,
  userCountry: string | null | undefined
): string {
  const normalizedUser = normalizeCountryCode(userCountry);
  if (normalizedUser !== 'IN') return normalizedUser;
  if (metaCountry && metaCountry.trim()) return normalizeCountryCode(metaCountry);
  return normalizedUser;
}

const USER_INVOICE_SELECT = {
  id: true,
  name: true,
  email: true,
  address: true,
  city: true,
  state: true,
  stateCode: true,
  gstin: true,
  zipCode: true,
  country: true,
  plan: true,
  planInterval: true,
  planStartedAt: true,
  createdAt: true,
  razorpaySubscriptionId: true,
} as const;

type InvoiceMeta = Record<string, unknown>;

function safeParseMeta(raw: string | null | undefined): InvoiceMeta {
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as InvoiceMeta) : {};
  } catch {
    return {};
  }
}

function asString(val: unknown): string | null {
  return typeof val === 'string' && val.trim().length > 0 ? val.trim() : null;
}

function asNumber(val: unknown): number | null {
  return typeof val === 'number' && Number.isFinite(val) ? val : null;
}

export async function resolvePlanPrice(
  planName: string,
  planInterval: string,
  isIndia: boolean
): Promise<number> {
  const upperPlan = planName.toUpperCase();
  const normalizedInterval = planInterval.toUpperCase().includes('YEAR') ? 'YEARLY' : 'MONTHLY';

  const planRecord = await prisma.plan
    .findFirst({ where: { name: upperPlan, interval: normalizedInterval } })
    .catch(() => null);

  if (planRecord) {
    return isIndia ? planRecord.priceINR : planRecord.priceUSD;
  }

  if (!isIndia) {
    return upperPlan === 'PLATINUM'
      ? normalizedInterval === 'YEARLY' ? 50 : 9
      : normalizedInterval === 'YEARLY' ? 39 : 5;
  }

  return upperPlan === 'PLATINUM'
    ? normalizedInterval === 'YEARLY' ? 490 : 49
    : normalizedInterval === 'YEARLY' ? 390 : 39;
}

/**
 * Loads any paid purchase, bundle purchase, subscription event (`sub-*` or telemetry/user fallback),
 * or gift voucher event (`gift-*`) into a unified `TaxInvoiceRecord` ready for GST Tax Invoice rendering.
 */
export async function loadInvoiceData(id: string): Promise<TaxInvoiceRecord | null> {
  if (!id) return null;

  // 1. Course Purchase
  const purchase = await prisma.purchase.findUnique({
    where: { id },
    include: {
      course: true,
      user: { select: USER_INVOICE_SELECT },
    },
  });

  if (purchase) {
    const countryCode = normalizeCountryCode(purchase.user.country);
    const currency = resolveInvoiceCurrency({
      currency: purchase.currency,
      country: countryCode,
      stateCode: purchase.stateCode ?? purchase.user.stateCode,
      placeOfSupply: purchase.placeOfSupply ?? purchase.user.state,
    });
    const amount = purchase.amount ?? (currency === 'USD' ? purchase.course?.priceUSD : purchase.course?.price) ?? 0;
    const catalogPrice = currency === 'USD'
      ? (purchase.course?.priceUSD ?? amount)
      : (purchase.course?.price ?? amount);
    const basePriceGross = purchase.basePrice ?? catalogPrice;
    const discountGross = purchase.discountAmount ?? Math.max(0, basePriceGross - amount);

    return {
      id: purchase.id,
      invoiceNumber: purchase.invoiceNumber ?? null,
      productType: 'COURSE',
      productName: purchase.course?.title || 'Premium Course',
      category: purchase.course?.category || 'Sanskrit OTT Course',
      durationText: '1 Year Access',
      sacCode: purchase.hsnCode || '998439',
      amount,
      basePriceGross,
      discountGross,
      currency,
      createdAt: purchase.createdAt,
      placeOfSupply: purchase.placeOfSupply ?? purchase.user.state,
      stateCode: purchase.stateCode ?? purchase.user.stateCode,
      customerGstin: purchase.customerGstin ?? purchase.user.gstin,
      billingAddress: purchase.billingAddress ?? purchase.user.address,
      razorpayPaymentId: purchase.razorpayPaymentId,
      razorpayOrderId: purchase.razorpayOrderId,
      user: { ...purchase.user, country: countryCode },
    };
  }

  // 2. Bundle Purchase
  const bundlePurchase = await prisma.bundlePurchase.findUnique({
    where: { id },
    include: {
      bundle: true,
      user: { select: USER_INVOICE_SELECT },
    },
  });

  if (bundlePurchase) {
    const countryCode = normalizeCountryCode(bundlePurchase.user.country);
    const currency = resolveInvoiceCurrency({
      currency: bundlePurchase.currency,
      country: countryCode,
      stateCode: bundlePurchase.stateCode ?? bundlePurchase.user.stateCode,
      placeOfSupply: bundlePurchase.placeOfSupply ?? bundlePurchase.user.state,
    });
    const amount = bundlePurchase.amount ?? bundlePurchase.bundle?.price ?? 0;
    const basePriceGross = bundlePurchase.basePrice ?? bundlePurchase.bundle?.price ?? amount;
    const discountGross = bundlePurchase.discountAmount ?? Math.max(0, basePriceGross - amount);

    return {
      id: bundlePurchase.id,
      invoiceNumber: bundlePurchase.invoiceNumber ?? null,
      productType: 'BUNDLE',
      productName: bundlePurchase.bundle?.title || 'Premium Bundle',
      category: 'Curricular Bundle',
      durationText: bundlePurchase.bundle?.validityDays
        ? `${bundlePurchase.bundle.validityDays} Days Access`
        : 'Lifetime Access',
      sacCode: bundlePurchase.hsnCode || '998439',
      amount,
      basePriceGross,
      discountGross,
      currency,
      createdAt: bundlePurchase.createdAt,
      placeOfSupply: bundlePurchase.placeOfSupply ?? bundlePurchase.user.state,
      stateCode: bundlePurchase.stateCode ?? bundlePurchase.user.stateCode,
      customerGstin: bundlePurchase.customerGstin ?? bundlePurchase.user.gstin,
      billingAddress: bundlePurchase.billingAddress ?? bundlePurchase.user.address,
      razorpayPaymentId: bundlePurchase.razorpayPaymentId,
      razorpayOrderId: bundlePurchase.razorpayOrderId,
      user: { ...bundlePurchase.user, country: countryCode },
    };
  }

  // 3. Subscription Membership (`sub-<eventId>`, raw telemetry ID, or legacy `userId` fallback)
  let targetUserId: string | null = id;
  let specificEvent = null as Awaited<ReturnType<typeof prisma.telemetryEvent.findUnique>>;

  if (id.startsWith('sub-')) {
    const cleanSubId = id.slice(4);
    specificEvent = await prisma.telemetryEvent.findUnique({ where: { id: cleanSubId } }).catch(() => null);
    targetUserId = specificEvent ? specificEvent.userId : cleanSubId;
  } else if (!id.startsWith('gift-')) {
    specificEvent = await prisma.telemetryEvent.findUnique({ where: { id } }).catch(() => null);
    if (specificEvent) {
      targetUserId = specificEvent.userId;
    }
  }

  if (
    !id.startsWith('gift-') &&
    (targetUserId || specificEvent) &&
    (!specificEvent || specificEvent.eventType === 'PLAN_UPGRADE' || specificEvent.eventType === 'AUTO_RENEWAL')
  ) {
    const userRecord = targetUserId
      ? await prisma.user.findUnique({
          where: { id: targetUserId },
          select: USER_INVOICE_SELECT,
        })
      : null;

    if ((userRecord && userRecord.plan !== 'FREE') || specificEvent) {
      const meta = safeParseMeta(specificEvent?.metadata);
      const countryCode = resolveEffectiveCountry(asString(meta.country), userRecord?.country);
      const user = userRecord
        ? { ...userRecord, country: countryCode }
        : {
            id: 'GUEST',
            name: asString(meta.customerName) || (asString(meta.email) ? asString(meta.email)!.split('@')[0] : 'WordPress Subscriber'),
            email: asString(meta.email) || 'N/A',
            address: asString(meta.billingAddress),
            city: asString(meta.city),
            state: asString(meta.placeOfSupply),
            stateCode: asString(meta.stateCode),
            gstin: asString(meta.customerGstin),
            zipCode: null,
            country: countryCode,
            plan: asString(meta.plan) || 'PLATINUM',
            planInterval: asString(meta.interval) || 'YEARLY',
            planStartedAt: specificEvent?.createdAt || null,
            createdAt: specificEvent?.createdAt || new Date(),
            razorpaySubscriptionId: null,
          };
      const planName = asString(meta.to) || asString(meta.plan) || user.plan || 'PLATINUM';
      const planInterval = (asString(meta.interval) || user.planInterval || 'YEARLY').toUpperCase();
      const currency = resolveInvoiceCurrency({
        currency: asString(meta.currency),
        country: countryCode,
        stateCode: asString(meta.stateCode) || user.stateCode,
        placeOfSupply: asString(meta.placeOfSupply) || user.state,
      });

      const catalogPrice = await resolvePlanPrice(planName, planInterval, currency === 'INR');
      const amount = asNumber(meta.amount) ?? catalogPrice;
      const basePriceGross = asNumber(meta.basePriceGross) ?? (amount > 0 ? Math.max(amount, catalogPrice) : catalogPrice);
      const discountGross = asNumber(meta.discountGross) ?? Math.max(0, basePriceGross - amount);

      return {
        id,
        invoiceNumber: asString(meta.invoiceNumber),
        productType: 'MEMBERSHIP',
        productName:
          asString(meta.productName) ||
          `Vyoma ${planName} Membership (${planInterval.includes('YEAR') ? 'Annual Plan' : 'Monthly Access'})`,
        category:
          specificEvent?.eventType === 'AUTO_RENEWAL'
            ? 'Sanskrit OTT Membership Auto-Renewal'
            : 'Sanskrit OTT Streaming Membership',
        durationText: planInterval.includes('YEAR') ? '1 Year Access' : '1 Month Access',
        sacCode: asString(meta.sacCode) || asString(meta.hsnCode) || '998439',
        amount,
        basePriceGross,
        discountGross,
        currency,
        createdAt: specificEvent?.createdAt || user.planStartedAt || user.createdAt,
        placeOfSupply: asString(meta.placeOfSupply) || user.state,
        stateCode: asString(meta.stateCode) || user.stateCode,
        customerGstin: asString(meta.customerGstin) || user.gstin,
        billingAddress: asString(meta.billingAddress) || user.address,
        razorpayPaymentId:
          asString(meta.paymentId) ||
          asString(meta.razorpayPaymentId) ||
          asString(meta.subscriptionId) ||
          asString(meta.orderId) ||
          user.razorpaySubscriptionId ||
          'pay_MANDATE_ACTIVE',
        razorpayOrderId:
          asString(meta.subscriptionId) ||
          asString(meta.razorpayOrderId) ||
          asString(meta.orderId) ||
          user.razorpaySubscriptionId ||
          `sub_${user.id.slice(0, 8)}`,
        user,
      };
    }
  }

  // 4. Gift Voucher (`gift-<eventId>` or code/id search)
  const cleanGiftId = id.startsWith('gift-') ? id.slice(5) : id;
  const giftEvent = await prisma.telemetryEvent
    .findFirst({
      where: {
        eventType: 'GIFT_PURCHASED',
        OR: [{ id: cleanGiftId }, { metadata: { contains: cleanGiftId } }],
      },
    })
    .catch(() => null);

  if (giftEvent && giftEvent.userId) {
    const user = await prisma.user.findUnique({
      where: { id: giftEvent.userId },
      select: USER_INVOICE_SELECT,
    });

    if (user) {
      const meta = safeParseMeta(giftEvent.metadata);
      const planName = asString(meta.planName) || 'PLATINUM';
      const months = asNumber(meta.months) ?? 12;
      const qty = asNumber(meta.quantity) ?? 1;
      const countryCode = resolveEffectiveCountry(asString(meta.country), user.country);
      const currency = resolveInvoiceCurrency({
        currency: asString(meta.currency),
        country: countryCode,
        stateCode: asString(meta.stateCode) || user.stateCode,
        placeOfSupply: asString(meta.placeOfSupply) || user.state,
      });
      const amount = asNumber(meta.amount) ?? (currency === 'USD' ? 50 : 390);
      const basePriceGross = asNumber(meta.basePriceGross) ?? amount;
      const discountGross = asNumber(meta.discountGross) ?? Math.max(0, basePriceGross - amount);
      const codes = Array.isArray(meta.codes) ? meta.codes : [];
      const firstCode = typeof codes[0] === 'string' ? codes[0] : null;

      return {
        id,
        invoiceNumber: asString(meta.invoiceNumber),
        productType: 'GIFT VOUCHER',
        productName: `Gift of Sacred Wisdom (${planName} Plan • ${qty} Recipient${qty > 1 ? 's' : ''})`,
        category: `Spiritual Gift Voucher (${asString(meta.occasion) || 'Sacred Occasion'})`,
        durationText: `${months} Month${months > 1 ? 's' : ''} Membership Access`,
        sacCode: asString(meta.sacCode) || asString(meta.hsnCode) || '998439',
        amount,
        basePriceGross,
        discountGross,
        currency,
        createdAt: giftEvent.createdAt,
        placeOfSupply: asString(meta.placeOfSupply) || user.state,
        stateCode: asString(meta.stateCode) || user.stateCode,
        customerGstin: asString(meta.customerGstin) || user.gstin,
        billingAddress: asString(meta.billingAddress) || user.address,
        razorpayPaymentId: asString(meta.razorpayPaymentId) || asString(meta.paymentId) || 'pay_GIFT_PROCESSED',
        razorpayOrderId: asString(meta.razorpayOrderId) || firstCode || 'ord_GIFT_MINTED',
        user: { ...user, country: countryCode },
      };
    }
  }

  return null;
}

/**
 * Builds an unnumbered Virtual Tax Invoice preview record from an active subscribed User row
 * when no discrete order/telemetry event is linked.
 */
export async function loadVirtualUserInvoice(userId: string): Promise<TaxInvoiceRecord | null> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: USER_INVOICE_SELECT,
  });

  if (!user || user.plan === 'FREE') return null;

  const interval = (user.planInterval || 'YEARLY').toUpperCase();
  const countryCode = normalizeCountryCode(user.country);
  const currency = resolveInvoiceCurrency({
    country: countryCode,
    stateCode: user.stateCode,
    placeOfSupply: user.state,
  });
  const isIndia = currency === 'INR';
  const amount = await resolvePlanPrice(user.plan, interval, isIndia);

  return {
    id: `VIRTUAL-${user.id}`,
    invoiceNumber: null,
    productType: 'MEMBERSHIP',
    productName: `Vyoma ${user.plan} Membership (${interval.includes('YEAR') ? 'Annual Plan' : 'Monthly Access'})`,
    category: 'Sanskrit OTT Streaming Membership',
    durationText: interval.includes('YEAR') ? '1 Year Access' : '1 Month Access',
    sacCode: '998439',
    amount,
    basePriceGross: amount,
    discountGross: 0,
    currency,
    createdAt: user.planStartedAt || user.createdAt,
    placeOfSupply: user.state,
    stateCode: user.stateCode,
    customerGstin: user.gstin,
    billingAddress: user.address,
    razorpayPaymentId: null,
    razorpayOrderId: user.razorpaySubscriptionId || `sub_${user.id.slice(0, 8)}`,
    user: {
      ...user,
      country: isIndia ? 'IN' : countryCode === 'IN' ? 'INTL' : countryCode,
    },
  };
}
