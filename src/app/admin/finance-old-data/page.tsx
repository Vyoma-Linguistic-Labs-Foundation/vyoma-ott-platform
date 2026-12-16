import { Suspense } from 'react';
import Link from 'next/link';
import { requireStaff } from '@/lib/auth';
import { getMasterSalesAuditReport } from '@/lib/financial-ledger';
import AdminPagination from '../components/AdminPagination';
import {
  buildYearMonthCalendarSummary,
  filterMasterSalesOrders,
  getIstMonthKey,
  getIstYearKey,
  normalizeMasterOrderFilters,
  paginateList,
  summarizeFilteredMasterOrders,
  type YearCalendarSummary,
} from '@/lib/order-filters';
import MasterSalesFilterBar from '../orders/MasterSalesFilterBar';
import SyncWpOrdersButton from '../orders/SyncWpOrdersButton';
import { TableSectionSkeleton } from '../components/AdminSkeletons';

export const dynamic = 'force-dynamic';

type OldFinanceSearchParams = {
  view?: string;
  month?: string;
  year?: string;
  fy?: string;
  start?: string;
  end?: string;
  type?: string;
  status?: string;
  method?: string;
  q?: string;
  page?: string;
};

export default async function FinanceOldDataPage({
  searchParams,
}: {
  searchParams: Promise<OldFinanceSearchParams>;
}) {
  await requireStaff('billing');
  const sp = await searchParams;

  return (
    <Suspense
      key={JSON.stringify(sp)}
      fallback={
        <div style={{ fontFamily: 'system-ui, sans-serif' }}>
          <div style={{ marginBottom: '24px' }}>
            <h1 style={{ fontSize: '2rem', fontWeight: 900, margin: 0 }}>
              Finance Old Data (WordPress Archive)
            </h1>
            <p style={{ color: '#888', marginTop: '6px' }}>
              Loading closed WordPress historical reference ledger...
            </p>
          </div>
          <TableSectionSkeleton rows={10} kpiCount={4} />
        </div>
      }
    >
      <FinanceOldDataContent sp={sp} />
    </Suspense>
  );
}

