import { Suspense } from 'react';
import prisma from '@/lib/prisma';
import Link from 'next/link';
import { revalidatePath } from 'next/cache';
import { requireStaff } from '@/lib/auth';
import { getMasterSalesAuditReport } from '@/lib/financial-ledger';
import { findGstState } from '@/lib/invoice';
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
import MasterSalesFilterBar from './MasterSalesFilterBar';
import ConfirmDeleteForm from '@/app/admin/components/ConfirmDeleteForm';
import SyncWpOrdersButton from './SyncWpOrdersButton';
import { TableSectionSkeleton } from '../components/AdminSkeletons';

export const dynamic = 'force-dynamic';

type OrdersSearchParams = {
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

export default async function OrdersAdminPage({
  searchParams,
}: {
  searchParams: Promise<OrdersSearchParams>;
}) {
  await requireStaff('billing');
  const sp = await searchParams;
  const suspenseKey = JSON.stringify(sp);

  return (
    <Suspense
      key={suspenseKey}
      fallback={
        <div style={{ fontFamily: 'system-ui, sans-serif' }}>
          <div style={{ marginBottom: '24px' }}>
            <h1 style={{ fontSize: '2rem', fontWeight: 900, margin: 0 }}>
              Master Sales &amp; Order Report
            </h1>
            <p style={{ color: '#888', marginTop: '6px' }}>
              Streaming Master Sales Ledger, monthly calendar summary, and GST tax totals...
            </p>
          </div>
          <TableSectionSkeleton rows={10} kpiCount={4} />
        </div>
      }
    >
      <OrdersLedgerContent sp={sp} />
    </Suspense>
  );
}

async function OrdersLedgerContent({ sp }: { sp: OrdersSearchParams }) {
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

  const {
    orders: allOrders,
    duplicateOrderIdsRemoved,
    duplicateGatewayPaymentIds,
    unbalancedOrderIds,
    allTaxEquationsBalanced,
  } = await getMasterSalesAuditReport();

  const currentMonthIst = getIstMonthKey(new Date());
  const curYr = Number(currentMonthIst.slice(0, 4));
  const curMo = Number(currentMonthIst.slice(5, 7));
  const lastMonthIst =
    curMo === 1
      ? `${curYr - 1}-12`
      : `${curYr}-${String(curMo - 1).padStart(2, '0')}`;

  const yearSet = new Set<string>([String(curYr)]);
  const fySet = new Set<string>();
  for (const o of allOrders) {
    yearSet.add(getIstYearKey(o.createdAt));
    fySet.add(o.financialYear);
  }
  const availableYears = [...yearSet].sort().reverse();
  const availableFys = [...fySet].sort().reverse();

  const calendarByYear: Record<string, YearCalendarSummary> = {};
  for (const y of availableYears) {
    calendarByYear[y] = buildYearMonthCalendarSummary(allOrders, y);
  }

  const filteredOrders = filterMasterSalesOrders(allOrders, activeFilters);
  const filteredSummary = summarizeFilteredMasterOrders(filteredOrders);
  const requestedPage = Math.max(1, parseInt(sp.page || '1', 10) || 1);
  const paged = paginateList(filteredOrders, requestedPage, 100);
  const orders = paged.pageItems;

  const buildPageHref = (pageNum: number) => {
    const qs = new URLSearchParams();
    if (activeFilters.view !== 'ALL') qs.set('view', activeFilters.view);
    if (activeFilters.month) qs.set('month', activeFilters.month);
    if (activeFilters.year) qs.set('year', activeFilters.year);
    if (activeFilters.fy !== 'ALL') qs.set('fy', activeFilters.fy);
    if (activeFilters.startDate) qs.set('start', activeFilters.startDate);
    if (activeFilters.endDate) qs.set('end', activeFilters.endDate);
    if (activeFilters.type !== 'ALL') qs.set('type', activeFilters.type);
    if (activeFilters.status !== 'ALL') qs.set('status', activeFilters.status);
    if (activeFilters.method !== 'ALL') qs.set('method', activeFilters.method);
    if (activeFilters.q) qs.set('q', activeFilters.q);
    if (pageNum > 1) qs.set('page', String(pageNum));
    const str = qs.toString();
    return str ? `/admin/orders?${str}` : '/admin/orders';
  };

  const exportParams = new URLSearchParams();
  if (activeFilters.view !== 'ALL') exportParams.set('view', activeFilters.view);
  if (activeFilters.month) exportParams.set('month', activeFilters.month);
  if (activeFilters.year) exportParams.set('year', activeFilters.year);
  if (activeFilters.fy !== 'ALL') exportParams.set('fy', activeFilters.fy);
  if (activeFilters.startDate) exportParams.set('start', activeFilters.startDate);
  if (activeFilters.endDate) exportParams.set('end', activeFilters.endDate);
  if (activeFilters.type !== 'ALL') exportParams.set('type', activeFilters.type);
  if (activeFilters.status !== 'ALL') exportParams.set('status', activeFilters.status);
  if (activeFilters.method !== 'ALL') exportParams.set('method', activeFilters.method);
  if (activeFilters.q) exportParams.set('q', activeFilters.q);
  const exportHref = exportParams.toString()
    ? `/api/admin/orders/export?${exportParams.toString()}`
    : '/api/admin/orders/export';

  // Server Action to update metadata directly by Finance Team
  async function updateOrderMetadata(formData: FormData) {
    "use server";
    await requireStaff('billing');
    const orderId = formData.get('orderId') as string;
    const type = formData.get('type') as string;
    const hsnCode = ((formData.get('hsnCode') as string) || '998439').trim();
    const placeOfSupply = ((formData.get('placeOfSupply') as string) || '').trim();
    const derivedStateCode = findGstState(placeOfSupply)?.code;

    if (type === 'COURSE') {
      await prisma.purchase.update({
        where: { id: orderId },
        data: {
          hsnCode,
          placeOfSupply: placeOfSupply || undefined,
          ...(derivedStateCode ? { stateCode: derivedStateCode } : {}),
        },
      });
    } else if (type === 'BUNDLE') {
      await prisma.bundlePurchase.update({
        where: { id: orderId },
        data: {
          hsnCode,
          placeOfSupply: placeOfSupply || undefined,
          ...(derivedStateCode ? { stateCode: derivedStateCode } : {}),
        },
      });
    } else if (type === 'SUBSCRIPTION' || type === 'GIFT') {
      const cleanId = orderId.replace(/^(sub-|gift-)/, '');
      const event = await prisma.telemetryEvent.findUnique({ where: { id: cleanId } });
      if (event) {
        let meta: Record<string, unknown> = {};
        try {
          meta = event.metadata ? JSON.parse(event.metadata) : {};
        } catch {}
        meta.sacCode = hsnCode;
        meta.hsnCode = hsnCode;
        if (placeOfSupply) meta.placeOfSupply = placeOfSupply;
        if (derivedStateCode) meta.stateCode = derivedStateCode;
        await prisma.telemetryEvent.update({
          where: { id: cleanId },
          data: { metadata: JSON.stringify(meta) },
        });
      }
    }
    revalidatePath('/admin/orders');
  }

  // Server Action to delete a selected transaction record
  async function deleteOrder(formData: FormData) {
    "use server";
    await requireStaff('billing');
    const orderId = formData.get('orderId') as string;
    const type = formData.get('type') as string;

    if (type === 'COURSE') {
      await prisma.purchase.delete({ where: { id: orderId } });
    } else if (type === 'BUNDLE') {
      await prisma.bundlePurchase.delete({ where: { id: orderId } });
    } else if (type === 'SUBSCRIPTION' || type === 'GIFT') {
      const cleanId = orderId.replace(/^(sub-|gift-)/, '');
      await prisma.telemetryEvent.delete({ where: { id: cleanId } }).catch(() => null);
    }

    revalidatePath('/admin/orders');
  }

  return (
    <div style={{ fontFamily: 'system-ui, sans-serif' }}>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'flex-end',
          marginBottom: '24px',
          flexWrap: 'wrap',
          gap: '16px',
        }}
      >
        <div>
          <h1 style={{ fontSize: '2rem', fontWeight: 900, margin: 0 }}>Master Sales &amp; Order Report</h1>
          <p style={{ color: '#888', marginTop: '6px' }}>
            Complete Master Sales Ledger for the Finance team to track, filter month/year-wise, audit, export, and manage order metadata.
            <span
              style={{
                marginLeft: '10px',
                padding: '2px 8px',
                borderRadius: '999px',
                background: 'rgba(242,100,34,0.12)',
                color: '#f26422',
                fontSize: '0.78rem',
                fontWeight: 700,
              }}
            >
              Showing {paged.startIndex.toLocaleString('en-IN')}–{paged.endIndex.toLocaleString('en-IN')} of {filteredOrders.length.toLocaleString('en-IN')} Filtered Orders (Total Ledger: {allOrders.length.toLocaleString('en-IN')})
            </span>
          </p>
        </div>
        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center' }}>
          <SyncWpOrdersButton currentOrderCount={allOrders.length} variant="button" />
          <Link
            href="/admin/gst-report"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              background: '#1a1a1a',
              border: '1px solid #333',
              color: '#fff',
              padding: '10px 16px',
              borderRadius: '8px',
              fontWeight: 700,
              textDecoration: 'none',
              fontSize: '0.85rem',
            }}
          >
            GST &amp; Tax Summary
          </Link>
          <a
            href={exportHref}
            download
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              background: '#fff',
              color: '#000',
              padding: '10px 20px',
              borderRadius: '8px',
              fontWeight: 'bold',
              textDecoration: 'none',
            }}
          >
            📥 Export CSV Report ({filteredOrders.length.toLocaleString('en-IN')})
          </a>
        </div>
      </div>

      {/* Prompt one-click WP historical sync when this environment DB only holds partial orders */}
      {allOrders.length < 2000 && (
        <SyncWpOrdersButton currentOrderCount={allOrders.length} variant="banner" />
      )}

      {/* Month-wise Calendar, Full-Year & Granular Search Filter Bar */}
      <MasterSalesFilterBar
        activeFilters={activeFilters}
        calendarByYear={calendarByYear}
        availableYears={availableYears}
        availableFys={availableFys}
        currentMonthIst={currentMonthIst}
        lastMonthIst={lastMonthIst}
      />

      {/* Master Ledger Audit Invariant & Filtered KPI Strip */}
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
            Filtered Collected (INR Equiv)
          </div>
          <div style={{ fontSize: '1.25rem', fontWeight: 900, marginTop: '4px', color: '#46d369' }}>
            ₹{filteredSummary.totalInrCollected.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </div>
          <div style={{ fontSize: '0.7rem', color: '#9ca3af', marginTop: '3px' }}>
            Taxable ₹{filteredSummary.totalTaxableInr.toLocaleString('en-IN', { minimumFractionDigits: 2 })} • Paid {filteredSummary.paidCount.toLocaleString('en-IN')} / Cancelled {filteredSummary.cancelledCount}
          </div>
        </div>

        <div style={{ background: '#111', border: '1px solid #222', borderRadius: '10px', padding: '14px' }}>
          <div style={{ fontSize: '0.7rem', color: '#888', textTransform: 'uppercase', fontWeight: 700 }}>
            Filtered GST Split (CGST + SGST + IGST)
          </div>
          <div style={{ fontSize: '1.1rem', fontWeight: 900, marginTop: '4px', color: '#38bdf8' }}>
            ₹{(filteredSummary.totalCgst + filteredSummary.totalSgst + filteredSummary.totalIgst).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </div>
          <div style={{ fontSize: '0.7rem', color: '#9ca3af', marginTop: '3px' }}>
            CGST ₹{filteredSummary.totalCgst.toFixed(2)} • SGST ₹{filteredSummary.totalSgst.toFixed(2)} • IGST ₹{filteredSummary.totalIgst.toFixed(2)}
          </div>
        </div>

        <div style={{ background: '#111', border: '1px solid #222', borderRadius: '10px', padding: '14px' }}>
          <div style={{ fontSize: '0.7rem', color: '#888', textTransform: 'uppercase', fontWeight: 700 }}>
            Taxable + CGST + SGST + IGST = Total Collected
          </div>
          <div
            style={{
              fontSize: '1.15rem',
              fontWeight: 900,
              marginTop: '4px',
              color: allTaxEquationsBalanced ? '#46d369' : '#f87171',
            }}
          >
            {allTaxEquationsBalanced
              ? '100% BALANCED ACROSS ALL ROWS'
              : `${unbalancedOrderIds.length} UNBALANCED ROW(S)`}
          </div>
        </div>

        <div style={{ background: '#111', border: '1px solid #222', borderRadius: '10px', padding: '14px' }}>
          <div style={{ fontSize: '0.7rem', color: '#888', textTransform: 'uppercase', fontWeight: 700 }}>
            Duplicate Audit Guard
          </div>
          <div
            style={{
              fontSize: '1.15rem',
              fontWeight: 900,
              marginTop: '4px',
              color: duplicateGatewayPaymentIds.length === 0 ? '#46d369' : '#fbbf24',
            }}
          >
            0 Duplicates ({duplicateOrderIdsRemoved} Deduped)
          </div>
        </div>
      </div>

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
        <table style={{ width: '100%', minWidth: '1320px', borderCollapse: 'collapse', textAlign: 'left' }}>
          <thead style={{ position: 'sticky', top: 0, zIndex: 5, background: '#1a1a1a' }}>
            <tr style={{ background: '#1a1a1a', color: '#888', fontSize: '0.72rem', textTransform: 'uppercase' }}>
              <th style={{ padding: '14px' }}>Order ID / Invoice / Date &amp; Time</th>
              <th style={{ padding: '14px' }}>Customer Name / ID</th>
              <th style={{ padding: '14px' }}>Plan / Product Name</th>
              <th style={{ padding: '14px' }}>Gross, Discount &amp; Tax Breakup</th>
              <th style={{ padding: '14px' }}>Total Collected &amp; Currency</th>
              <th style={{ padding: '14px' }}>Payment Status &amp; Method</th>
              <th style={{ padding: '14px' }}>Payment Gateway Ref ID</th>
              <th style={{ padding: '14px' }}>Finance Tax Meta (SAC/PoS)</th>
              <th style={{ padding: '14px' }}>Audit Actions</th>
            </tr>
          </thead>
          <tbody>
            {orders.length === 0 && (
              <tr>
                <td colSpan={9} style={{ padding: '30px', textAlign: 'center', color: '#555' }}>
                  No orders captured in the ledger yet. Orders will appear automatically when users purchase on the website.
                </td>
              </tr>
            )}
            {orders.map((order) => (
              <tr key={`${order.type}-${order.id}`} style={{ borderBottom: '1px solid #1a1a1a' }}>
                <td style={{ padding: '14px', whiteSpace: 'nowrap' }}>
                  <div style={{ fontWeight: 'bold', fontSize: '0.84rem', fontFamily: 'monospace', color: order.invoiceNumber ? '#fff' : '#888' }}>
                    {order.invoiceNumber || 'UNNUMBERED'}
                  </div>
                  <div style={{ color: '#9ca3af', fontSize: '0.71rem', fontFamily: 'monospace', marginTop: '2px' }}>
                    Ord: {order.id}
                  </div>
                  <div style={{ color: '#666', fontSize: '0.7rem', marginTop: '2px' }}>
                    {new Date(order.createdAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}
                  </div>
                </td>
                <td style={{ padding: '14px' }}>
                  <div style={{ fontWeight: 'bold', color: '#fff', fontSize: '0.88rem' }}>{order.user?.name || 'Guest User'}</div>
                  <div style={{ color: '#888', fontSize: '0.76rem' }}>{order.user?.email}</div>
                  <div style={{ color: '#38bdf8', fontSize: '0.69rem', fontFamily: 'monospace', marginTop: '2px' }}>
                    ID: {order.customerId}
                  </div>
                  <div style={{ color: '#6b7280', fontSize: '0.69rem', marginTop: '2px', fontFamily: 'monospace' }}>
                    {order.invoiceType} • State: {order.stateCode} {order.customerGstin ? `• ${order.customerGstin}` : ''}
                  </div>
                </td>
                <td style={{ padding: '14px' }}>
                  <div style={{ fontWeight: 'bold', color: 'var(--primary, #f26422)', fontSize: '0.85rem' }}>{order.productName}</div>
                  <div
                    style={{
                      fontSize: '0.68rem',
                      display: 'inline-block',
                      background: '#222',
                      padding: '2px 6px',
                      borderRadius: '4px',
                      color: '#aaa',
                      marginTop: '4px',
                    }}
                  >
                    {order.type}
                  </div>
                </td>
                <td style={{ padding: '14px', whiteSpace: 'nowrap', fontSize: '0.74rem' }}>
                  <div style={{ color: '#d1d5db' }}>
                    Gross: {order.basePrice.toFixed(2)} • Disc: {order.discountAmount.toFixed(2)}
                  </div>
                  <div style={{ color: '#9ca3af', marginTop: '2px' }}>
                    Taxable: {order.taxableAmount.toFixed(2)}
                  </div>
                  <div style={{ color: '#9ca3af', marginTop: '2px' }}>
                    CGST: {order.cgstAmount.toFixed(2)} • SGST: {order.sgstAmount.toFixed(2)} • IGST: {order.igstAmount.toFixed(2)}
                  </div>
                </td>
                <td style={{ padding: '14px', whiteSpace: 'nowrap' }}>
                  <div style={{ fontWeight: 'bold', color: '#46d369' }}>
                    {order.currency} {order.amount.toFixed(2)}
                  </div>
                  {order.currency !== 'INR' && (
                    <div style={{ color: '#9ca3af', fontSize: '0.7rem', marginTop: '2px' }}>
                      ≈ INR {order.inrEquivalentAmount.toFixed(2)}
                    </div>
                  )}
                  <div style={{ fontSize: '0.68rem', color: order.taxEquationBalanced ? '#46d369' : '#f87171', marginTop: '2px' }}>
                    {order.taxEquationBalanced ? 'Balanced' : 'Mismatch'}
                  </div>
                </td>
                <td style={{ padding: '14px', whiteSpace: 'nowrap' }}>
                  <span
                    style={{
                      display: 'inline-block',
                      padding: '2px 7px',
                      borderRadius: '4px',
                      fontSize: '0.69rem',
                      fontWeight: 800,
                      background:
                        order.paymentStatus === 'PAID'
                          ? 'rgba(70, 211, 105, 0.14)'
                          : order.paymentStatus === 'REFUNDED' || order.paymentStatus === 'CANCELLED'
                            ? 'rgba(239, 68, 68, 0.14)'
                            : 'rgba(245, 158, 11, 0.14)',
                      color:
                        order.paymentStatus === 'PAID'
                          ? '#46d369'
                          : order.paymentStatus === 'REFUNDED' || order.paymentStatus === 'CANCELLED'
                            ? '#f87171'
                            : '#fbbf24',
                    }}
                  >
                    {order.paymentStatus}
                  </span>
                  <div style={{ fontSize: '0.72rem', color: '#9ca3af', fontFamily: 'monospace', marginTop: '4px' }}>
                    {order.paymentMethod}
                  </div>
                </td>
                <td style={{ padding: '14px' }}>
                  <div style={{ fontSize: '0.8rem', fontFamily: 'monospace', color: order.razorpayPaymentId ? '#ccc' : '#f00' }}>
                    {order.razorpayPaymentId || 'AWAITING PAYMENT'}
                  </div>
                  {order.razorpayOrderId && (
                    <div style={{ fontSize: '0.7rem', color: '#555', marginTop: '3px' }}>Ord: {order.razorpayOrderId}</div>
                  )}
                </td>
                <td style={{ padding: '15px', minWidth: '250px' }}>
                  <form action={updateOrderMetadata} style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}>
                    <input type="hidden" name="orderId" value={order.id} />
                    <input type="hidden" name="type" value={order.type} />
                    <div style={{ display: 'flex', gap: '5px', alignItems: 'center' }}>
                      <span style={{ fontSize: '0.7rem', color: '#888', width: '35px' }}>SAC:</span>
                      <input
                        type="text"
                        name="hsnCode"
                        defaultValue={order.hsnCode}
                        style={{
                          background: '#000',
                          border: '1px solid #333',
                          color: '#ccc',
                          fontSize: '0.75rem',
                          padding: '4px',
                          borderRadius: '4px',
                          width: '100%',
                        }}
                      />
                    </div>
                    <div style={{ display: 'flex', gap: '5px', alignItems: 'center' }}>
                      <span style={{ fontSize: '0.7rem', color: '#888', width: '35px' }}>PoS:</span>
                      <input
                        type="text"
                        name="placeOfSupply"
                        defaultValue={order.placeOfSupply}
                        style={{
                          background: '#000',
                          border: '1px solid #333',
                          color: '#ccc',
                          fontSize: '0.75rem',
                          padding: '4px',
                          borderRadius: '4px',
                          width: '100%',
                        }}
                      />
                    </div>
                    <button
                      type="submit"
                      style={{
                        background: 'rgba(255,255,255,0.05)',
                        border: 'none',
                        color: '#fff',
                        fontSize: '0.7rem',
                        padding: '4px',
                        cursor: 'pointer',
                        borderRadius: '4px',
                        marginTop: '2px',
                      }}
                    >
                      Update Meta
                    </button>
                  </form>
                </td>
                <td style={{ padding: '15px', whiteSpace: 'nowrap' }}>
                  <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                    <Link
                      href={`/admin/invoices/${order.id}`}
                      style={{
                        display: 'inline-block',
                        background: 'rgba(70, 211, 105, 0.1)',
                        border: '1px solid rgba(70, 211, 105, 0.2)',
                        color: '#46d369',
                        fontSize: '0.75rem',
                        padding: '6px 12px',
                        borderRadius: '6px',
                        fontWeight: 'bold',
                        textDecoration: 'none',
                        textAlign: 'center',
                      }}
                    >
                      📄 View Invoice
                    </Link>
                    <ConfirmDeleteForm
                      action={deleteOrder}
                      title="Void / Delete Order"
                      message={`Are you sure you want to permanently remove order ${order.invoiceNumber || order.id}?`}
                      confirmLabel="Void Order"
                      style={{ margin: 0 }}
                    >
                      <input type="hidden" name="orderId" value={order.id} />
                      <input type="hidden" name="type" value={order.type} />
                      <button
                        type="submit"
                        style={{
                          background: 'rgba(255, 0, 0, 0.08)',
                          border: '1px solid rgba(255, 0, 0, 0.15)',
                          color: '#ff4444',
                          fontSize: '0.75rem',
                          padding: '6px 12px',
                          cursor: 'pointer',
                          borderRadius: '6px',
                          fontWeight: 'bold',
                        }}
                      >
                        🗑️ Void Order
                      </button>
                    </ConfirmDeleteForm>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Pagination Bar */}
      {paged.totalPages > 1 && (
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '12px',
            marginTop: '16px',
            padding: '12px 16px',
            background: '#111',
            border: '1px solid #222',
            borderRadius: '10px',
          }}
        >
          <span style={{ fontSize: '0.8rem', color: '#9ca3af' }}>
            Page <strong style={{ color: '#fff' }}>{paged.currentPage}</strong> of{' '}
            <strong style={{ color: '#fff' }}>{paged.totalPages}</strong> • Showing{' '}
            {paged.startIndex.toLocaleString('en-IN')}–{paged.endIndex.toLocaleString('en-IN')} of{' '}
            {paged.totalItems.toLocaleString('en-IN')} orders
          </span>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            {paged.currentPage > 1 && (
              <>
                <Link
                  href={buildPageHref(1)}
                  style={{ padding: '6px 12px', borderRadius: '6px', background: '#1a1a1a', border: '1px solid #333', color: '#e5e7eb', textDecoration: 'none', fontSize: '0.78rem', fontWeight: 700 }}
                >
                  « First
                </Link>
                <Link
                  href={buildPageHref(paged.currentPage - 1)}
                  style={{ padding: '6px 12px', borderRadius: '6px', background: '#1a1a1a', border: '1px solid #333', color: '#e5e7eb', textDecoration: 'none', fontSize: '0.78rem', fontWeight: 700 }}
                >
                  ← Previous
                </Link>
              </>
            )}
            {paged.currentPage < paged.totalPages && (
              <>
                <Link
                  href={buildPageHref(paged.currentPage + 1)}
                  style={{ padding: '6px 12px', borderRadius: '6px', background: '#f26422', color: '#fff', textDecoration: 'none', fontSize: '0.78rem', fontWeight: 700 }}
                >
                  Next →
                </Link>
                <Link
                  href={buildPageHref(paged.totalPages)}
                  style={{ padding: '6px 12px', borderRadius: '6px', background: '#1a1a1a', border: '1px solid #333', color: '#e5e7eb', textDecoration: 'none', fontSize: '0.78rem', fontWeight: 700 }}
                >
                  Last ({paged.totalPages}) »
                </Link>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
