import prisma from '@/lib/prisma';
import {
  findGstState,
  formatInvoiceNumber,
  getIndianFinancialYear,
  isValidIndianGstin,
  normalizeGstin,
  resolvePlaceOfSupply,
} from '@/lib/invoice';
import { computeForexFromConversion, fetchFxRateToInr } from '@/lib/forex';
import { invalidateFinancialLedgerCache } from '@/lib/financial-ledger';
import {
  buildWpTelemetryEventRow,
  parseWpDateIst,
  type WpDbUserMatch,
  type WpOrderPayload,
} from '@/lib/wp-orders-transform';

const DEFAULT_WP_EXPORT_URL = 'https://palevioletred-albatross-358324.hostingersite.com/vyoma-export.php';
const DEFAULT_WP_EXPORT_TOKEN = 'vyoma_secure_export_2026_super_secret';

async function fetchWpOrdersPage(page: number, perPage = 250): Promise<{ total: number; data: WpOrderPayload[] }> {
  const wpUrl = process.env.WP_EXPORT_URL || DEFAULT_WP_EXPORT_URL;
  const wpToken = process.env.WP_EXPORT_TOKEN || DEFAULT_WP_EXPORT_TOKEN;

  for (let attempt = 1; attempt <= 4; attempt++) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 20000);
      const res = await fetch(`${wpUrl}?type=orders&page=${page}&per_page=${perPage}`, {
        headers: { Authorization: `Bearer ${wpToken}` },
        signal: controller.signal,
        cache: 'no-store',
      });
      clearTimeout(timer);
      if (!res.ok) throw new Error(`WP export HTTP ${res.status}`);
      return await res.json();
    } catch (err) {
      if (attempt === 4) throw err;
      await new Promise((r) => setTimeout(r, attempt * 1000));
    }
  }
  return { total: 0, data: [] };
}