async function FinanceOldDataContent({ sp }: { sp: OldFinanceSearchParams }) {
  const activeFilters = normalizeMasterOrderFilters({
    view: sp.view,
    month: sp.month,
    year: sp.year,
    fy: sp.fy,
    startDate: sp.start,
    endDate: sp.end,
    type: sp.type,
    status: sp.status,
    method: sp.method,
    q: sp.q,
  });

  const { orders: allLegacyOrders } = await getMasterSalesAuditReport({
    scope: 'LEGACY_WP',
  });

  const currentMonthIst = getIstMonthKey(new Date());
  const curYr = Number(currentMonthIst.slice(0, 4));
  const curMo = Number(currentMonthIst.slice(5, 7));
  const lastMonthIst =
    curMo === 1
      ? `${curYr - 1}-12`
      : `${curYr}-${String(curMo - 1).padStart(2, '0')}`;

  const yearSet = new Set<string>();
  const fySet = new Set<string>();
  for (const o of allLegacyOrders) {
    yearSet.add(getIstYearKey(o.createdAt));
    fySet.add(o.financialYear);
  }
  if (yearSet.size === 0) yearSet.add(String(curYr));
  const availableYears = [...yearSet].sort().reverse();
  const availableFys = [...fySet].sort().reverse();

  const calendarByYear: Record<string, YearCalendarSummary> = {};
  for (const y of availableYears) {
    calendarByYear[y] = buildYearMonthCalendarSummary(allLegacyOrders, y);
  }

  const filteredOrders = filterMasterSalesOrders(allLegacyOrders, activeFilters);
  const filteredSummary = summarizeFilteredMasterOrders(filteredOrders);
  const requestedPage = Math.max(1, parseInt(sp.page || '1', 10) || 1);
  const paged = paginateList(filteredOrders, requestedPage, 100);
  const orders = paged.pageItems;

  const qsBase = new URLSearchParams();
  if (activeFilters.view !== 'ALL') qsBase.set('view', activeFilters.view);
  if (activeFilters.month) qsBase.set('month', activeFilters.month);
  if (activeFilters.year) qsBase.set('year', activeFilters.year);
  if (activeFilters.fy !== 'ALL') qsBase.set('fy', activeFilters.fy);
  if (activeFilters.startDate) qsBase.set('start', activeFilters.startDate);
  if (activeFilters.endDate) qsBase.set('end', activeFilters.endDate);
  if (activeFilters.type !== 'ALL') qsBase.set('type', activeFilters.type);
  if (activeFilters.status !== 'ALL') qsBase.set('status', activeFilters.status);
  if (activeFilters.method !== 'ALL') qsBase.set('method', activeFilters.method);
  if (activeFilters.q) qsBase.set('q', activeFilters.q);

  const buildPageHref = (pageNum: number) => {
    const qs = new URLSearchParams(qsBase.toString());
    if (pageNum > 1) qs.set('page', String(pageNum));
    const str = qs.toString();
    return str ? `/admin/finance-old-data?${str}` : '/admin/finance-old-data';
  };

  const exportParams = new URLSearchParams(qsBase.toString());
  exportParams.set('scope', 'LEGACY_WP');
  const exportHref = `/api/admin/orders/export?${exportParams.toString()}`;

  return (
    <div style={{ fontFamily: 'system-ui, sans-serif', paddingBottom: '60px' }}>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'flex-end',
          marginBottom: '20px',
          flexWrap: 'wrap',
          gap: '16px',
        }}
      >
        <div>
          <div
            style={{
              display: 'inline-block',
              padding: '3px 10px',
              borderRadius: '999px',
              background: 'rgba(148, 163, 184, 0.14)',
              border: '1px solid rgba(148, 163, 184, 0.35)',
              color: '#cbd5e1',
              fontSize: '0.72rem',
              fontWeight: 800,
              letterSpacing: '0.5px',
              textTransform: 'uppercase',
              marginBottom: '8px',
            }}
          >
            Closed Legacy Archive • Read-Only Reference
          </div>
          <h1 style={{ fontSize: '2rem', fontWeight: 900, margin: 0 }}>
            Finance Old Data (WordPress Archive)
          </h1>
          <p style={{ color: '#94a3b8', marginTop: '6px', marginBottom: 0 }}>
            Historical WordPress / WooCommerce orders preserved separately for audit reference.
            <span
              style={{
                marginLeft: '10px',
                padding: '2px 8px',
                borderRadius: '999px',
                background: 'rgba(148,163,184,0.15)',
                color: '#cbd5e1',
                fontSize: '0.78rem',
                fontWeight: 700,
              }}
            >
              Showing {paged.startIndex.toLocaleString('en-IN')}–{paged.endIndex.toLocaleString('en-IN')} of{' '}
              {filteredOrders.length.toLocaleString('en-IN')} Filtered (Archive Total:{' '}
              {allLegacyOrders.length.toLocaleString('en-IN')})
            </span>
          </p>
        </div>

        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center' }}>
          <Link
            href="/admin/orders"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              background: 'rgba(70, 211, 105, 0.12)',
              border: '1px solid rgba(70, 211, 105, 0.35)',
              color: '#46d369',
              padding: '10px 16px',
              borderRadius: '8px',
              fontWeight: 800,
              textDecoration: 'none',
              fontSize: '0.85rem',
            }}
          >
            ← Live Master Sales &amp; New Payments
          </Link>
          <SyncWpOrdersButton currentOrderCount={allLegacyOrders.length} variant="button" />
          <a
            href={exportHref}
            download
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              background: '#fff',
              color: '#000',
              padding: '10px 18px',
              borderRadius: '8px',
              fontWeight: 800,
              textDecoration: 'none',
              fontSize: '0.85rem',
            }}
          >
            📥 Export Old Data CSV ({filteredOrders.length.toLocaleString('en-IN')})
          </a>
        </div>
      </div>

      {/* Reference-Only Notice */}
      <div
        style={{
          background: 'rgba(148, 163, 184, 0.08)',
          border: '1px solid rgba(148, 163, 184, 0.25)',
          borderRadius: '12px',
          padding: '14px 18px',
          marginBottom: '18px',
          color: '#cbd5e1',
          fontSize: '0.83rem',
          lineHeight: 1.55,
        }}
      >
        <strong>Reference Notice:</strong> These historical WordPress orders are isolated here so they do not mix with or skew active platform orders, Razorpay payments, GST, or Forex totals. Note that the legacy WooCommerce export stopped at 23 Sep 2026 and stamped ~26,200 bulk-imported records with 6–7 Aug 2026 export dates.
      </div>

      <MasterSalesFilterBar
        basePath="/admin/finance-old-data"
        includeLegacyMethod={true}
        activeFilters={activeFilters}
        calendarByYear={calendarByYear}
        availableYears={availableYears}
        availableFys={availableFys}
        currentMonthIst={currentMonthIst}
        lastMonthIst={lastMonthIst}
      />

      {/* Archived KPI Summary */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
          gap: '12px',
          marginBottom: '18px',
        }}
      >
        <div style={{ background: '#111', border: '1px solid #222', borderRadius: '10px', padding: '14px' }}>
          <div style={{ fontSize: '0.7rem', color: '#888', textTransform: 'uppercase', fontWeight: 700 }}>
            Archived Filtered Total (INR Equiv)
          </div>
          <div style={{ fontSize: '1.25rem', fontWeight: 900, marginTop: '4px', color: '#cbd5e1' }}>
            ₹{filteredSummary.totalInrCollected.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </div>
          <div style={{ fontSize: '0.7rem', color: '#9ca3af', marginTop: '3px' }}>
            Taxable ₹{filteredSummary.totalTaxableInr.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
          </div>
        </div>

        <div style={{ background: '#111', border: '1px solid #222', borderRadius: '10px', padding: '14px' }}>
          <div style={{ fontSize: '0.7rem', color: '#888', textTransform: 'uppercase', fontWeight: 700 }}>
            Archived Orders Count
          </div>
          <div style={{ fontSize: '1.25rem', fontWeight: 900, marginTop: '4px', color: '#38bdf8' }}>
            {filteredSummary.totalOrders.toLocaleString('en-IN')}
          </div>
          <div style={{ fontSize: '0.7rem', color: '#9ca3af', marginTop: '3px' }}>
            Paid {filteredSummary.paidCount.toLocaleString('en-IN')} • Cancelled {filteredSummary.cancelledCount.toLocaleString('en-IN')}
          </div>
        </div>

        <div style={{ background: '#111', border: '1px solid #222', borderRadius: '10px', padding: '14px' }}>
          <div style={{ fontSize: '0.7rem', color: '#888', textTransform: 'uppercase', fontWeight: 700 }}>
            Archived GST Breakup
          </div>
          <div style={{ fontSize: '1.1rem', fontWeight: 900, marginTop: '4px', color: '#94a3b8' }}>
            ₹{(filteredSummary.totalCgst + filteredSummary.totalSgst + filteredSummary.totalIgst).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </div>
          <div style={{ fontSize: '0.7rem', color: '#9ca3af', marginTop: '3px' }}>
            CGST ₹{filteredSummary.totalCgst.toFixed(2)} • SGST ₹{filteredSummary.totalSgst.toFixed(2)} • IGST ₹{filteredSummary.totalIgst.toFixed(2)}
          </div>
        </div>
      </div>

      {/* Read-Only Legacy Orders Table */}
      <div
        style={{
          background: 'var(--card-bg, #111)',
          border: '1px solid rgba(255,255,255,0.1)',
          borderRadius: '12px',
          maxHeight: '72vh',
          overflowX: 'auto',
          overflowY: 'auto',
        }}
      >
        <table style={{ width: '100%', minWidth: '1080px', borderCollapse: 'collapse', textAlign: 'left' }}>
          <thead style={{ position: 'sticky', top: 0, zIndex: 5, background: '#1a1a1a' }}>
            <tr style={{ background: '#1a1a1a', color: '#888', fontSize: '0.72rem', textTransform: 'uppercase' }}>
              <th style={{ padding: '14px' }}>Order / Invoice / WP Date</th>
              <th style={{ padding: '14px' }}>Customer Name / Email</th>
              <th style={{ padding: '14px' }}>Plan / Product Name</th>
              <th style={{ padding: '14px' }}>Taxable &amp; GST</th>
              <th style={{ padding: '14px' }}>Total Collected</th>
              <th style={{ padding: '14px' }}>Status &amp; Source</th>
              <th style={{ padding: '14px' }}>Reference</th>
            </tr>
          </thead>
          <tbody>
            {orders.length === 0 ? (
              <tr>
                <td colSpan={7} style={{ padding: '36px', textAlign: 'center', color: '#666' }}>
                  No archived WordPress orders match this filter.
                </td>
              </tr>
            ) : (
              orders.map((order) => (
                <tr key={`${order.type}-${order.id}`} style={{ borderBottom: '1px solid #1a1a1a' }}>
                  <td style={{ padding: '14px', whiteSpace: 'nowrap' }}>
                    <div style={{ fontWeight: 'bold', fontSize: '0.84rem', fontFamily: 'monospace', color: order.invoiceNumber ? '#fff' : '#f59e0b' }}>
                      {order.invoiceNumber || (order.paymentStatus === 'CANCELLED' ? 'CANCELLED' : `REF-${order.id.slice(-6).toUpperCase()}`)}
                    </div>
                    <div style={{ color: '#9ca3af', fontSize: '0.71rem', fontFamily: 'monospace', marginTop: '2px' }}>
                      {order.razorpayOrderId || order.id}
                    </div>
                    <div style={{ color: '#666', fontSize: '0.7rem', marginTop: '2px' }}>
                      {new Date(order.createdAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}
                    </div>
                  </td>
                  <td style={{ padding: '14px' }}>
                    <div style={{ fontWeight: 'bold', color: '#fff', fontSize: '0.86rem' }}>{order.user?.name || 'WordPress Customer'}</div>
                    <div style={{ color: '#888', fontSize: '0.76rem' }}>{order.user?.email}</div>
                    <div style={{ color: '#6b7280', fontSize: '0.69rem', fontFamily: 'monospace', marginTop: '2px' }}>
                      {order.invoiceType} • {order.placeOfSupplyState}
                    </div>
                  </td>
                  <td style={{ padding: '14px' }}>
                    <div style={{ fontWeight: 700, color: '#e2e8f0', fontSize: '0.84rem' }}>{order.productName}</div>
                    <div style={{ fontSize: '0.68rem', color: '#94a3b8', marginTop: '3px' }}>
                      FY {order.financialYear}
                    </div>
                  </td>
                  <td style={{ padding: '14px', fontSize: '0.76rem', color: '#9ca3af', whiteSpace: 'nowrap' }}>
                    <div>Taxable: ₹{order.taxableValueInr.toFixed(2)}</div>
                    <div style={{ fontSize: '0.7rem', color: '#64748b' }}>
                      CGST ₹{order.cgstAmountInr.toFixed(2)} • SGST ₹{order.sgstAmountInr.toFixed(2)} • IGST ₹{order.igstAmountInr.toFixed(2)}
                    </div>
                  </td>
                  <td style={{ padding: '14px', whiteSpace: 'nowrap' }}>
                    <div style={{ fontWeight: 800, color: '#cbd5e1', fontSize: '0.9rem' }}>
                      ₹{order.inrEquivalentAmount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </div>
                    {order.currency !== 'INR' && (
                      <div style={{ fontSize: '0.7rem', color: '#38bdf8' }}>
                        {order.currency} {order.amountBilledForeign.toFixed(2)} (@ {order.exchangeRateApplied})
                      </div>
                    )}
                  </td>
                  <td style={{ padding: '14px', whiteSpace: 'nowrap' }}>
                    <span
                      style={{
                        display: 'inline-block',
                        padding: '3px 8px',
                        borderRadius: '4px',
                        fontSize: '0.72rem',
                        fontWeight: 800,
                        background: order.paymentStatus === 'CANCELLED' ? 'rgba(239,68,68,0.14)' : 'rgba(70,211,105,0.12)',
                        color: order.paymentStatus === 'CANCELLED' ? '#f87171' : '#46d369',
                      }}
                    >
                      {order.paymentStatus}
                    </span>
                    <div style={{ fontSize: '0.68rem', color: '#64748b', marginTop: '3px', fontFamily: 'monospace' }}>
                      {order.paymentMethod}
                    </div>
                  </td>
                  <td style={{ padding: '14px', whiteSpace: 'nowrap' }}>
                    {order.invoiceNumber ? (
                      <Link
                        href={`/admin/invoices/${order.id}`}
                        style={{
                          padding: '6px 10px',
                          borderRadius: '6px',
                          background: 'rgba(56, 189, 248, 0.12)',
                          border: '1px solid rgba(56, 189, 248, 0.3)',
                          color: '#38bdf8',
                          fontSize: '0.75rem',
                          fontWeight: 700,
                          textDecoration: 'none',
                        }}
                      >
                        View Invoice
                      </Link>
                    ) : (
                      <span style={{ color: '#555', fontSize: '0.75rem' }}>—</span>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <AdminPagination
        currentPage={paged.currentPage}
        totalPages={paged.totalPages}
        totalItems={paged.totalItems}
        startIndex={paged.startIndex}
        endIndex={paged.endIndex}
        itemLabel="archived orders"
        buildPageHref={buildPageHref}
      />
    </div>
  );
}
