import prisma from '@/lib/prisma';
import { getRazorpayClient } from '@/lib/razorpay';
import {
  buildPreFixSettlementRepair,
  computeReconItemAmounts,
  evaluateSettlementReconciliation,
  matchSettlementToBankRows,
  normalizeRazorpayFeeAndTax,
  normalizeUtr,
  parseBankStatementCsv,
  roundCurrency2,
} from '@/lib/reconciliation';

interface PlatformOrderMatch {
  platformOrderId: string;
  invoiceNumber: string | null;
  type: 'COURSE' | 'BUNDLE' | 'SUBSCRIPTION' | 'GIFT';
}

interface LegacyGiftCandidate {
  platformOrderId: string;
  invoiceNumber: string | null;
  email: string;
  amount: number;
  createdAtMs: number;
}

/**
 * Matches Razorpay payment IDs (`pay_...`), order IDs (`order_...`), subscription IDs (`sub_...`),
 * and legacy unlinked gifts against internal platform orders and GST invoice numbers (`OTT/...`).
 */
export async function mapRazorpayToPlatformOrders(
  paymentIds: string[],
  razorpayOrderIds: string[],
  subscriptionIds: string[] = []
): Promise<{
  byPaymentId: Map<string, PlatformOrderMatch>;
  byOrderId: Map<string, PlatformOrderMatch>;
  bySubscriptionId: Map<string, PlatformOrderMatch>;
  legacyGifts: LegacyGiftCandidate[];
}> {
  const byPaymentId = new Map<string, PlatformOrderMatch>();
  const byOrderId = new Map<string, PlatformOrderMatch>();
  const bySubscriptionId = new Map<string, PlatformOrderMatch>();
  const legacyGifts: LegacyGiftCandidate[] = [];

  const cleanPayIds = [...new Set(paymentIds.filter(Boolean))];
  const cleanOrdIds = [...new Set(razorpayOrderIds.filter(Boolean))];
  const cleanSubIds = [...new Set(subscriptionIds.filter(Boolean))];
  if (cleanPayIds.length === 0 && cleanOrdIds.length === 0 && cleanSubIds.length === 0) {
    return { byPaymentId, byOrderId, bySubscriptionId, legacyGifts };
  }

  const [purchases, bundlePurchases, telemetryEvents] = await Promise.all([
    prisma.purchase.findMany({
      where: {
        OR: [
          ...(cleanPayIds.length ? [{ razorpayPaymentId: { in: cleanPayIds } }] : []),
          ...(cleanOrdIds.length ? [{ razorpayOrderId: { in: cleanOrdIds } }] : []),
        ],
      },
      select: { id: true, invoiceNumber: true, razorpayPaymentId: true, razorpayOrderId: true },
    }),
    prisma.bundlePurchase.findMany({
      where: {
        OR: [
          ...(cleanPayIds.length ? [{ razorpayPaymentId: { in: cleanPayIds } }] : []),
          ...(cleanOrdIds.length ? [{ razorpayOrderId: { in: cleanOrdIds } }] : []),
        ],
      },
      select: { id: true, invoiceNumber: true, razorpayPaymentId: true, razorpayOrderId: true },
    }),
    prisma.telemetryEvent.findMany({
      where: {
        eventType: { in: ['PLAN_UPGRADE', 'AUTO_RENEWAL', 'GIFT_PURCHASED'] },
        NOT: { id: { startsWith: 'wp-ord-' } },
      },
      select: { id: true, eventType: true, metadata: true, createdAt: true },
      orderBy: { createdAt: 'asc' },
    }),
  ]);

  for (const p of purchases) {
    const match: PlatformOrderMatch = {
      platformOrderId: p.id,
      invoiceNumber: p.invoiceNumber ?? null,
      type: 'COURSE',
    };
    if (p.razorpayPaymentId) byPaymentId.set(p.razorpayPaymentId, match);
    if (p.razorpayOrderId) byOrderId.set(p.razorpayOrderId, match);
  }

  for (const b of bundlePurchases) {
    const match: PlatformOrderMatch = {
      platformOrderId: b.id,
      invoiceNumber: b.invoiceNumber ?? null,
      type: 'BUNDLE',
    };
    if (b.razorpayPaymentId) byPaymentId.set(b.razorpayPaymentId, match);
    if (b.razorpayOrderId) byOrderId.set(b.razorpayOrderId, match);
  }

  for (const ev of telemetryEvents) {
    let meta: Record<string, unknown> = {};
    try {
      meta = ev.metadata ? JSON.parse(ev.metadata) : {};
    } catch {
      continue;
    }

    const isGift = ev.eventType === 'GIFT_PURCHASED';
    const platformOrderId = isGift ? `gift-${ev.id}` : `sub-${ev.id}`;
    const invoiceNumber = typeof meta.invoiceNumber === 'string' ? meta.invoiceNumber : null;
    const match: PlatformOrderMatch = {
      platformOrderId,
      invoiceNumber,
      type: isGift ? 'GIFT' : 'SUBSCRIPTION',
    };

    const payId =
      typeof meta.paymentId === 'string'
        ? meta.paymentId
        : typeof meta.razorpayPaymentId === 'string'
          ? meta.razorpayPaymentId
          : null;
    const ordId =
      typeof meta.razorpayOrderId === 'string'
        ? meta.razorpayOrderId
        : typeof meta.orderId === 'string'
          ? meta.orderId
          : null;
    const subId = typeof meta.subscriptionId === 'string' ? meta.subscriptionId : null;

    if (payId) byPaymentId.set(payId, match);
    if (ordId) byOrderId.set(ordId, match);
    if (subId && subId.startsWith('sub_')) {
      // Initial PLAN_UPGRADE takes priority for first subscription charge if AUTO_RENEWAL isn't linked by payId
      if (ev.eventType === 'PLAN_UPGRADE' || !bySubscriptionId.has(subId)) {
        bySubscriptionId.set(subId, match);
      }
    }

    if (isGift && !payId && !ordId) {
      const email =
        typeof meta.senderEmail === 'string' ? meta.senderEmail.trim().toLowerCase() : '';
      const amount = Number(meta.inrAmount ?? meta.amount ?? 0);
      if (email && amount > 0) {
        legacyGifts.push({
          platformOrderId,
          invoiceNumber,
          email,
          amount,
          createdAtMs: ev.createdAt.getTime(),
        });
      }
    }
  }

  return { byPaymentId, byOrderId, bySubscriptionId, legacyGifts };
}

