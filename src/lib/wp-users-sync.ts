import { revalidatePath, revalidateTag } from 'next/cache';
import prisma from '@/lib/prisma';
import { invalidateFinancialLedgerCache } from '@/lib/financial-ledger';
import {
  extractSubscriptionPlansFromWpOrder,
  normalizeWpUserRecord,
  shouldReplaceUserPlan,
  type ResolvedUserPlanCandidate,
  type WpOrderForPlanPayload,
  type WpUserPayload,
} from '@/lib/wp-users-transform';

const DEFAULT_WP_EXPORT_URL = 'https://palevioletred-albatross-358324.hostingersite.com/vyoma-export.php';
const DEFAULT_WP_EXPORT_TOKEN = 'vyoma_secure_export_2026_super_secret';

async function fetchWpExportPage<T>(
  type: 'users' | 'orders',
  page: number,
  perPage = 250
): Promise<{ total: number; data: T[] }> {
  const wpUrl = process.env.WP_EXPORT_URL || DEFAULT_WP_EXPORT_URL;
  const wpToken = process.env.WP_EXPORT_TOKEN || DEFAULT_WP_EXPORT_TOKEN;

  for (let attempt = 1; attempt <= 4; attempt++) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 20000);
      const res = await fetch(`${wpUrl}?type=${type}&page=${page}&per_page=${perPage}`, {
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

export async function syncWpUsersChunk(params: {
  startPage: number;
  pageCount: number;
  perPage?: number;
}) {
  const perPage = Math.min(250, Math.max(50, params.perPage || 250));
  const startPage = Math.max(1, params.startPage);
  const pageCount = Math.min(12, Math.max(1, params.pageCount));

  const firstBatch = await fetchWpExportPage<WpUserPayload>('users', startPage, perPage);
  const totalWpUsers = Number(firstBatch.total || 0);
  const totalPages = Math.max(1, Math.ceil(totalWpUsers / perPage));
  const endPage = Math.min(totalPages, startPage + pageCount - 1);

  const allFetched: WpUserPayload[] = [...(firstBatch.data || [])];
  const remaining: number[] = [];
  for (let p = startPage + 1; p <= endPage; p++) remaining.push(p);

  for (let i = 0; i < remaining.length; i += 4) {
    const wave = remaining.slice(i, i + 4);
    const results = await Promise.all(wave.map((p) => fetchWpExportPage<WpUserPayload>('users', p, perPage)));
    for (const batch of results) {
      if (Array.isArray(batch.data)) allFetched.push(...batch.data);
    }
  }

  const byEmail = new Map<string, ReturnType<typeof normalizeWpUserRecord>>();
  for (const wpUser of allFetched) {
    const row = normalizeWpUserRecord(wpUser);
    if (row && !byEmail.has(row.email)) {
      byEmail.set(row.email, row);
    }
  }

  const normalizedRows = [...byEmail.values()].filter(
    (r): r is NonNullable<ReturnType<typeof normalizeWpUserRecord>> => r !== null
  );
  const candidateEmails = normalizedRows.map((r) => r.email);

  const existingUsers = candidateEmails.length
    ? await prisma.user.findMany({
        where: { email: { in: candidateEmails, mode: 'insensitive' } },
        select: { email: true },
      })
    : [];
  const existingSet = new Set(existingUsers.map((u) => u.email.toLowerCase().trim()));
  const missingRows = normalizedRows.filter((r) => !existingSet.has(r.email));

  let insertedCount = 0;
  for (let i = 0; i < missingRows.length; i += 500) {
    const res = await prisma.user.createMany({
      data: missingRows.slice(i, i + 500),
      skipDuplicates: true,
    });
    insertedCount += res.count;
  }

  const nextPage = endPage < totalPages ? endPage + 1 : null;
  if (insertedCount > 0 || nextPage === null) {
    revalidateTag('admin-dashboard', 'max');
    revalidatePath('/admin');
    revalidatePath('/admin/users');
  }

  return {
    mode: 'users' as const,
    totalWpItems: totalWpUsers,
    totalPages,
    startPage,
    endPage,
    fetchedCount: normalizedRows.length,
    insertedCount,
    nextPage,
    done: nextPage === null,
  };
}

export async function syncWpUserPlansChunk(params: {
  startPage: number;
  pageCount: number;
  perPage?: number;
}) {
  const perPage = Math.min(250, Math.max(50, params.perPage || 250));
  const startPage = Math.max(1, params.startPage);
  const pageCount = Math.min(18, Math.max(1, params.pageCount));

  const firstBatch = await fetchWpExportPage<WpOrderForPlanPayload>('orders', startPage, perPage);
  const totalWpOrders = Number(firstBatch.total || 0);
  const totalPages = Math.max(1, Math.ceil(totalWpOrders / perPage));
  const endPage = Math.min(totalPages, startPage + pageCount - 1);

  const allOrders: WpOrderForPlanPayload[] = [...(firstBatch.data || [])];
  const remaining: number[] = [];
  for (let p = startPage + 1; p <= endPage; p++) remaining.push(p);

  for (let i = 0; i < remaining.length; i += 4) {
    const wave = remaining.slice(i, i + 4);
    const results = await Promise.all(
      wave.map((p) => fetchWpExportPage<WpOrderForPlanPayload>('orders', p, perPage))
    );
    for (const batch of results) {
      if (Array.isArray(batch.data)) allOrders.push(...batch.data);
    }
  }

  const now = new Date();
  const bestByEmail = new Map<string, ResolvedUserPlanCandidate>();

  for (const order of allOrders) {
    const candidates = extractSubscriptionPlansFromWpOrder(order);
    for (const candidate of candidates) {
      const existing = bestByEmail.get(candidate.email);
      if (!existing || shouldReplaceUserPlan({ plan: existing.plan, planExpiresAt: existing.expiresAt, planStartedAt: existing.startedAt }, candidate, now)) {
        bestByEmail.set(candidate.email, candidate);
      }
    }
  }

  const emails = [...bestByEmail.keys()];
  const dbUsers = emails.length
    ? await prisma.user.findMany({
        where: { email: { in: emails, mode: 'insensitive' } },
        select: { id: true, email: true, plan: true, planStartedAt: true, planExpiresAt: true },
      })
    : [];

  let updatedPlansCount = 0;
  const updates: Promise<unknown>[] = [];

  for (const user of dbUsers) {
    const candidate = bestByEmail.get(user.email.toLowerCase().trim());
    if (!candidate) continue;
    if (!shouldReplaceUserPlan(user, candidate, now)) continue;

    updates.push(
      prisma.user.update({
        where: { id: user.id },
        data: {
          plan: candidate.plan,
          planInterval: candidate.interval,
          planStartedAt: candidate.startedAt,
          planExpiresAt: candidate.expiresAt,
        },
      })
    );
    updatedPlansCount++;
  }

  for (let i = 0; i < updates.length; i += 25) {
    await Promise.all(updates.slice(i, i + 25));
  }

  const nextPage = endPage < totalPages ? endPage + 1 : null;
  if (updatedPlansCount > 0 || nextPage === null) {
    invalidateFinancialLedgerCache();
    revalidateTag('admin-dashboard', 'max');
    revalidatePath('/admin');
    revalidatePath('/admin/users');
  }

  return {
    mode: 'plans' as const,
    totalWpItems: totalWpOrders,
    totalPages,
    startPage,
    endPage,
    fetchedCount: allOrders.length,
    updatedPlansCount,
    nextPage,
    done: nextPage === null,
  };
}
