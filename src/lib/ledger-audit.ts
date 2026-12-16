export interface LedgerAuditCandidate {
  id: string;
  razorpayOrderId?: string | null;
  razorpayPaymentId?: string | null;
  taxableAmount: number;
  cgstAmount: number;
  sgstAmount: number;
  igstAmount: number;
  amount: number;
  basePrice: number;
  discountAmount: number;
  inrEquivalentAmount?: number;
}

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

export function isTaxEquationBalanced(row: Pick<
  LedgerAuditCandidate,
  'taxableAmount' | 'cgstAmount' | 'sgstAmount' | 'igstAmount' | 'amount'
>): boolean {
  const sum = round2(row.taxableAmount + row.cgstAmount + row.sgstAmount + row.igstAmount);
  return Math.abs(sum - round2(row.amount)) <= 0.01;
}

export function isLegacyWpOrderRow(row: {
  id?: string | null;
  paymentMethod?: string | null;
  razorpayOrderId?: string | null;
  razorpayPaymentId?: string | null;
}): boolean {
  const id = (row.id || '').trim();
  const method = (row.paymentMethod || '').trim().toUpperCase();
  const ordId = (row.razorpayOrderId || '').trim().toUpperCase();
  const payId = (row.razorpayPaymentId || '').trim().toUpperCase();
  return (
    id.startsWith('sub-wp-ord-') ||
    id.startsWith('gift-wp-ord-') ||
    id.startsWith('wp-ord-') ||
    method === 'LEGACY_WP' ||
    ordId.startsWith('WP-') ||
    payId.startsWith('WP-')
  );
}

/**
 * Enforces "No duplicate entries allowed" on the Master Sales Ledger.
 * Deduplicates exact order IDs and flags any colliding gateway payment IDs.
 */
export function auditAndDedupeLedgerRows<T extends LedgerAuditCandidate>(rows: T[]): {
  rows: T[];
  duplicateOrderIdsRemoved: number;
  duplicateGatewayPaymentIds: string[];
  unbalancedOrderIds: string[];
  allTaxEquationsBalanced: boolean;
} {
  const seenOrderIds = new Set<string>();
  const seenPaymentIds = new Map<string, string>();
  const seenWpOrderRefs = new Map<string, string>();
  const duplicateGatewayPaymentIds: string[] = [];
  const unbalancedOrderIds: string[] = [];
  const deduped: T[] = [];
  let duplicateOrderIdsRemoved = 0;

  for (const row of rows) {
    if (seenOrderIds.has(row.id)) {
      duplicateOrderIdsRemoved++;
      continue;
    }
    seenOrderIds.add(row.id);

    const payId = (row.razorpayPaymentId || '').trim();
    const isRealGatewayPayment = payId.startsWith('pay_') && row.amount > 0;
    if (isRealGatewayPayment) {
      if (seenPaymentIds.has(payId)) {
        duplicateGatewayPaymentIds.push(payId);
        // Prevent duplicate paid gateway entry from double-counting
        duplicateOrderIdsRemoved++;
        continue;
      }
      seenPaymentIds.set(payId, row.id);
    }

    const ordId = (row.razorpayOrderId || '').trim();
    const wpRef = ordId.startsWith('WP-')
      ? ordId.toUpperCase()
      : payId.startsWith('WP-')
        ? payId.toUpperCase()
        : '';
    if (wpRef) {
      if (seenWpOrderRefs.has(wpRef)) {
        duplicateGatewayPaymentIds.push(wpRef);
        duplicateOrderIdsRemoved++;
        continue;
      }
      seenWpOrderRefs.set(wpRef, row.id);
    }

    if (!isTaxEquationBalanced(row)) {
      unbalancedOrderIds.push(row.id);
    }

    deduped.push(row);
  }

  return {
    rows: deduped,
    duplicateOrderIdsRemoved,
    duplicateGatewayPaymentIds: [...new Set(duplicateGatewayPaymentIds)],
    unbalancedOrderIds,
    allTaxEquationsBalanced: unbalancedOrderIds.length === 0,
  };
}
