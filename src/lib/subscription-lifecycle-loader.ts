import prisma from '@/lib/prisma';
import {
  getUnifiedFinancialOrders,
  registerFinancialLedgerInvalidationListener,
  type FinancialLedgerScope,
} from '@/lib/financial-ledger';
import {
  buildSubscriptionLifecycleRow,
  type SubscriptionLifecycleRow,
} from '@/lib/subscription-lifecycle';

type LifecycleReport = {
  rows: SubscriptionLifecycleRow[];
  parityVerifiedCount: number;
  parityUnmatchedCount: number;
};

const LIFECYCLE_CACHE_TTL_MS = 5 * 60 * 1000;
const globalForLifecycle = globalThis as typeof globalThis & {
  __vyomaLifecycleCache?: Map<string, { value: LifecycleReport; expiresAt: number }>;
  __vyomaLifecycleInFlight?: Map<string, Promise<LifecycleReport>>;
};

registerFinancialLedgerInvalidationListener(() => {
  globalForLifecycle.__vyomaLifecycleCache?.clear();
  globalForLifecycle.__vyomaLifecycleInFlight?.clear();
});

export async function getSubscriptionLifecycleReport(
  options: { scope?: FinancialLedgerScope } = {}
): Promise<LifecycleReport> {
  const scope: FinancialLedgerScope = options.scope || 'LIVE';
  if (!globalForLifecycle.__vyomaLifecycleCache) {
    globalForLifecycle.__vyomaLifecycleCache = new Map();
  }
  if (!globalForLifecycle.__vyomaLifecycleInFlight) {
    globalForLifecycle.__vyomaLifecycleInFlight = new Map();
  }

  const cached = globalForLifecycle.__vyomaLifecycleCache.get(scope);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.value;
  }

  const existingPromise = globalForLifecycle.__vyomaLifecycleInFlight.get(scope);
  if (existingPromise) {
    return existingPromise;
  }

  const build = (async (): Promise<LifecycleReport> => {
    const telemetryScopeWhere =
      scope === 'LIVE'
        ? { NOT: { id: { startsWith: 'wp-ord-' } } }
        : scope === 'LEGACY_WP'
          ? { id: { startsWith: 'wp-ord-' } }
          : {};

    const [events, masterOrders] = await Promise.all([
      prisma.telemetryEvent.findMany({
        where: {
          eventType: { in: ['PLAN_UPGRADE', 'AUTO_RENEWAL', 'SUBSCRIPTION_CANCELLED'] },
          ...telemetryScopeWhere,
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
      getUnifiedFinancialOrders({ scope }),
    ]);

    const userIds = [...new Set(events.map((e) => e.userId).filter(Boolean))] as string[];
    const users = userIds.length
      ? await prisma.user.findMany({
          where: { id: { in: userIds } },
          select: {
            id: true,
            name: true,
            email: true,
            plan: true,
            planInterval: true,
            planStartedAt: true,
            planExpiresAt: true,
            razorpaySubscriptionId: true,
          },
        })
      : [];
    const userMap = new Map(users.map((u) => [u.id, u]));

    const masterSalesIds = new Set(masterOrders.map((o) => o.id));
    const masterInvoiceById = new Map(masterOrders.map((o) => [o.id, o.invoiceNumber]));

    const rows: SubscriptionLifecycleRow[] = events.map((ev) => {
      let meta: Record<string, any> = {};
      try {
        meta = ev.metadata ? JSON.parse(ev.metadata) : {};
      } catch {}

      return buildSubscriptionLifecycleRow({
        eventId: ev.id,
        eventType: ev.eventType as 'PLAN_UPGRADE' | 'AUTO_RENEWAL' | 'SUBSCRIPTION_CANCELLED',
        sourceId: ev.sourceId,
        createdAt: ev.createdAt,
        meta,
        user: ev.userId ? userMap.get(ev.userId) : null,
        masterSalesIds,
        masterInvoiceById,
      });
    });

    const parityVerifiedCount = rows.filter((r) => r.inMasterSalesReport).length;
    const parityUnmatchedCount = rows.length - parityVerifiedCount;

    const result: LifecycleReport = {
      rows,
      parityVerifiedCount,
      parityUnmatchedCount,
    };

    globalForLifecycle.__vyomaLifecycleCache!.set(scope, {
      value: result,
      expiresAt: Date.now() + LIFECYCLE_CACHE_TTL_MS,
    });
    return result;
  })().finally(() => {
    globalForLifecycle.__vyomaLifecycleInFlight?.delete(scope);
  });

  globalForLifecycle.__vyomaLifecycleInFlight.set(scope, build);
  return build;
}
