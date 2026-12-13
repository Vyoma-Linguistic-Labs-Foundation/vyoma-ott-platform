import { Suspense } from 'react';
import Link from 'next/link';
import { requireStaff } from '@/lib/auth';
import { getSubscriptionLifecycleReport } from '@/lib/subscription-lifecycle-loader';
import { filterLifecycleRows } from '@/lib/subscription-lifecycle';
import { paginateList } from '@/lib/order-filters';
import { TableSectionSkeleton } from '../components/AdminSkeletons';

export const dynamic = 'force-dynamic';

export default async function AdminSubscriptionLifecyclePage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; changeType?: string; autoRenew?: string; page?: string }>;
}) {
  await requireStaff('billing');
  const sp = await searchParams;
  const status = (sp.status || 'ALL').trim();
  const changeType = (sp.changeType || 'ALL').trim();
  const autoRenew = (sp.autoRenew || 'ALL').trim();
  const requestedPage = Math.max(1, parseInt(sp.page || '1', 10) || 1);

  const exportParams = new URLSearchParams();
  if (status) exportParams.set('status', status);
  if (changeType) exportParams.set('changeType', changeType);
  if (autoRenew) exportParams.set('autoRenew', autoRenew);

  return (
    <div style={{ fontFamily: 'system-ui, sans-serif', color: '#fff', paddingBottom: '60px' }}>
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
          <h1 style={{ fontSize: '2rem', fontWeight: 900, margin: 0 }}>
            Subscription Lifecycle Report
          </h1>
          <p style={{ color: '#888', marginTop: '6px', marginBottom: 0 }}>
            End-to-end subscription mandates, cycle dates, auto-renew status, prorated upgrades/downgrades, and 1:1 Master Sales Report matching.
          </p>
        </div>

        <a
          href={`/api/admin/subscription-lifecycle/export?${exportParams.toString()}`}
          download
          style={{
            background: '#fff',
            color: '#000',
            padding: '10px 18px',
            borderRadius: '8px',
            fontWeight: 800,
            textDecoration: 'none',
            fontSize: '0.85rem',
          }}
        >
          Export Lifecycle CSV
        </a>
      </div>

      <Suspense
        key={`${status}|${changeType}|${autoRenew}|${requestedPage}`}
        fallback={<TableSectionSkeleton rows={8} kpiCount={3} />}
      >
        <LifecycleReportContent
          status={status}
          changeType={changeType}
          autoRenew={autoRenew}
          requestedPage={requestedPage}
        />
      </Suspense>
    </div>
  );
}