export interface RazorpaySettlementLike {
  id: string;
  amount?: number | null; // Net bank deposit in paise
  fees?: number | null; // Total commission + tax in paise
  tax?: number | null; // GST on commission in paise
  utr?: string | null;
  status?: string | null;
  currency?: string | null;
  created_at?: number | null;
  processed_at?: number | null;
}

export interface RazorpayReconItemLike {
  entity_id: string;
  type?: string | null;
  credit?: number | null;
  debit?: number | null;
  amount?: number | string | null;
  fee?: number | null;
  tax?: number | null;
  created_at?: number | null;
  settled_at?: number | null;
  settlement_id: string;
  settlement_utr?: string | null;
  payment_id?: string | null;
  order_id?: string | null;
  order_receipt?: string | null;
  subscription_id?: string | null;
  email?: string | null;
  description?: string | null;
  method?: string | null;
}

/**
 * Shared idempotent writer for both `settlement.processed` webhooks and manual Razorpay API syncs.
 */
export async function upsertSettlementRecord(
  settlementEntity: RazorpaySettlementLike,
  reconItems: RazorpayReconItemLike[] = []
) {
  (globalThis as typeof globalThis & { __vyomaSettlementRepairClean?: boolean }).__vyomaSettlementRepairClean = false;
  const settlementId = settlementEntity.id;
  if (!settlementId) throw new Error('Settlement entity missing id');

  const paymentIds = reconItems
    .map((r) => r.payment_id || (r.entity_id?.startsWith('pay_') ? r.entity_id : ''))
    .filter(Boolean);
  const orderIds = reconItems.map((r) => r.order_id || '').filter(Boolean);
  const subscriptionIds = reconItems.map((r) => r.subscription_id || '').filter(Boolean);

  const { byPaymentId, byOrderId, bySubscriptionId, legacyGifts } = await mapRazorpayToPlatformOrders(
    paymentIds,
    orderIds,
    subscriptionIds
  );

  const usedGiftIds = new Set<string>();
  const normalizedItems = reconItems.map((item) => {
    const amounts = computeReconItemAmounts(item);

    const payKey = item.payment_id || item.entity_id;
    let matched =
      byPaymentId.get(payKey) ||
      (item.order_id ? byOrderId.get(item.order_id) : undefined) ||
      (item.subscription_id ? bySubscriptionId.get(item.subscription_id) : undefined);

    if (
      !matched &&
      legacyGifts.length > 0 &&
      (item.order_receipt?.startsWith('gift_') || item.description?.toLowerCase().includes('gift'))
    ) {
      const itemEmail = (item.email || '').trim().toLowerCase();
      const itemCreatedMs = item.created_at ? item.created_at * 1000 : null;
      const giftCandidate = legacyGifts.find((g) => {
        if (usedGiftIds.has(g.platformOrderId)) return false;
        if (Math.abs(g.amount - amounts.grossAmount) > 0.5) return false;
        if (itemEmail && g.email !== itemEmail) return false;
        if (itemCreatedMs && Math.abs(g.createdAtMs - itemCreatedMs) > 15 * 60 * 1000) return false;
        return true;
      });
      if (giftCandidate) {
        usedGiftIds.add(giftCandidate.platformOrderId);
        matched = {
          platformOrderId: giftCandidate.platformOrderId,
          invoiceNumber: giftCandidate.invoiceNumber,
          type: 'GIFT',
        };
      }
    }

    return {
      settlementId,
      razorpayEntityId: item.entity_id,
      entityType: item.type || 'payment',
      razorpayOrderId: item.order_id || null,
      platformOrderId: matched?.platformOrderId || null,
      invoiceNumber: matched?.invoiceNumber || null,
      grossAmount: amounts.grossAmount,
      gatewayFee: amounts.commissionFee,
      gstOnFee: amounts.gstOnCommission,
      netAmount: amounts.netAmount,
      settledAt: item.settled_at ? new Date(item.settled_at * 1000) : null,
      method: item.method || null,
    };
  });

  const existing = await prisma.gatewaySettlement.findUnique({
    where: { settlementId },
    include: { _count: { select: { items: true } } },
  });

  const netDeposit = roundCurrency2(Number(settlementEntity.amount || 0) / 100);
  const summaryFees = normalizeRazorpayFeeAndTax(settlementEntity.fees, settlementEntity.tax);

  let grossAmount: number;
  let gatewayFee: number;
  let gstOnFee: number;

  if (normalizedItems.length > 0) {
    grossAmount = roundCurrency2(normalizedItems.reduce((sum, i) => sum + i.grossAmount, 0));
    gatewayFee = roundCurrency2(normalizedItems.reduce((sum, i) => sum + i.gatewayFee, 0));
    gstOnFee = roundCurrency2(normalizedItems.reduce((sum, i) => sum + i.gstOnFee, 0));

    // On-demand / instant settlements can also carry a settlement-level fee on top of item fees.
    const itemsNetSum = roundCurrency2(normalizedItems.reduce((sum, i) => sum + i.netAmount, 0));
    if (
      summaryFees.totalFeeAndTax > 0 &&
      Math.abs(itemsNetSum - netDeposit - summaryFees.totalFeeAndTax) <= 0.02
    ) {
      gatewayFee = roundCurrency2(gatewayFee + summaryFees.commissionFee);
      gstOnFee = roundCurrency2(gstOnFee + summaryFees.gstOnCommission);
    }
  } else if (existing && existing._count.items > 0) {
    // Do not wipe item-backed totals if a retry webhook / transient recon fetch returned 0 items.
    grossAmount = existing.grossAmount;
    gatewayFee = existing.gatewayFee;
    gstOnFee = existing.gstOnFee;
  } else {
    grossAmount = roundCurrency2(netDeposit + summaryFees.totalFeeAndTax);
    gatewayFee = summaryFees.commissionFee;
    gstOnFee = summaryFees.gstOnCommission;
  }

  const utr =
    settlementEntity.utr ||
    reconItems.find((r) => Boolean(r.settlement_utr))?.settlement_utr ||
    existing?.utr ||
    null;

  const tsSeconds = settlementEntity.processed_at || settlementEntity.created_at;
  const settlementDate = tsSeconds ? new Date(tsSeconds * 1000) : existing?.settlementDate || new Date();

  const reconEval = evaluateSettlementReconciliation({
    grossAmount,
    gatewayFee,
    gstOnFee,
    netDeposit,
    settlementUtr: utr,
    bankStatementUtr: existing?.bankStatementUtr,
    bankDepositAmount: existing?.bankDepositAmount,
  });

  const saved = await prisma.$transaction(async (tx) => {
    const parent = await tx.gatewaySettlement.upsert({
      where: { settlementId },
      create: {
        settlementId,
        utr,
        settlementDate,
        status: settlementEntity.status || 'processed',
        currency: (settlementEntity.currency || 'INR').toUpperCase(),
        grossAmount,
        gatewayFee,
        gstOnFee,
        netDeposit,
        orderCount: normalizedItems.length,
        reconciliationStatus: reconEval.reconciliationStatus,
        varianceAmount: reconEval.varianceAmount,
        reconciliationNotes: reconEval.reason,
        rawPayload: JSON.stringify(settlementEntity),
      },
      update: {
        utr,
        settlementDate,
        status: settlementEntity.status || existing?.status || 'processed',
        currency: (settlementEntity.currency || 'INR').toUpperCase(),
        grossAmount,
        gatewayFee,
        gstOnFee,
        netDeposit,
        orderCount: normalizedItems.length || existing?.orderCount || 0,
        reconciliationStatus: reconEval.reconciliationStatus,
        varianceAmount: reconEval.varianceAmount,
        reconciliationNotes: reconEval.reason,
        rawPayload: JSON.stringify(settlementEntity),
      },
    });

    for (const item of normalizedItems) {
      await tx.gatewaySettlementItem.upsert({
        where: {
          settlementId_razorpayEntityId: {
            settlementId,
            razorpayEntityId: item.razorpayEntityId,
          },
        },
        create: {
          settlementRecordId: parent.id,
          ...item,
        },
        update: {
          entityType: item.entityType,
          razorpayOrderId: item.razorpayOrderId,
          platformOrderId: item.platformOrderId,
          invoiceNumber: item.invoiceNumber,
          grossAmount: item.grossAmount,
          gatewayFee: item.gatewayFee,
          gstOnFee: item.gstOnFee,
          netAmount: item.netAmount,
          settledAt: item.settledAt,
          method: item.method,
        },
      });

      if (item.platformOrderId && !item.platformOrderId.startsWith('sub-') && !item.platformOrderId.startsWith('gift-')) {
        await tx.purchase
          .updateMany({
            where: { id: item.platformOrderId },
            data: {
              settlementId,
              gatewayFee: item.gatewayFee,
              gatewayTax: item.gstOnFee,
            },
          })
          .catch(() => null);
        await tx.bundlePurchase
          .updateMany({
            where: { id: item.platformOrderId },
            data: {
              settlementId,
              gatewayFee: item.gatewayFee,
              gatewayTax: item.gstOnFee,
            },
          })
          .catch(() => null);
      }
    }

    return parent;
  });

  return saved;
}

