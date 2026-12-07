import prisma from '@/lib/prisma';
import { getRazorpayClient } from '@/lib/razorpay';
import {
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

/**
 * Matches Razorpay payment IDs (`pay_...`) and order IDs (`order_...`) against
 * internal platform orders and GST invoice numbers (`OTT/...`).
 */
export async function mapRazorpayToPlatformOrders(
  paymentIds: string[],
  razorpayOrderIds: string[]
): Promise<{
  byPaymentId: Map<string, PlatformOrderMatch>;
  byOrderId: Map<string, PlatformOrderMatch>;
}> {
  const byPaymentId = new Map<string, PlatformOrderMatch>();
  const byOrderId = new Map<string, PlatformOrderMatch>();

  const cleanPayIds = [...new Set(paymentIds.filter(Boolean))];
  const cleanOrdIds = [...new Set(razorpayOrderIds.filter(Boolean))];
  if (cleanPayIds.length === 0 && cleanOrdIds.length === 0) {
    return { byPaymentId, byOrderId };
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
      where: { eventType: { in: ['PLAN_UPGRADE', 'AUTO_RENEWAL', 'GIFT_PURCHASED'] } },
      select: { id: true, eventType: true, metadata: true },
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

    if (payId) byPaymentId.set(payId, match);
    if (ordId) byOrderId.set(ordId, match);
  }

  return { byPaymentId, byOrderId };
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
  settled_at?: number | null;
  settlement_id: string;
  settlement_utr?: string | null;
  payment_id?: string | null;
  order_id?: string | null;
  method?: string | null;
}

/**
 * Shared idempotent writer for both `settlement.processed` webhooks and manual Razorpay API syncs.
 */
export async function upsertSettlementRecord(
  settlementEntity: RazorpaySettlementLike,
  reconItems: RazorpayReconItemLike[] = []
) {
  const settlementId = settlementEntity.id;
  if (!settlementId) throw new Error('Settlement entity missing id');

  const paymentIds = reconItems
    .map((r) => r.payment_id || (r.entity_id?.startsWith('pay_') ? r.entity_id : ''))
    .filter(Boolean);
  const orderIds = reconItems.map((r) => r.order_id || '').filter(Boolean);

  const { byPaymentId, byOrderId } = await mapRazorpayToPlatformOrders(paymentIds, orderIds);

  const normalizedItems = reconItems.map((item) => {
    const credit = Number(item.credit || 0);
    const debit = Number(item.debit || 0);
    const rawSignedPaise = credit !== 0 || debit !== 0 ? credit - debit : Number(item.amount || 0);
    const grossAmount = roundCurrency2(rawSignedPaise / 100);
    const { commissionFee, gstOnCommission } = normalizeRazorpayFeeAndTax(item.fee, item.tax);
    const netAmount = roundCurrency2(grossAmount - commissionFee - gstOnCommission);

    const payKey = item.payment_id || item.entity_id;
    const matched = byPaymentId.get(payKey) || (item.order_id ? byOrderId.get(item.order_id) : undefined);

    return {
      settlementId,
      razorpayEntityId: item.entity_id,
      entityType: item.type || 'payment',
      razorpayOrderId: item.order_id || null,
      platformOrderId: matched?.platformOrderId || null,
      invoiceNumber: matched?.invoiceNumber || null,
      grossAmount,
      gatewayFee: commissionFee,
      gstOnFee: gstOnCommission,
      netAmount,
      settledAt: item.settled_at ? new Date(item.settled_at * 1000) : null,
      method: item.method || null,
    };
  });

  const existing = await prisma.gatewaySettlement.findUnique({ where: { settlementId } });

  const netDeposit = roundCurrency2(Number(settlementEntity.amount || 0) / 100);
  const summaryFees = normalizeRazorpayFeeAndTax(settlementEntity.fees, settlementEntity.tax);

  const grossAmount =
    normalizedItems.length > 0
      ? roundCurrency2(normalizedItems.reduce((sum, i) => sum + i.grossAmount, 0))
      : roundCurrency2(netDeposit + summaryFees.totalFeeAndTax);

  const gatewayFee =
    normalizedItems.length > 0
      ? roundCurrency2(normalizedItems.reduce((sum, i) => sum + i.gatewayFee, 0))
      : summaryFees.commissionFee;

  const gstOnFee =
    normalizedItems.length > 0
      ? roundCurrency2(normalizedItems.reduce((sum, i) => sum + i.gstOnFee, 0))
      : summaryFees.gstOnCommission;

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

/**
 * Syncs Razorpay Settlements (`GET /v1/settlements`) and Monthly Combined Recon reports
 * (`GET /v1/settlements/recon/combined`) into `GatewaySettlement` + `GatewaySettlementItem`.
 */
export async function syncRazorpaySettlements(options?: {
  monthsBack?: number;
}): Promise<{
  syncedCount: number;
  reconItemsCount: number;
  settlements: RazorpaySettlementLike[];
}> {
  const client = await getRazorpayClient();
  const monthsBack = Math.min(Math.max(options?.monthsBack ?? 2, 1), 12);

  const fromDate = new Date();
  fromDate.setMonth(fromDate.getMonth() - monthsBack);
  const fromTs = Math.floor(fromDate.getTime() / 1000);

  const listRes: any = await client.settlements.all({
    from: fromTs,
    count: 100,
    skip: 0,
  });

  const settlements: RazorpaySettlementLike[] = Array.isArray(listRes?.items) ? listRes.items : [];

  // Determine unique (year, month) buckets covering the range + settlements
  const ymSet = new Set<string>();
  const cursor = new Date(fromDate.getFullYear(), fromDate.getMonth(), 1);
  const now = new Date();
  while (cursor <= now) {
    ymSet.add(`${cursor.getFullYear()}-${cursor.getMonth() + 1}`);
    cursor.setMonth(cursor.getMonth() + 1);
  }
  for (const s of settlements) {
    const dt = s.created_at ? new Date(s.created_at * 1000) : now;
    ymSet.add(`${dt.getFullYear()}-${dt.getMonth() + 1}`);
  }

  const reconBySettlement = new Map<string, RazorpayReconItemLike[]>();
  let reconItemsCount = 0;

  for (const ym of ymSet) {
    const [year, month] = ym.split('-').map(Number);
    try {
      const reconRes: any = await client.settlements.reports({
        year,
        month,
        count: 1000,
        skip: 0,
      });
      const items: RazorpayReconItemLike[] = Array.isArray(reconRes?.items) ? reconRes.items : [];
      reconItemsCount += items.length;
      for (const item of items) {
        if (!item.settlement_id) continue;
        if (!reconBySettlement.has(item.settlement_id)) {
          reconBySettlement.set(item.settlement_id, []);
        }
        reconBySettlement.get(item.settlement_id)!.push(item);
      }
    } catch (err) {
      console.warn(`[SettlementSync] Recon report skipped for ${year}-${month}:`, err);
    }
  }

  let syncedCount = 0;
  for (const settlement of settlements) {
    const items = reconBySettlement.get(settlement.id) || [];
    await upsertSettlementRecord(settlement, items);
    syncedCount++;
  }

  return { syncedCount, reconItemsCount, settlements };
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
      where: { razorpayPaymentId: { not: null }, settlementId: null },
      select: { id: true, amount: true, invoiceNumber: true, razorpayPaymentId: true, createdAt: true },
    }),
    prisma.bundlePurchase.findMany({
      where: { razorpayPaymentId: { not: null }, settlementId: null },
      select: { id: true, amount: true, invoiceNumber: true, razorpayPaymentId: true, createdAt: true },
    }),
    prisma.telemetryEvent.findMany({
      where: { eventType: { in: ['PLAN_UPGRADE', 'AUTO_RENEWAL', 'GIFT_PURCHASED'] } },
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
    if (p.razorpayPaymentId && !settledPayIds.has(p.razorpayPaymentId) && !settledPlatformIds.has(p.id)) {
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
    if (b.razorpayPaymentId && !settledPayIds.has(b.razorpayPaymentId) && !settledPlatformIds.has(b.id)) {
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
    const prefix = ev.eventType === 'GIFT_PURCHASED' ? 'gift-' : 'sub-';
    const platformId = `${prefix}${ev.id}`;

    if (payId && payId.startsWith('pay_') && !settledPayIds.has(payId) && !settledPlatformIds.has(platformId)) {
      unsettled.push({
        platformOrderId: platformId,
        invoiceNumber: typeof meta.invoiceNumber === 'string' ? meta.invoiceNumber : null,
        razorpayPaymentId: payId,
        amount: typeof meta.amount === 'number' ? meta.amount : 0,
        createdAt: ev.createdAt,
      });
    }
  }

  return unsettled.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
}
