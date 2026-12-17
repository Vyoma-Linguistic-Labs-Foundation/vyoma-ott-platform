import type { UnifiedOrderRow } from './financial-ledger.ts';
import { matchesFinanceSearch } from './finance-search.mjs';

export { matchesFinanceSearch };

function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export type OrderPeriodView = 'ALL' | 'MONTH' | 'YEAR' | 'FY' | 'RANGE';

export interface MasterOrderFilterInput {
  view?: string | null;
  month?: string | null; // YYYY-MM (IST)
  year?: string | null; // YYYY (IST)
  fy?: string | null; // e.g. 25-26, 26-27
  startDate?: string | null; // YYYY-MM-DD (IST)
  endDate?: string | null; // YYYY-MM-DD (IST)
  type?: string | null;
  status?: string | null;
  method?: string | null;
  q?: string | null;
}

export interface MonthCalendarCell {
  monthKey: string; // YYYY-MM
  monthIndex: number; // 1..12
  shortLabel: string; // Jan..Dec
  fullLabel: string; // January..December
  totalOrders: number;
  paidOrders: number;
  cancelledOrders: number;
  inrCollected: number;
}

export interface YearCalendarSummary {
  year: string;
  totalOrders: number;
  paidOrders: number;
  inrCollected: number;
  months: MonthCalendarCell[];
}

const MONTH_NAMES = [
  { short: 'Jan', full: 'January' },
  { short: 'Feb', full: 'February' },
  { short: 'Mar', full: 'March' },
  { short: 'Apr', full: 'April' },
  { short: 'May', full: 'May' },
  { short: 'Jun', full: 'June' },
  { short: 'Jul', full: 'July' },
  { short: 'Aug', full: 'August' },
  { short: 'Sep', full: 'September' },
  { short: 'Oct', full: 'October' },
  { short: 'Nov', full: 'November' },
  { short: 'Dec', full: 'December' },
];

export function getIstDateKey(date: Date | string): string {
  return new Date(date).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
}

export function getIstMonthKey(date: Date | string): string {
  return getIstDateKey(date).slice(0, 7);
}

export function getIstYearKey(date: Date | string): string {
  return getIstDateKey(date).slice(0, 4);
}

export function normalizeMasterOrderFilters(input?: MasterOrderFilterInput) {
  const month = /^\d{4}-\d{2}$/.test((input?.month || '').trim()) ? input!.month!.trim() : '';
  const year = /^\d{4}$/.test((input?.year || '').trim()) ? input!.year!.trim() : '';
  const fy = (input?.fy || '').trim().toUpperCase();
  const startDate = /^\d{4}-\d{2}-\d{2}$/.test((input?.startDate || '').trim())
    ? input!.startDate!.trim()
    : '';
  const endDate = /^\d{4}-\d{2}-\d{2}$/.test((input?.endDate || '').trim())
    ? input!.endDate!.trim()
    : '';
  const type = (input?.type || 'ALL').trim().toUpperCase();
  const status = (input?.status || 'ALL').trim().toUpperCase();
  const method = (input?.method || 'ALL').trim().toUpperCase();
  const q = (input?.q || '').trim().toLowerCase();

  let view: OrderPeriodView = 'ALL';
  const rawView = (input?.view || '').trim().toUpperCase();
  if (rawView === 'MONTH' || rawView === 'YEAR' || rawView === 'FY' || rawView === 'RANGE' || rawView === 'ALL') {
    view = rawView;
  } else if (month) {
    view = 'MONTH';
  } else if (startDate || endDate) {
    view = 'RANGE';
  } else if (fy && fy !== 'ALL') {
    view = 'FY';
  } else if (year) {
    view = 'YEAR';
  }

  return { view, month, year, fy: fy || 'ALL', startDate, endDate, type, status, method, q };
}

export function filterMasterSalesOrders(
  orders: UnifiedOrderRow[],
  input?: MasterOrderFilterInput
): UnifiedOrderRow[] {
  const f = normalizeMasterOrderFilters(input);

  return orders.filter((row) => {
    if (f.view === 'MONTH' && f.month) {
      if (getIstMonthKey(row.createdAt) !== f.month) return false;
    } else if (f.view === 'YEAR' && f.year) {
      if (getIstYearKey(row.createdAt) !== f.year) return false;
    } else if (f.view === 'FY' && f.fy !== 'ALL') {
      if (row.financialYear.toUpperCase() !== f.fy) return false;
    } else if (f.view === 'RANGE') {
      const dateKey = getIstDateKey(row.createdAt);
      if (f.startDate && dateKey < f.startDate) return false;
      if (f.endDate && dateKey > f.endDate) return false;
    }

    if (f.type !== 'ALL' && row.type !== f.type) return false;
    if (f.status !== 'ALL' && row.paymentStatus !== f.status) return false;
    if (f.method !== 'ALL' && row.paymentMethod.toUpperCase() !== f.method) return false;

    if (f.q) {
      const matched = matchesFinanceSearch(
        [
          row.id,
          row.invoiceNumber || (row.paymentStatus === 'CANCELLED' ? 'CANCELLED NO INVOICE' : ''),
          row.invoiceType,
          row.type,
          row.financialYear,
          row.razorpayOrderId,
          row.razorpayPaymentId,
          row.productName,
          row.user?.name,
          row.user?.email,
          row.customerId,
          row.customerGstin,
          row.placeOfSupply,
          row.placeOfSupplyState,
          row.locationDisplay,
          row.billingState,
          row.stateCode,
          row.customerCountry,
          row.currency,
          row.paymentStatus,
          row.paymentMethod,
          row.hsnCode,
          row.billingAddress,
          row.fxSource,
          row.taxCountryApplied,
          row.amount.toFixed(2),
          row.inrEquivalentAmount.toFixed(2),
          row.isOverseas ? 'export overseas zero-rated' : row.isIntraState ? 'intra cgst sgst' : 'inter igst',
        ],
        f.q
      );
      if (!matched) return false;
    }

    return true;
  });
}

