import type { UnifiedOrderRow } from './financial-ledger';

export interface OverviewRecentTransaction {
  id: string;
  orderType: UnifiedOrderRow['type'];
  productName: string;
  customerLabel: string;
  userId: string | null;
  currency: string;
  amountForeign: number;
  inrEquivalentAmount: number;
  paymentStatus: UnifiedOrderRow['paymentStatus'];
  createdAtIso: string;
}

export interface OverviewFinanceSummary {
  totalRevenueInr: number;
  paidOrdersCount: number;
  refundedOrdersCount: number;
  cancelledOrdersCount: number;
  avgRevenuePerUserInr: number;
  recentTransactions: OverviewRecentTransaction[];
}

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

/**
 * Aggregates Gross Platform Yield & Live Financial Conduit entries directly from the
 * unified Master Sales Ledger so Course, Bundle, Subscription, Renewal, Gift, and
 * migrated WordPress orders match `/admin/orders` to the rupee.
 */
export function buildAdminOverviewFinanceSummary(
  orders: UnifiedOrderRow[],
  totalUsers: number,
  recentLimit = 5
): OverviewFinanceSummary {
  let totalRevenueInr = 0;
  let paidOrdersCount = 0;
  let refundedOrdersCount = 0;
  let cancelledOrdersCount = 0;

  const nonCancelled: UnifiedOrderRow[] = [];

  for (const o of orders) {
    if (o.paymentStatus === 'CANCELLED') {
      cancelledOrdersCount += 1;
      continue;
    }

    if (o.paymentStatus === 'REFUNDED' || o.paymentStatus === 'PARTIAL_REFUND') {
      refundedOrdersCount += 1;
    } else if (o.paymentStatus === 'PAID') {
      paidOrdersCount += 1;
    }

    totalRevenueInr = round2(totalRevenueInr + (Number(o.inrEquivalentAmount) || 0));
    nonCancelled.push(o);
  }

  nonCancelled.sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );

  // Prefer paid positive-value transactions for the Live Financial Conduit feed;
  // fall back to newest non-cancelled rows if all entries are ₹0 grants.
  const positivePaid = nonCancelled.filter(
    (o) => o.paymentStatus !== 'PENDING' && (Number(o.inrEquivalentAmount) || 0) > 0
  );
  const feedSource = (positivePaid.length > 0 ? positivePaid : nonCancelled).slice(
    0,
    Math.max(1, recentLimit)
  );

  const recentTransactions: OverviewRecentTransaction[] = feedSource.map((o) => {
    const emailPrefix = o.user?.email ? o.user.email.split('@')[0] : '';
    const customerLabel =
      (o.user?.name && o.user.name.trim()) ||
      emailPrefix ||
      o.customerId ||
      'Subscriber';

    return {
      id: o.id,
      orderType: o.type,
      productName: o.productName,
      customerLabel,
      userId: o.user?.id || null,
      currency: o.currency,
      amountForeign: round2(Number(o.amountBilledForeign ?? o.amount) || 0),
      inrEquivalentAmount: round2(Number(o.inrEquivalentAmount) || 0),
      paymentStatus: o.paymentStatus,
      createdAtIso: new Date(o.createdAt).toISOString(),
    };
  });

  const avgRevenuePerUserInr =
    totalUsers > 0 ? round2(totalRevenueInr / totalUsers) : 0;

  return {
    totalRevenueInr,
    paidOrdersCount,
    refundedOrdersCount,
    cancelledOrdersCount,
    avgRevenuePerUserInr,
    recentTransactions,
  };
}