/** Collects both UTC and IST (Asia/Kolkata) year-month keys so Razorpay month buckets never miss a boundary. */
function addYearMonthBuckets(ymSet: Set<string>, dateMs: number) {
  const utc = new Date(dateMs);
  ymSet.add(`${utc.getUTCFullYear()}-${utc.getUTCMonth() + 1}`);
  const ist = new Date(dateMs + 330 * 60 * 1000);
  ymSet.add(`${ist.getUTCFullYear()}-${ist.getUTCMonth() + 1}`);
}

/**
 * Repairs any legacy `GatewaySettlement` + `GatewaySettlementItem` rows saved prior to `computeReconItemAmounts`
 * where Razorpay net credit (`netDeposit`) was stored as `grossAmount` (`Gross - Fee - GST !== Net`).
 */
export async function repairPreFixSettlementRows(): Promise<number> {
  const g = globalThis as typeof globalThis & { __vyomaSettlementRepairClean?: boolean };
  if (g.__vyomaSettlementRepairClean) {
    return 0;
  }

  const candidates = await prisma.gatewaySettlement.findMany({
    where: {
      OR: [{ varianceAmount: { not: 0 } }, { reconciliationStatus: 'MISMATCH' }],
    },
    include: {
      items: {
        select: { id: true, grossAmount: true, gatewayFee: true, gstOnFee: true, netAmount: true },
      },
    },
  });

  let repairedCount = 0;
  for (const setl of candidates) {
    const plan = buildPreFixSettlementRepair({
      grossAmount: setl.grossAmount,
      gatewayFee: setl.gatewayFee,
      gstOnFee: setl.gstOnFee,
      netDeposit: setl.netDeposit,
      utr: setl.utr,
      bankStatementUtr: setl.bankStatementUtr,
      bankDepositAmount: setl.bankDepositAmount,
      items: setl.items,
    });
    if (!plan) continue;

    await prisma.$transaction(async (tx) => {
      await tx.gatewaySettlement.update({
        where: { id: setl.id },
        data: {
          grossAmount: plan.grossAmount,
          reconciliationStatus: plan.reconciliationStatus,
          varianceAmount: plan.varianceAmount,
          reconciliationNotes: plan.reconciliationNotes,
        },
      });
      for (const item of plan.items) {
        await tx.gatewaySettlementItem.update({
          where: { id: item.id },
          data: {
            grossAmount: item.grossAmount,
            netAmount: item.netAmount,
          },
        });
      }
    });
    repairedCount++;
  }

  g.__vyomaSettlementRepairClean = true;
  return repairedCount;
}

