import prisma from '@/lib/prisma';
import { getUnifiedFinancialOrders } from '@/lib/financial-ledger';
import {
  buildSubscriptionLifecycleRow,
  type SubscriptionLifecycleRow,
} from '@/lib/subscription-lifecycle';

export async function getSubscriptionLifecycleReport(): Promise<{
  rows: SubscriptionLifecycleRow[];
  parityVerifiedCount: number;
  parityUnmatchedCount: number;
}> {
  const [events, masterOrders] = await Promise.all([
    prisma.telemetryEvent.findMany({
      where: {
        eventType: { in: ['PLAN_UPGRADE', 'AUTO_RENEWAL', 'SUBSCRIPTION_CANCELLED'] },
      },
      orderBy: { createdAt: 'desc' },
    }),
    getUnifiedFinancialOrders(),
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

  return {
    rows,
    parityVerifiedCount,
    parityUnmatchedCount,
  };
}
