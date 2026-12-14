import type { UnifiedOrderRow } from './financial-ledger';
import { matchesFinanceSearch } from './finance-search.mjs';

function roundCurrency(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export type GstSupplyFilter =
  | 'ALL'
  | 'LOCAL_INTRA'
  | 'OUT_OF_STATE_INTER'
  | 'EXPORT_ZERO'
  | 'B2B'
  | 'B2C';

export interface GstRollupBucket {
  key: string;
  label: string;
  supplyCategory: string;
  count: number;
  taxableValue: number;
  cgstAmount: number;
  sgstAmount: number;
  igstAmount: number;
  totalTax: number;
  totalInvoiceValue: number;
}

export interface GstSummaryTotals {
  totalOrders: number;
  localIntra: {
    count: number;
    taxableValue: number;
    cgstAmount: number;
    sgstAmount: number;
    totalTax: number;
    totalValue: number;
  };
  interState: {
    count: number;
    taxableValue: number;
    igstAmount: number;
    totalTax: number;
    totalValue: number;
  };
  exportZeroRated: {
    count: number;
    taxableValueInr: number;
    totalTax: number;
  };
  b2b: { count: number; taxableValue: number; totalTax: number };
  b2c: { count: number; taxableValue: number; totalTax: number };
  grandTotalTaxableInr: number;
  grandTotalCgst: number;
  grandTotalSgst: number;
  grandTotalIgst: number;
  grandTotalTax: number;
  splitVerified: boolean;
  byPlaceOfSupply: GstRollupBucket[];
  bySacCode: GstRollupBucket[];
}

export function getGstSupplyCategory(row: Pick<UnifiedOrderRow, 'isOverseas' | 'isIntraState'>): string {
  if (row.isOverseas) return 'Overseas Export (Zero-Rated 0%)';
  if (row.isIntraState) return 'Local Intra-State (CGST + SGST)';
  return 'Out-of-State Inter-State (IGST)';
}

export function filterGstReportOrders(
  orders: UnifiedOrderRow[],
  filters?: { fy?: string; month?: string; supply?: string; q?: string }
): UnifiedOrderRow[] {
  const fy = (filters?.fy || '').trim();
  const month = (filters?.month || '').trim(); // YYYY-MM in IST
  const supply = (filters?.supply || 'ALL').trim().toUpperCase();
  const q = (filters?.q || '').trim();

  return orders.filter((row) => {
    // Unpaid cancelled orders do not generate GSTR-1 GST liability
    if (row.paymentStatus === 'CANCELLED') {
      return false;
    }
    if (fy && fy !== 'ALL' && row.financialYear !== fy) {
      return false;
    }
    if (month) {
      const istMonth = new Date(row.createdAt).toLocaleDateString('en-CA', {
        timeZone: 'Asia/Kolkata',
      }).slice(0, 7);
      if (istMonth !== month) return false;
    }
    if (supply === 'LOCAL_INTRA' && (row.isOverseas || !row.isIntraState)) return false;
    if (supply === 'OUT_OF_STATE_INTER' && (row.isOverseas || row.isIntraState)) return false;
    if (supply === 'EXPORT_ZERO' && !row.isOverseas) return false;
    if (supply === 'B2B' && row.invoiceType !== 'B2B') return false;
    if (supply === 'B2C' && row.invoiceType !== 'B2C') return false;
    if (q) {
      const matched = matchesFinanceSearch(
        [
          row.id,
          row.invoiceNumber,
          row.invoiceType,
          row.customerGstin,
          row.billingState,
          row.placeOfSupplyState,
          row.stateCode,
          row.hsnCode,
          row.user?.name,
          row.user?.email,
          row.customerId,
          row.productName,
          row.taxableValueInr.toFixed(2),
          getGstSupplyCategory(row),
          row.isOverseas ? 'export zero-rated' : row.isIntraState ? 'cgst sgst' : 'igst',
        ],
        q
      );
      if (!matched) return false;
    }
    return true;
  });
}

export function summarizeGstOrders(orders: UnifiedOrderRow[]): GstSummaryTotals {
  const localIntra = { count: 0, taxableValue: 0, cgstAmount: 0, sgstAmount: 0, totalTax: 0, totalValue: 0 };
  const interState = { count: 0, taxableValue: 0, igstAmount: 0, totalTax: 0, totalValue: 0 };
  const exportZeroRated = { count: 0, taxableValueInr: 0, totalTax: 0 };
  const b2b = { count: 0, taxableValue: 0, totalTax: 0 };
  const b2c = { count: 0, taxableValue: 0, totalTax: 0 };

  const posMap = new Map<string, GstRollupBucket>();
  const sacMap = new Map<string, GstRollupBucket>();

  let splitVerified = true;

  for (const row of orders) {
    const taxable = row.taxableValueInr;
    const cgstInr = row.cgstAmountInr ?? row.cgstAmount;
    const sgstInr = row.sgstAmountInr ?? row.sgstAmount;
    const igstInr = row.igstAmountInr ?? row.igstAmount;
    const totalTaxInr = roundCurrency(cgstInr + sgstInr + igstInr);

    if (row.isOverseas) {
      if (cgstInr !== 0 || sgstInr !== 0 || igstInr !== 0) {
        splitVerified = false;
      }
      exportZeroRated.count += 1;
      exportZeroRated.taxableValueInr = roundCurrency(exportZeroRated.taxableValueInr + taxable);
      exportZeroRated.totalTax = roundCurrency(exportZeroRated.totalTax + totalTaxInr);
    } else if (row.isIntraState) {
      if (igstInr !== 0 || row.cgstRate !== 9 || row.sgstRate !== 9) {
        splitVerified = false;
      }
      localIntra.count += 1;
      localIntra.taxableValue = roundCurrency(localIntra.taxableValue + taxable);
      localIntra.cgstAmount = roundCurrency(localIntra.cgstAmount + cgstInr);
      localIntra.sgstAmount = roundCurrency(localIntra.sgstAmount + sgstInr);
      localIntra.totalTax = roundCurrency(localIntra.totalTax + totalTaxInr);
      localIntra.totalValue = roundCurrency(localIntra.totalValue + row.inrEquivalentAmount);
    } else {
      if (cgstInr !== 0 || sgstInr !== 0 || row.igstRate !== 18) {
        splitVerified = false;
      }
      interState.count += 1;
      interState.taxableValue = roundCurrency(interState.taxableValue + taxable);
      interState.igstAmount = roundCurrency(interState.igstAmount + igstInr);
      interState.totalTax = roundCurrency(interState.totalTax + totalTaxInr);
      interState.totalValue = roundCurrency(interState.totalValue + row.inrEquivalentAmount);
    }

    if (row.invoiceType === 'B2B') {
      b2b.count += 1;
      b2b.taxableValue = roundCurrency(b2b.taxableValue + taxable);
      b2b.totalTax = roundCurrency(b2b.totalTax + totalTaxInr);
    } else if (row.invoiceType === 'B2C') {
      b2c.count += 1;
      b2c.taxableValue = roundCurrency(b2c.taxableValue + taxable);
      b2c.totalTax = roundCurrency(b2c.totalTax + totalTaxInr);
    }

    const posKey = row.placeOfSupplyState;
    const posBucket = posMap.get(posKey) || {
      key: posKey,
      label: posKey,
      supplyCategory: getGstSupplyCategory(row),
      count: 0,
      taxableValue: 0,
      cgstAmount: 0,
      sgstAmount: 0,
      igstAmount: 0,
      totalTax: 0,
      totalInvoiceValue: 0,
    };
    posBucket.count += 1;
    posBucket.taxableValue = roundCurrency(posBucket.taxableValue + taxable);
    posBucket.cgstAmount = roundCurrency(posBucket.cgstAmount + cgstInr);
    posBucket.sgstAmount = roundCurrency(posBucket.sgstAmount + sgstInr);
    posBucket.igstAmount = roundCurrency(posBucket.igstAmount + igstInr);
    posBucket.totalTax = roundCurrency(posBucket.totalTax + totalTaxInr);
    posBucket.totalInvoiceValue = roundCurrency(posBucket.totalInvoiceValue + row.inrEquivalentAmount);
    posMap.set(posKey, posBucket);

    const sacKey = row.hsnCode || '998439';
    const sacBucket = sacMap.get(sacKey) || {
      key: sacKey,
      label: sacKey,
      supplyCategory: 'SAC Service Code',
      count: 0,
      taxableValue: 0,
      cgstAmount: 0,
      sgstAmount: 0,
      igstAmount: 0,
      totalTax: 0,
      totalInvoiceValue: 0,
    };
    sacBucket.count += 1;
    sacBucket.taxableValue = roundCurrency(sacBucket.taxableValue + taxable);
    sacBucket.cgstAmount = roundCurrency(sacBucket.cgstAmount + cgstInr);
    sacBucket.sgstAmount = roundCurrency(sacBucket.sgstAmount + sgstInr);
    sacBucket.igstAmount = roundCurrency(sacBucket.igstAmount + igstInr);
    sacBucket.totalTax = roundCurrency(sacBucket.totalTax + totalTaxInr);
    sacBucket.totalInvoiceValue = roundCurrency(sacBucket.totalInvoiceValue + row.inrEquivalentAmount);
    sacMap.set(sacKey, sacBucket);
  }

  return {
    totalOrders: orders.length,
    localIntra,
    interState,
    exportZeroRated,
    b2b,
    b2c,
    grandTotalTaxableInr: roundCurrency(
      localIntra.taxableValue + interState.taxableValue + exportZeroRated.taxableValueInr
    ),
    grandTotalCgst: localIntra.cgstAmount,
    grandTotalSgst: localIntra.sgstAmount,
    grandTotalIgst: interState.igstAmount,
    grandTotalTax: roundCurrency(localIntra.totalTax + interState.totalTax),
    splitVerified,
    byPlaceOfSupply: [...posMap.values()].sort((a, b) => b.taxableValue - a.taxableValue),
    bySacCode: [...sacMap.values()].sort((a, b) => b.taxableValue - a.taxableValue),
  };
}