/** Retries Razorpay SDK requests on HTTP 429 rate-limits with short exponential backoff. */
async function withRazorpayRetry<T>(fn: () => Promise<T>, maxAttempts = 4): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    try {
      return await fn();
    } catch (err: any) {
      lastError = err;
      const status = Number(err?.statusCode || err?.status || 0);
      const isRateLimit = status === 429 || /too many requests/i.test(String(err?.error?.description || err?.message || ''));
      if (!isRateLimit || attempt === maxAttempts - 1) {
        throw err;
      }
      await new Promise((resolve) => setTimeout(resolve, 450 * Math.pow(2, attempt)));
    }
  }
  throw lastError;
}

/** Fetches all Razorpay settlement batches from `fromTs` using pagination (`skip` loop). */
async function fetchAllRazorpaySettlements(
  client: Awaited<ReturnType<typeof getRazorpayClient>>,
  fromTs: number
): Promise<RazorpaySettlementLike[]> {
  const settlements: RazorpaySettlementLike[] = [];
  const pageSize = 100;
  let skip = 0;

  while (skip < 10000) {
    const res: any = await withRazorpayRetry(() =>
      client.settlements.all({
        from: fromTs,
        count: pageSize,
        skip,
      })
    );
    const batch: RazorpaySettlementLike[] = Array.isArray(res?.items) ? res.items : [];
    settlements.push(...batch);
    if (!res?.has_more && batch.length < pageSize) break;
    if (batch.length === 0) break;
    skip += batch.length;
  }

  return settlements;
}

