import prisma from '@/lib/prisma';

export interface UnifiedOrderRow {
  id: string;
  type: 'COURSE' | 'BUNDLE' | 'SUBSCRIPTION';
  productName: string;
  amount: number;
  createdAt: Date;
  user: { name?: string | null; email?: string | null; state?: string | null; address?: string | null };
  hsnCode: string;
  placeOfSupply: string;
  billingAddress: string;
  razorpayOrderId: string | null;
  razorpayPaymentId: string | null;
}

/**
 * Loads and normalizes all Course purchases, Bundle purchases, and Subscription ledger events
 * sorted newest-first for the Finance dashboard and CSV export.
 */
export async function getUnifiedFinancialOrders(): Promise<UnifiedOrderRow[]> {
  const [standardPurchases, bundlePurchases, subscriptionEvents] = await Promise.all([
    prisma.purchase.findMany({
      orderBy: { createdAt: 'desc' },
      include: { user: true, course: true },
    }),
    prisma.bundlePurchase.findMany({
      orderBy: { createdAt: 'desc' },
      include: { user: true, bundle: true },
    }),
    prisma.telemetryEvent.findMany({
      where: { eventType: { in: ['PLAN_UPGRADE', 'AUTO_RENEWAL'] } },
      orderBy: { createdAt: 'desc' },
    }),
  ]);

  const subUserIds = [...new Set(subscriptionEvents.map((e) => e.userId).filter(Boolean))] as string[];
  const subUsers = subUserIds.length
    ? await prisma.user.findMany({ where: { id: { in: subUserIds } } })
    : [];
  const subUserMap = new Map(subUsers.map((u) => [u.id, u]));

  const rawLedger: UnifiedOrderRow[] = [
    ...standardPurchases.map((p: any) => ({
      id: p.id,
      type: 'COURSE' as const,
      productName: p.course?.title || 'Unknown Course',
      amount: Number(p.amount || 0),
      createdAt: p.createdAt,
      user: p.user || { name: 'Guest User', email: 'N/A' },
      hsnCode: p.hsnCode || '998439',
      placeOfSupply: p.placeOfSupply || p.user?.state || 'Unknown',
      billingAddress: p.billingAddress || p.user?.address || 'Unknown',
      razorpayOrderId: p.razorpayOrderId || null,
      razorpayPaymentId: p.razorpayPaymentId || null,
    })),
    ...bundlePurchases.map((p: any) => ({
      id: p.id,
      type: 'BUNDLE' as const,
      productName: p.bundle?.title || 'Unknown Bundle',
      amount: Number(p.amount || 0),
      createdAt: p.createdAt,
      user: p.user || { name: 'Guest User', email: 'N/A' },
      hsnCode: '998439',
      placeOfSupply: p.user?.state || 'Unknown',
      billingAddress: p.user?.address || 'Unknown',
      razorpayOrderId: p.razorpayOrderId || null,
      razorpayPaymentId: p.razorpayPaymentId || null,
    })),
    ...subscriptionEvents.map((e) => {
      let meta: Record<string, any> = {};
      try {
        meta = JSON.parse(e.metadata || '{}');
      } catch {}
      const user = e.userId ? subUserMap.get(e.userId) : null;
      return {
        id: `sub-${e.id}`,
        type: 'SUBSCRIPTION' as const,
        productName: meta.productName || `Vyoma ${meta.plan || user?.plan || 'Membership'} Plan`,
        amount: Number(
          meta.amount || (meta.plan === 'PLATINUM' ? (meta.interval === 'YEARLY' ? 490 : 49) : 390)
        ),
        createdAt: e.createdAt,
        user: user || { name: 'Subscriber', email: 'N/A' },
        hsnCode: meta.hsnCode || '998439',
        placeOfSupply: meta.placeOfSupply || user?.state || 'Karnataka (29)',
        billingAddress: meta.billingAddress || user?.address || 'Registered Subscriber',
        razorpayOrderId: meta.orderId || `WP-${e.sourceId}`,
        razorpayPaymentId: meta.orderId || 'WP-COMPLETED',
      };
    }),
  ];

  return rawLedger.sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );
}