export async function syncWpOrdersChunk(params: {
  startPage: number;
  pageCount: number;
  perPage?: number;
}) {
  const perPage = Math.min(250, Math.max(50, params.perPage || 250));
  const startPage = Math.max(1, params.startPage);
  const pageCount = Math.min(20, Math.max(1, params.pageCount));

  const firstBatch = await fetchWpOrdersPage(startPage, perPage);
  const totalWpOrders = Number(firstBatch.total || 0);
  const totalPages = Math.max(1, Math.ceil(totalWpOrders / perPage));
  const endPage = Math.min(totalPages, startPage + pageCount - 1);

  const fetchedOrders: WpOrderPayload[] = [...(firstBatch.data || [])];
  const remainingPages: number[] = [];
  for (let p = startPage + 1; p <= endPage; p++) {
    remainingPages.push(p);
  }

  for (let i = 0; i < remainingPages.length; i += 4) {
    const wave = remainingPages.slice(i, i + 4);
    const waveResults = await Promise.all(wave.map((p) => fetchWpOrdersPage(p, perPage)));
    for (const batch of waveResults) {
      if (Array.isArray(batch.data)) fetchedOrders.push(...batch.data);
    }
  }

  const byId = new Map<string, WpOrderPayload>();
  for (const ord of fetchedOrders) {
    const idStr = String(ord.ID || '').trim();
    if (idStr && !byId.has(idStr)) byId.set(idStr, ord);
  }
  const uniqueOrders = [...byId.values()].sort((a, b) => {
    const diff = parseWpDateIst(a.date_created).getTime() - parseWpDateIst(b.date_created).getTime();
    return diff !== 0 ? diff : Number(a.ID) - Number(b.ID);
  });

  const candidateEventIds = uniqueOrders.map((o) => `wp-ord-${String(o.ID).trim()}`);
  const candidateEmails = [
    ...new Set(
      uniqueOrders
        .map((o) => (o.billing_email ? String(o.billing_email).toLowerCase().trim() : ''))
        .filter(Boolean)
    ),
  ];

  const [existingEvents, matchedUsers, sequences, maxPurchaseInv, maxBundleInv] = await Promise.all([
    candidateEventIds.length
      ? prisma.telemetryEvent.findMany({
          where: { id: { in: candidateEventIds } },
          select: { id: true },
        })
      : Promise.resolve([]),
    candidateEmails.length
      ? prisma.user.findMany({
          where: { email: { in: candidateEmails, mode: 'insensitive' } },
          select: {
            id: true,
            email: true,
            name: true,
            state: true,
            stateCode: true,
            gstin: true,
            address: true,
            country: true,
          },
        })
      : Promise.resolve([]),
    prisma.invoiceSequence.findMany(),
    prisma.purchase.findMany({ where: { invoiceNumber: { not: null } }, select: { invoiceNumber: true } }),
    prisma.bundlePurchase.findMany({ where: { invoiceNumber: { not: null } }, select: { invoiceNumber: true } }),
  ]);

  const existingSet = new Set(existingEvents.map((e) => e.id));
  const userByEmail = new Map<string, WpDbUserMatch>();
  for (const u of matchedUsers) {
    userByEmail.set(u.email.toLowerCase().trim(), u);
  }

  const fyMaxSeq = new Map<string, number>();
  for (const s of sequences) {
    fyMaxSeq.set(s.financialYear, Math.max(fyMaxSeq.get(s.financialYear) || 0, Number(s.lastNumber || 0)));
  }
  const bumpFromInv = (inv?: string | null) => {
    const m = inv ? String(inv).match(/^OTT\/([0-9]{2}-[0-9]{2})\/([0-9]+)$/) : null;
    if (m) fyMaxSeq.set(m[1], Math.max(fyMaxSeq.get(m[1]) || 0, parseInt(m[2], 10)));
  };
  maxPurchaseInv.forEach((p) => bumpFromInv(p.invoiceNumber));
  maxBundleInv.forEach((b) => bumpFromInv(b.invoiceNumber));

  if (params.startPage <= 1 || fyMaxSeq.size === 0) {
    const invEvents = await prisma.telemetryEvent.findMany({
      where: { eventType: { in: ['PLAN_UPGRADE', 'AUTO_RENEWAL', 'GIFT_PURCHASED'] } },
      select: { metadata: true },
    });
    for (const ev of invEvents) {
      try {
        const meta = JSON.parse(ev.metadata || '{}');
        bumpFromInv(meta.invoiceNumber);
      } catch {}
    }
  }

  const missingOrders = uniqueOrders.filter((o) => !existingSet.has(`wp-ord-${String(o.ID).trim()}`));
  const fxLookupCache = new Map<string, { rate: number; source: string }>();
  for (const ord of missingOrders) {
    const cur = (ord.currency || 'INR').trim().toUpperCase();
    if (!cur || cur === 'INR') continue;
    const dt = parseWpDateIst(ord.date_created);
    const key = `${cur}_${dt.toISOString().slice(0, 10)}`;
    if (!fxLookupCache.has(key)) {
      fxLookupCache.set(key, await fetchFxRateToInr(cur, dt, 'daily'));
    }
  }

  const rowsToInsert = missingOrders.map((order) => {
    const email = order.billing_email ? String(order.billing_email).toLowerCase().trim() : '';
    const user = email ? userByEmail.get(email) || null : null;
    const cur = (order.currency || 'INR').trim().toUpperCase();
    const dt = parseWpDateIst(order.date_created);
    const explicitFx = cur && cur !== 'INR' ? fxLookupCache.get(`${cur}_${dt.toISOString().slice(0, 10)}`) || null : null;
    return buildWpTelemetryEventRow(
      order,
      user,
      (fy) => {
        const next = (fyMaxSeq.get(fy) || 0) + 1;
        fyMaxSeq.set(fy, next);
        return formatInvoiceNumber(fy, next);
      },
      {
        findGstState,
        getIndianFinancialYear,
        isValidIndianGstin,
        normalizeGstin,
        resolvePlaceOfSupply,
        computeForexFromConversion,
      },
      explicitFx
    );
  });

  let insertedCount = 0;
  for (let i = 0; i < rowsToInsert.length; i += 500) {
    const res = await prisma.telemetryEvent.createMany({
      data: rowsToInsert.slice(i, i + 500),
      skipDuplicates: true,
    });
    insertedCount += res.count;
  }

  if (insertedCount > 0) {
    invalidateFinancialLedgerCache();
  }

  for (const [fy, lastNumber] of fyMaxSeq.entries()) {
    await prisma.invoiceSequence.upsert({
      where: { financialYear: fy },
      create: { financialYear: fy, lastNumber },
      update: { lastNumber },
    });
  }

  const nextPage = endPage < totalPages ? endPage + 1 : null;
  const dbTotalWpOrders =
    nextPage === null
      ? await prisma.telemetryEvent.count({ where: { id: { startsWith: 'wp-ord-' } } })
      : null;

  return {
    totalWpOrders,
    totalPages,
    startPage,
    endPage,
    fetchedCount: uniqueOrders.length,
    insertedCount,
    nextPage,
    done: nextPage === null,
    dbTotalWpOrders,
  };
}