/** Fetches all combined recon items for a given `(year, month)` with pagination (`count: 1000`). */
export async function fetchMonthlyReconItems(
  client: Awaited<ReturnType<typeof getRazorpayClient>>,
  year: number,
  month: number
): Promise<RazorpayReconItemLike[]> {
  const allItems: RazorpayReconItemLike[] = [];
  const pageSize = 1000;
  let skip = 0;

  while (skip < 50000) {
    const res: any = await withRazorpayRetry(() =>
      client.settlements.reports({
        year,
        month,
        count: pageSize,
        skip,
      })
    );
    const batch: RazorpayReconItemLike[] = Array.isArray(res?.items) ? res.items : [];
    allItems.push(...batch);
    if (batch.length < pageSize || batch.length === 0) break;
    skip += batch.length;
  }

  return allItems;
}

/**
 * Enriches recon items that did not match directly by `paymentId`/`orderId` by looking up
 * the payment & Razorpay invoice to recover `subscription_id`, payer `email`, and `order_receipt`.
 */
export async function enrichReconItemsWithRazorpay(
  client: Awaited<ReturnType<typeof getRazorpayClient>>,
  reconItems: RazorpayReconItemLike[]
): Promise<RazorpayReconItemLike[]> {
  if (reconItems.length === 0) return reconItems;

  const paymentIds = reconItems
    .map((r) => r.payment_id || (r.entity_id?.startsWith('pay_') ? r.entity_id : ''))
    .filter(Boolean);
  const orderIds = reconItems.map((r) => r.order_id || '').filter(Boolean);
  const { byPaymentId, byOrderId } = await mapRazorpayToPlatformOrders(paymentIds, orderIds);

  const invoiceSubCache = new Map<string, string | null>();
  const enriched: RazorpayReconItemLike[] = [];

  for (const item of reconItems) {
    const payKey = item.payment_id || (item.entity_id?.startsWith('pay_') ? item.entity_id : '');
    const alreadyMatched =
      (payKey && byPaymentId.has(payKey)) || (item.order_id && byOrderId.has(item.order_id));

    if (alreadyMatched || !payKey || !payKey.startsWith('pay_')) {
      enriched.push(item);
      continue;
    }

    try {
      const payment: any = await withRazorpayRetry(() => client.payments.fetch(payKey));
      let subscriptionId: string | null = payment?.subscription_id || null;
      if (!subscriptionId && payment?.invoice_id) {
        if (invoiceSubCache.has(payment.invoice_id)) {
          subscriptionId = invoiceSubCache.get(payment.invoice_id) ?? null;
        } else {
          try {
            const inv: any = await withRazorpayRetry(() => client.invoices.fetch(payment.invoice_id));
            subscriptionId = inv?.subscription_id || null;
          } catch {
            subscriptionId = null;
          }
          invoiceSubCache.set(payment.invoice_id, subscriptionId);
        }
      }

      enriched.push({
        ...item,
        subscription_id: subscriptionId || item.subscription_id || null,
        email: payment?.email || item.email || null,
        created_at: payment?.created_at || item.created_at || null,
      });
    } catch {
      enriched.push(item);
    }
  }

  return enriched;
}