export function buildYearMonthCalendarSummary(
  orders: UnifiedOrderRow[],
  targetYear: string
): YearCalendarSummary {
  const year = /^\d{4}$/.test(targetYear) ? targetYear : getIstYearKey(new Date());
  const months: MonthCalendarCell[] = MONTH_NAMES.map((m, idx) => {
    const mm = String(idx + 1).padStart(2, '0');
    return {
      monthKey: `${year}-${mm}`,
      monthIndex: idx + 1,
      shortLabel: m.short,
      fullLabel: m.full,
      totalOrders: 0,
      paidOrders: 0,
      cancelledOrders: 0,
      inrCollected: 0,
    };
  });

  let totalOrders = 0;
  let paidOrders = 0;
  let inrCollected = 0;

  for (const row of orders) {
    const dateKey = getIstDateKey(row.createdAt);
    if (dateKey.slice(0, 4) !== year) continue;
    const monthNum = Number(dateKey.slice(5, 7));
    if (!Number.isInteger(monthNum) || monthNum < 1 || monthNum > 12) continue;

    const bucket = months[monthNum - 1];
    bucket.totalOrders += 1;
    totalOrders += 1;

    if (row.paymentStatus === 'CANCELLED') {
      bucket.cancelledOrders += 1;
    } else {
      bucket.paidOrders += 1;
      paidOrders += 1;
      bucket.inrCollected = round2(bucket.inrCollected + row.inrEquivalentAmount);
      inrCollected = round2(inrCollected + row.inrEquivalentAmount);
    }
  }

  return {
    year,
    totalOrders,
    paidOrders,
    inrCollected,
    months,
  };
}

export function summarizeFilteredMasterOrders(orders: UnifiedOrderRow[]) {
  let totalInrCollected = 0;
  let totalTaxableInr = 0;
  let totalCgst = 0;
  let totalSgst = 0;
  let totalIgst = 0;
  let paidCount = 0;
  let refundedCount = 0;
  let cancelledCount = 0;
  let balancedCount = 0;
  let unbalancedCount = 0;

  for (const o of orders) {
    if (o.taxEquationBalanced) balancedCount += 1;
    else unbalancedCount += 1;

    if (o.paymentStatus === 'CANCELLED') {
      cancelledCount += 1;
      continue;
    }
    if (o.paymentStatus === 'REFUNDED' || o.paymentStatus === 'PARTIAL_REFUND') {
      refundedCount += 1;
    } else if (o.paymentStatus === 'PAID') {
      paidCount += 1;
    }

    totalInrCollected = round2(totalInrCollected + o.inrEquivalentAmount);
    totalTaxableInr = round2(totalTaxableInr + o.taxableValueInr);
    totalCgst = round2(totalCgst + o.cgstAmount);
    totalSgst = round2(totalSgst + o.sgstAmount);
    totalIgst = round2(totalIgst + o.igstAmount);
  }

  return {
    totalOrders: orders.length,
    paidCount,
    refundedCount,
    cancelledCount,
    totalInrCollected,
    totalTaxableInr,
    totalCgst,
    totalSgst,
    totalIgst,
    balancedCount,
    unbalancedCount,
  };
}

export function paginateList<T>(
  items: T[],
  requestedPage: number = 1,
  pageSize: number = 100
): {
  pageItems: T[];
  currentPage: number;
  totalPages: number;
  totalItems: number;
  startIndex: number;
  endIndex: number;
} {
  const safeSize = Math.max(1, pageSize);
  const totalItems = items.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / safeSize));
  const currentPage = Math.max(1, Math.min(Number.isFinite(requestedPage) ? requestedPage : 1, totalPages));
  const start = (currentPage - 1) * safeSize;
  const end = Math.min(start + safeSize, totalItems);
  return {
    pageItems: items.slice(start, end),
    currentPage,
    totalPages,
    totalItems,
    startIndex: totalItems === 0 ? 0 : start + 1,
    endIndex: end,
  };
}