async function LifecycleReportContent({
  status,
  changeType,
  autoRenew,
  requestedPage,
}: {
  status: string;
  changeType: string;
  autoRenew: string;
  requestedPage: number;
}) {
  const { rows, parityVerifiedCount, parityUnmatchedCount } =
    await getSubscriptionLifecycleReport();
  const filtered = filterLifecycleRows(rows, { status, changeType, autoRenew });
  const paged = paginateList(filtered, requestedPage, 100);

  const buildPageHref = (pageNum: number) => {
    const qs = new URLSearchParams();
    if (status && status !== 'ALL') qs.set('status', status);
    if (changeType && changeType !== 'ALL') qs.set('changeType', changeType);
    if (autoRenew && autoRenew !== 'ALL') qs.set('autoRenew', autoRenew);
    if (pageNum > 1) qs.set('page', String(pageNum));
    const str = qs.toString();
    return str ? `/admin/subscription-lifecycle?${str}` : '/admin/subscription-lifecycle';
  };

  const activeCount = rows.filter((r) => r.planStatus === 'ACTIVE').length;
  const autoRenewCount = rows.filter((r) => r.autoRenewStatus === 'ENABLED').length;
  const renewalsCount = rows.filter((r) => r.changeType === 'AUTO_RENEWAL').length;
  const upgradesCount = rows.filter((r) => r.changeType === 'PRORATED_UPGRADE').length;

  const statusStyle = (planStatus: string) => {
    if (planStatus === 'ACTIVE') return { bg: 'rgba(70, 211, 105, 0.14)', color: '#46d369' };
    if (planStatus === 'EXPIRED') return { bg: 'rgba(245, 158, 11, 0.14)', color: '#fbbf24' };
    return { bg: 'rgba(239, 68, 68, 0.14)', color: '#f87171' };
  };

  return (
    <>

      {/* KPI Strip */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
          gap: '16px',
          marginBottom: '24px',
        }}
      >
        <div style={{ background: '#111', border: '1px solid #222', borderRadius: '12px', padding: '18px' }}>
          <div style={{ fontSize: '0.72rem', color: '#888', textTransform: 'uppercase', fontWeight: 700 }}>
            Total Lifecycle Events
          </div>
          <div style={{ fontSize: '1.6rem', fontWeight: 900, marginTop: '6px' }}>
            {rows.length}
          </div>
          <div style={{ fontSize: '0.74rem', color: '#9ca3af', marginTop: '4px' }}>
            {activeCount} Active Cycles • {autoRenewCount} Auto-Renew ON
          </div>
        </div>

        <div style={{ background: '#111', border: '1px solid #222', borderRadius: '12px', padding: '18px' }}>
          <div style={{ fontSize: '0.72rem', color: '#888', textTransform: 'uppercase', fontWeight: 700 }}>
            Auto-Renewals &amp; Upgrades
          </div>
          <div style={{ fontSize: '1.6rem', fontWeight: 900, marginTop: '6px', color: '#38bdf8' }}>
            {renewalsCount} / {upgradesCount}
          </div>
          <div style={{ fontSize: '0.74rem', color: '#9ca3af', marginTop: '4px' }}>
            Auto-Renewals • Prorated Upgrades
          </div>
        </div>

        <div style={{ background: '#111', border: '1px solid #222', borderRadius: '12px', padding: '18px' }}>
          <div style={{ fontSize: '0.72rem', color: '#888', textTransform: 'uppercase', fontWeight: 700 }}>
            Master Sales Ledger Parity
          </div>
          <div
            style={{
              fontSize: '1.4rem',
              fontWeight: 900,
              marginTop: '6px',
              color: parityUnmatchedCount === 0 ? '#46d369' : '#f87171',
            }}
          >
            {parityUnmatchedCount === 0 ? '100% MATCHED' : `${parityUnmatchedCount} UNMATCHED`}
          </div>
          <div style={{ fontSize: '0.74rem', color: '#9ca3af', marginTop: '4px' }}>
            {parityVerifiedCount} / {rows.length} synced to Master Orders
          </div>
        </div>
      </div>

      {/* Filter Bar */}
      <form
        method="GET"
        action="/admin/subscription-lifecycle"
        style={{
          background: '#111',
          border: '1px solid #222',
          borderRadius: '12px',
          padding: '16px',
          marginBottom: '24px',
          display: 'flex',
          gap: '12px',
          alignItems: 'flex-end',
          flexWrap: 'wrap',
        }}
      >
        <div>
          <label style={{ display: 'block', fontSize: '0.7rem', color: '#888', fontWeight: 700, marginBottom: '4px', textTransform: 'uppercase' }}>
            Plan Status
          </label>
          <select
            name="status"
            defaultValue={status}
            style={{ background: '#000', border: '1px solid #333', color: '#fff', padding: '8px 12px', borderRadius: '8px', fontSize: '0.85rem' }}
          >
            <option value="ALL">All Statuses</option>
            <option value="ACTIVE">ACTIVE</option>
            <option value="EXPIRED">EXPIRED</option>
            <option value="CANCELLED">CANCELLED</option>
            <option value="HALTED">HALTED</option>
          </select>
        </div>

        <div>
          <label style={{ display: 'block', fontSize: '0.7rem', color: '#888', fontWeight: 700, marginBottom: '4px', textTransform: 'uppercase' }}>
            Lifecycle Change Type
          </label>
          <select
            name="changeType"
            defaultValue={changeType}
            style={{ background: '#000', border: '1px solid #333', color: '#fff', padding: '8px 12px', borderRadius: '8px', fontSize: '0.85rem' }}
          >
            <option value="ALL">All Events</option>
            <option value="NEW_SUBSCRIPTION">New Subscription</option>
            <option value="AUTO_RENEWAL">Auto-Renewal</option>
            <option value="PRORATED_UPGRADE">Prorated Upgrade</option>
            <option value="DOWNGRADE_OR_CANCEL">Downgrade / Cancellation</option>
          </select>
        </div>

        <div>
          <label style={{ display: 'block', fontSize: '0.7rem', color: '#888', fontWeight: 700, marginBottom: '4px', textTransform: 'uppercase' }}>
            Auto-Renew Status
          </label>
          <select
            name="autoRenew"
            defaultValue={autoRenew}
            style={{ background: '#000', border: '1px solid #333', color: '#fff', padding: '8px 12px', borderRadius: '8px', fontSize: '0.85rem' }}
          >
            <option value="ALL">All</option>
            <option value="ENABLED">ENABLED</option>
            <option value="CANCELLED">CANCELLED</option>
            <option value="DISABLED">DISABLED</option>
          </select>
        </div>

        <button
          type="submit"
          style={{
            background: '#f26422',
            color: '#fff',
            border: 'none',
            padding: '9px 18px',
            borderRadius: '8px',
            fontWeight: 800,
            cursor: 'pointer',
            fontSize: '0.85rem',
          }}
        >
          Apply Filters
        </button>

        {(status !== 'ALL' || changeType !== 'ALL' || autoRenew !== 'ALL') && (
          <Link
            href="/admin/subscription-lifecycle"
            style={{ color: '#9ca3af', fontSize: '0.82rem', padding: '9px 10px', textDecoration: 'underline' }}
          >
            Reset
          </Link>
        )}
      </form>

      {/* Main Lifecycle Table */}
      <div
        style={{
          background: '#111',
          border: '1px solid rgba(255,255,255,0.1)',
          borderRadius: '12px',
          maxHeight: '72vh',
          overflow: 'auto',
        }}
      >
        <table style={{ width: '100%', minWidth: '1280px', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.8rem' }}>
          <thead style={{ position: 'sticky', top: 0, zIndex: 5, background: '#1a1a1a', color: '#888', fontSize: '0.71rem', textTransform: 'uppercase' }}>
            <tr>
              <th style={{ padding: '12px' }}>Subscription ID</th>
              <th style={{ padding: '12px' }}>Customer ID</th>
              <th style={{ padding: '12px' }}>Plan Name</th>
              <th style={{ padding: '12px' }}>Start Date</th>
              <th style={{ padding: '12px' }}>End Date</th>
              <th style={{ padding: '12px' }}>Plan Status</th>
              <th style={{ padding: '12px' }}>Next Renewal Date</th>
              <th style={{ padding: '12px' }}>Auto-Renew Status</th>
              <th style={{ padding: '12px', textAlign: 'right' }}>Prorated Upgrade/Downgrade Amount</th>
              <th style={{ padding: '12px' }}>Master Sales Match</th>
            </tr>
          </thead>
          <tbody>
            {filtered.length === 0 && (
              <tr>
                <td colSpan={10} style={{ padding: '30px', textAlign: 'center', color: '#666' }}>
                  No subscription lifecycle records match the active filters.
                </td>
              </tr>
            )}
            {paged.pageItems.map((r) => {
              const st = statusStyle(r.planStatus);
              return (
                <tr key={r.eventId} style={{ borderBottom: '1px solid #1a1a1a' }}>
                  <td style={{ padding: '11px 12px', fontFamily: 'monospace', whiteSpace: 'nowrap' }}>
                    <div style={{ fontWeight: 700, color: '#fff' }}>{r.subscriptionId}</div>
                    <div style={{ fontSize: '0.68rem', color: '#6b7280' }}>{r.changeType}</div>
                  </td>
                  <td style={{ padding: '11px 12px', whiteSpace: 'nowrap' }}>
                    <div style={{ fontFamily: 'monospace', fontSize: '0.74rem', color: '#38bdf8' }}>{r.customerId}</div>
                    <div style={{ fontSize: '0.74rem', color: '#9ca3af' }}>{r.customerEmail}</div>
                  </td>
                  <td style={{ padding: '11px 12px' }}>
                    <div style={{ fontWeight: 700 }}>{r.planName}</div>
                    <div style={{ fontSize: '0.7rem', color: '#888' }}>{r.transitionLabel}</div>
                  </td>
                  <td style={{ padding: '11px 12px', whiteSpace: 'nowrap', color: '#d1d5db' }}>
                    {new Date(r.startDate).toLocaleDateString('en-IN')}
                  </td>
                  <td style={{ padding: '11px 12px', whiteSpace: 'nowrap', color: '#d1d5db' }}>
                    {r.endDate ? new Date(r.endDate).toLocaleDateString('en-IN') : '-'}
                  </td>
                  <td style={{ padding: '11px 12px', whiteSpace: 'nowrap' }}>
                    <span
                      style={{
                        display: 'inline-block',
                        padding: '2px 8px',
                        borderRadius: '4px',
                        fontSize: '0.7rem',
                        fontWeight: 800,
                        background: st.bg,
                        color: st.color,
                      }}
                    >
                      {r.planStatus}
                    </span>
                  </td>
                  <td style={{ padding: '11px 12px', whiteSpace: 'nowrap', color: r.nextRenewalDate ? '#38bdf8' : '#666' }}>
                    {r.nextRenewalDate ? new Date(r.nextRenewalDate).toLocaleDateString('en-IN') : 'N/A'}
                  </td>
                  <td style={{ padding: '11px 12px', whiteSpace: 'nowrap', fontWeight: 700, color: r.autoRenewStatus === 'ENABLED' ? '#46d369' : r.autoRenewStatus === 'CANCELLED' ? '#f87171' : '#fbbf24' }}>
                    {r.autoRenewStatus}
                  </td>
                  <td style={{ padding: '11px 12px', textAlign: 'right', whiteSpace: 'nowrap' }}>
                    <div style={{ fontWeight: 800, color: r.proratedAmount > 0 ? '#38bdf8' : r.proratedAmount < 0 ? '#f87171' : '#d1d5db' }}>
                      {r.currency !== 'INR' ? `${r.currency} ` : '₹'}{r.proratedAmount.toFixed(2)}
                    </div>
                    <div style={{ fontSize: '0.68rem', color: '#888' }}>{r.prorationNote}</div>
                  </td>
                  <td style={{ padding: '11px 12px', whiteSpace: 'nowrap' }}>
                    {r.inMasterSalesReport ? (
                      <Link
                        href={`/admin/invoices/${r.masterSalesOrderId}`}
                        style={{ color: '#46d369', fontFamily: 'monospace', textDecoration: 'underline', fontWeight: 700 }}
                      >
                        {r.invoiceNumber || r.masterSalesOrderId}
                      </Link>
                    ) : (
                      <span style={{ color: '#f87171', fontWeight: 700 }}>MISSING</span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {paged.totalPages > 1 && (
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px', marginTop: '14px', padding: '12px 16px', background: '#111', border: '1px solid #222', borderRadius: '10px', fontSize: '0.8rem' }}>
          <span style={{ color: '#9ca3af' }}>
            Page <strong style={{ color: '#fff' }}>{paged.currentPage}</strong> of <strong style={{ color: '#fff' }}>{paged.totalPages}</strong> • Showing {paged.startIndex.toLocaleString('en-IN')}–{paged.endIndex.toLocaleString('en-IN')} of {paged.totalItems.toLocaleString('en-IN')} lifecycle events
          </span>
          <div style={{ display: 'flex', gap: '8px' }}>
            {paged.currentPage > 1 && (
              <Link href={buildPageHref(paged.currentPage - 1)} style={{ padding: '6px 12px', borderRadius: '6px', background: '#1a1a1a', border: '1px solid #333', color: '#e5e7eb', textDecoration: 'none', fontWeight: 700 }}>
                ← Previous
              </Link>
            )}
            {paged.currentPage < paged.totalPages && (
              <Link href={buildPageHref(paged.currentPage + 1)} style={{ padding: '6px 12px', borderRadius: '6px', background: '#f26422', color: '#fff', textDecoration: 'none', fontWeight: 700 }}>
                Next →
              </Link>
            )}
          </div>
        </div>
      )}
    </>
  );
}