/** Fetches and enriches all recon items belonging to a single settlement batch (used by webhook `settlement.processed`). */
export async function fetchSettlementReconItems(
  client: Awaited<ReturnType<typeof getRazorpayClient>>,
  settlementEntity: RazorpaySettlementLike
): Promise<RazorpayReconItemLike[]> {
  const tsSec =
    settlementEntity.processed_at || settlementEntity.created_at || Math.floor(Date.now() / 1000);
  const ymSet = new Set<string>();
  addYearMonthBuckets(ymSet, tsSec * 1000);

  const rawItems: RazorpayReconItemLike[] = [];
  for (const ym of ymSet) {
    const [year, month] = ym.split('-').map(Number);
    try {
      const monthItems = await fetchMonthlyReconItems(client, year, month);
      rawItems.push(...monthItems.filter((it) => it.settlement_id === settlementEntity.id));
    } catch (err) {
      console.warn(`[SettlementSync] Webhook recon fetch failed for ${year}-${month}:`, err);
    }
  }

  // Deduplicate if both UTC and IST mapped to the same item
  const deduped = [...new Map(rawItems.map((i) => [i.entity_id, i])).values()];
  return enrichReconItemsWithRazorpay(client, deduped);
}

/**
 * Syncs Razorpay Settlements (`GET /v1/settlements`) and Monthly Combined Recon reports
 * (`GET /v1/settlements/recon/combined`) into `GatewaySettlement` + `GatewaySettlementItem`.
 */
export async function syncRazorpaySettlements(options?: {
  monthsBack?: number;
}): Promise<{
  syncedCount: number;
  reconItemsCount: number;
  matchedOrdersCount: number;
  settlements: RazorpaySettlementLike[];
}> {
  const client = await getRazorpayClient();
  const monthsBack = Math.min(Math.max(options?.monthsBack ?? 2, 1), 36);

  const fromDate = new Date();
  fromDate.setMonth(fromDate.getMonth() - monthsBack);
  const fromTs = Math.floor(fromDate.getTime() / 1000);

  const settlements = await fetchAllRazorpaySettlements(client, fromTs);

  // Determine unique (year, month) buckets where settlements actually occurred (UTC & IST)
  // so Razorpay isn't rate-limited by empty-month recon requests.
  const ymSet = new Set<string>();
  for (const s of settlements) {
    const tsSec = s.processed_at || s.created_at;
    if (tsSec) addYearMonthBuckets(ymSet, tsSec * 1000);
  }
  if (settlements.length > 0 && ymSet.size === 0) {
    addYearMonthBuckets(ymSet, Date.now());
  }

  const allRawReconItems: RazorpayReconItemLike[] = [];
  for (const ym of [...ymSet].sort()) {
    const [year, month] = ym.split('-').map(Number);
    try {
      const items = await fetchMonthlyReconItems(client, year, month);
      allRawReconItems.push(...items);
    } catch (err) {
      console.warn(`[SettlementSync] Recon report skipped for ${year}-${month}:`, err);
    }
  }

  const dedupedRecon = [
    ...new Map(
      allRawReconItems
        .filter((item) => Boolean(item.settlement_id && item.entity_id))
        .map((item) => [`${item.settlement_id}:${item.entity_id}`, item])
    ).values(),
  ];

  const enrichedRecon = await enrichReconItemsWithRazorpay(client, dedupedRecon);

  const reconBySettlement = new Map<string, RazorpayReconItemLike[]>();
  for (const item of enrichedRecon) {
    if (!reconBySettlement.has(item.settlement_id)) {
      reconBySettlement.set(item.settlement_id, []);
    }
    reconBySettlement.get(item.settlement_id)!.push(item);
  }

  let syncedCount = 0;
  for (const settlement of settlements) {
    const items = reconBySettlement.get(settlement.id) || [];
    await upsertSettlementRecord(settlement, items);
    syncedCount++;
  }

  await repairPreFixSettlementRows();

  const settlementIds = settlements.map((s) => s.id);
  const matchedOrdersCount =
    settlementIds.length > 0
      ? await prisma.gatewaySettlementItem.count({
          where: {
            settlementId: { in: settlementIds },
            platformOrderId: { not: null },
          },
        })
      : 0;

  return {
    syncedCount,
    reconItemsCount: enrichedRecon.length,
    matchedOrdersCount,
    settlements,
  };
}

/**
 * Matches uploaded Bank Statement CSV rows against existing `GatewaySettlement` payouts
 * using UTR and exact Net Bank Deposit amount.
 */
export async function reconcileBankStatementCsv(csvText: string): Promise<{
  parsedBankRows: number;
  matchedCount: number;
  mismatchCount: number;
  pendingCount: number;
}> {
  const bankRows = parseBankStatementCsv(csvText);
  if (bankRows.length === 0) {
    throw new Error(
      'No valid credit/deposit rows were detected in the uploaded CSV. Ensure columns include Date, Narration/UTR, and Credit/Deposit Amount.'
    );
  }

  const settlements = await prisma.gatewaySettlement.findMany({
    orderBy: { settlementDate: 'desc' },
  });

  let matchedCount = 0;
  let mismatchCount = 0;
  let pendingCount = 0;

  for (const setl of settlements) {
    const { matchedRow, evaluation } = matchSettlementToBankRows(setl, bankRows);

    if (!matchedRow) {
      if (setl.reconciliationStatus === 'MATCHED') matchedCount++;
      else if (setl.reconciliationStatus === 'MISMATCH') mismatchCount++;
      else pendingCount++;
      continue;
    }

    await prisma.gatewaySettlement.update({
      where: { id: setl.id },
      data: {
        bankStatementUtr: matchedRow.utr || setl.utr || null,
        bankDepositAmount: matchedRow.creditAmount,
        bankCreditDate: matchedRow.creditDate || setl.settlementDate,
        reconciliationStatus: evaluation.reconciliationStatus,
        varianceAmount: evaluation.varianceAmount,
        reconciliationNotes: evaluation.reason,
      },
    });

    if (evaluation.reconciliationStatus === 'MATCHED') matchedCount++;
    else if (evaluation.reconciliationStatus === 'MISMATCH') mismatchCount++;
    else pendingCount++;
  }

  return {
    parsedBankRows: bankRows.length,
    matchedCount,
    mismatchCount,
    pendingCount,
  };
}

/**
 * Manually reconciles a single settlement against a Finance-entered bank statement UTR & credited amount.
 */
export async function reconcileSingleSettlementWithBank(input: {
  settlementId: string;
  bankStatementUtr?: string | null;
  bankDepositAmount: number;
  bankCreditDate?: string | null;
  notes?: string | null;
}) {
  const setl = await prisma.gatewaySettlement.findUnique({
    where: { settlementId: input.settlementId },
  });
  if (!setl) {
    throw new Error(`Settlement ${input.settlementId} not found.`);
  }

  const cleanBankUtr = normalizeUtr(input.bankStatementUtr) || null;
  const evaluation = evaluateSettlementReconciliation({
    grossAmount: setl.grossAmount,
    gatewayFee: setl.gatewayFee,
    gstOnFee: setl.gstOnFee,
    netDeposit: setl.netDeposit,
    settlementUtr: setl.utr,
    bankStatementUtr: cleanBankUtr,
    bankDepositAmount: input.bankDepositAmount,
  });

  const parsedDate = input.bankCreditDate ? new Date(input.bankCreditDate) : null;
  const bankCreditDate =
    parsedDate && !Number.isNaN(parsedDate.getTime()) ? parsedDate : setl.settlementDate;

  return prisma.gatewaySettlement.update({
    where: { id: setl.id },
    data: {
      bankStatementUtr: cleanBankUtr,
      bankDepositAmount: roundCurrency2(input.bankDepositAmount),
      bankCreditDate,
      reconciliationStatus: evaluation.reconciliationStatus,
      varianceAmount: evaluation.varianceAmount,
      reconciliationNotes: input.notes?.trim() || evaluation.reason,
    },
  });
}

/**
 * Returns unsettled Razorpay-paid orders in our platform ledger (captured payments whose
 * Razorpay Payment ID has not yet appeared in any GatewaySettlementItem).
 */
export async function getUnsettledPaidOrdersSummary() {
  const [settledItems, purchases, bundles, subEvents] = await Promise.all([
    prisma.gatewaySettlementItem.findMany({
      select: { razorpayEntityId: true, platformOrderId: true },
    }),
    prisma.purchase.findMany({
      where: {
        razorpayPaymentId: { not: null },
        NOT: { razorpayPaymentId: { startsWith: 'pay_MOCK' } },
        settlementId: null,
      },
      select: { id: true, amount: true, invoiceNumber: true, razorpayPaymentId: true, createdAt: true },
    }),
    prisma.bundlePurchase.findMany({
      where: {
        razorpayPaymentId: { not: null },
        NOT: { razorpayPaymentId: { startsWith: 'pay_MOCK' } },
        settlementId: null,
      },
      select: { id: true, amount: true, invoiceNumber: true, razorpayPaymentId: true, createdAt: true },
    }),
    prisma.telemetryEvent.findMany({
      where: {
        eventType: { in: ['PLAN_UPGRADE', 'AUTO_RENEWAL', 'GIFT_PURCHASED'] },
        NOT: { id: { startsWith: 'wp-ord-' } },
      },
      select: { id: true, eventType: true, metadata: true, createdAt: true },
      orderBy: { createdAt: 'desc' },
    }),
  ]);

  const settledPayIds = new Set(settledItems.map((i) => i.razorpayEntityId));
  const settledPlatformIds = new Set(settledItems.map((i) => i.platformOrderId).filter(Boolean));

  const unsettled: Array<{
    platformOrderId: string;
    invoiceNumber: string | null;
    razorpayPaymentId: string;
    amount: number;
    createdAt: Date;
  }> = [];

  for (const p of purchases) {
    if (
      p.razorpayPaymentId &&
      p.razorpayPaymentId.startsWith('pay_') &&
      !p.razorpayPaymentId.startsWith('pay_MOCK') &&
      !settledPayIds.has(p.razorpayPaymentId) &&
      !settledPlatformIds.has(p.id)
    ) {
      unsettled.push({
        platformOrderId: p.id,
        invoiceNumber: p.invoiceNumber,
        razorpayPaymentId: p.razorpayPaymentId,
        amount: Number(p.amount || 0),
        createdAt: p.createdAt,
      });
    }
  }

  for (const b of bundles) {
    if (
      b.razorpayPaymentId &&
      b.razorpayPaymentId.startsWith('pay_') &&
      !b.razorpayPaymentId.startsWith('pay_MOCK') &&
      !settledPayIds.has(b.razorpayPaymentId) &&
      !settledPlatformIds.has(b.id)
    ) {
      unsettled.push({
        platformOrderId: b.id,
        invoiceNumber: b.invoiceNumber,
        razorpayPaymentId: b.razorpayPaymentId,
        amount: Number(b.amount || 0),
        createdAt: b.createdAt,
      });
    }
  }

  for (const ev of subEvents) {
    let meta: Record<string, unknown> = {};
    try {
      meta = ev.metadata ? JSON.parse(ev.metadata) : {};
    } catch {
      continue;
    }
    const payId =
      typeof meta.paymentId === 'string'
        ? meta.paymentId
        : typeof meta.razorpayPaymentId === 'string'
          ? meta.razorpayPaymentId
          : null;
    const subId = typeof meta.subscriptionId === 'string' ? meta.subscriptionId : null;
    const prefix = ev.eventType === 'GIFT_PURCHASED' ? 'gift-' : 'sub-';
    const platformId = `${prefix}${ev.id}`;
    const amount = Number(meta.inrAmount ?? meta.amount ?? 0);

    const hasRealPay = Boolean(payId && payId.startsWith('pay_') && !payId.startsWith('pay_MOCK'));
    const hasPaidSubOrGift = amount > 0 && (Boolean(subId?.startsWith('sub_')) || ev.eventType === 'GIFT_PURCHASED');

    if (
      (hasRealPay || hasPaidSubOrGift) &&
      !(payId && settledPayIds.has(payId)) &&
      !settledPlatformIds.has(platformId)
    ) {
      unsettled.push({
        platformOrderId: platformId,
        invoiceNumber: typeof meta.invoiceNumber === 'string' ? meta.invoiceNumber : null,
        razorpayPaymentId: payId || subId || '-',
        amount,
        createdAt: ev.createdAt,
      });
    }
  }

  return unsettled.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
}
