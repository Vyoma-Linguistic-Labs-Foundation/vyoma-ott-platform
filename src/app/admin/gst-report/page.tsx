import { Suspense } from 'react';
import Link from 'next/link';
import { requireStaff } from '@/lib/auth';
import { getUnifiedFinancialOrders } from '@/lib/financial-ledger';
import {
  filterGstReportOrders,
  getGstSupplyCategory,
  summarizeGstOrders,
} from '@/lib/gst-report';
import { paginateList } from '@/lib/order-filters';
import { TableSectionSkeleton } from '../components/AdminSkeletons';

export const dynamic = 'force-dynamic';

export default async function AdminGstReportPage({
  searchParams,
}: {
  searchParams: Promise<{ fy?: string; month?: string; supply?: string; page?: string }>;
}) {
  await requireStaff('billing');
  const sp = await searchParams;
  const fy = (sp.fy || 'ALL').trim();
  const month = (sp.month || '').trim();
  const supply = (sp.supply || 'ALL').trim();
  const requestedPage = Math.max(1, parseInt(sp.page || '1', 10) || 1);

  const exportParams = new URLSearchParams();
  if (fy) exportParams.set('fy', fy);
  if (month) exportParams.set('month', month);
  if (supply) exportParams.set('supply', supply);

  return (
    <div style={{ fontFamily: 'system-ui, sans-serif', color: '#fff', paddingBottom: '60px' }}>
      {/* Header renders immediately */}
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
            GST &amp; Tax Summary Report
          </h1>
          <p style={{ color: '#888', marginTop: '6px', marginBottom: 0 }}>
            GSTR-1 audit summary verifying Local Intra-State (CGST 9% + SGST 9%), Out-of-State Inter-State (IGST 18%), and Zero-Rated Exports.
          </p>
        </div>

        <a
          href={`/api/admin/gst-report/export?${exportParams.toString()}`}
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
          Export GST Summary CSV
        </a>
      </div>

      <Suspense
        key={`${fy}|${month}|${supply}|${requestedPage}`}
        fallback={<TableSectionSkeleton rows={10} kpiCount={4} />}
      >
        <GstReportContent
          fy={fy}
          month={month}
          supply={supply}
          requestedPage={requestedPage}
        />
      </Suspense>
    </div>
  );
}

async function GstReportContent({
  fy,
  month,
  supply,
  requestedPage,
}: {
  fy: string;
  month: string;
  supply: string;
  requestedPage: number;
}) {
  const allOrders = await getUnifiedFinancialOrders();
  const availableFys = [...new Set(allOrders.map((o) => o.financialYear))].sort().reverse();
  const filtered = filterGstReportOrders(allOrders, { fy, month, supply });
  const summary = summarizeGstOrders(filtered);
  const paged = paginateList(filtered, requestedPage, 100);

  const buildPageHref = (pageNum: number) => {
    const qs = new URLSearchParams();
    if (fy && fy !== 'ALL') qs.set('fy', fy);
    if (month) qs.set('month', month);
    if (supply && supply !== 'ALL') qs.set('supply', supply);
    if (pageNum > 1) qs.set('page', String(pageNum));
    const str = qs.toString();
    return str ? `/admin/gst-report?${str}` : '/admin/gst-report';
  };

  return (
    <>

      {/* Filters */}
      <form
        method="GET"
        action="/admin/gst-report"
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
            Financial Year
          </label>
          <select
            name="fy"
            defaultValue={fy}
            style={{ background: '#000', border: '1px solid #333', color: '#fff', padding: '8px 12px', borderRadius: '8px', fontSize: '0.85rem' }}
          >
            <option value="ALL">All Financial Years</option>
            {availableFys.map((year) => (
              <option key={year} value={year}>
                FY {year}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label style={{ display: 'block', fontSize: '0.7rem', color: '#888', fontWeight: 700, marginBottom: '4px', textTransform: 'uppercase' }}>
            Month (Optional)
          </label>
          <input
            type="month"
            name="month"
            defaultValue={month}
            style={{ background: '#000', border: '1px solid #333', color: '#fff', padding: '7px 12px', borderRadius: '8px', fontSize: '0.85rem' }}
          />
        </div>

        <div>
          <label style={{ display: 'block', fontSize: '0.7rem', color: '#888', fontWeight: 700, marginBottom: '4px', textTransform: 'uppercase' }}>
            Supply Type
          </label>
          <select
            name="supply"
            defaultValue={supply}
            style={{ background: '#000', border: '1px solid #333', color: '#fff', padding: '8px 12px', borderRadius: '8px', fontSize: '0.85rem' }}
          >
            <option value="ALL">All Supplies ({allOrders.length})</option>
            <option value="LOCAL_INTRA">Local Sales (CGST + SGST)</option>
            <option value="OUT_OF_STATE_INTER">Out-of-State Sales (IGST)</option>
            <option value="EXPORT_ZERO">Overseas Export (0% GST)</option>
            <option value="B2B">B2B (With GSTIN)</option>
            <option value="B2C">B2C (Unregistered)</option>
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

        {(fy !== 'ALL' || month !== '' || supply !== 'ALL') && (
          <Link
            href="/admin/gst-report"
            style={{
              color: '#9ca3af',
              fontSize: '0.82rem',
              padding: '9px 10px',
              textDecoration: 'underline',
            }}
          >
            Reset
          </Link>
        )}
      </form>

      {/* Tax Split KPIs */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
          gap: '16px',
          marginBottom: '24px',
        }}
      >
        <div style={{ background: '#111', border: '1px solid #222', borderRadius: '12px', padding: '18px' }}>
          <div style={{ fontSize: '0.72rem', color: '#888', textTransform: 'uppercase', fontWeight: 700 }}>
            Local Sales — Karnataka (29)
          </div>
          <div style={{ fontSize: '1.45rem', fontWeight: 900, marginTop: '6px', color: '#46d369' }}>
            Taxable ₹{summary.localIntra.taxableValue.toFixed(2)}
          </div>
          <div style={{ fontSize: '0.76rem', color: '#d1d5db', marginTop: '4px' }}>
            {summary.localIntra.count} orders • CGST ₹{summary.localIntra.cgstAmount.toFixed(2)} + SGST ₹{summary.localIntra.sgstAmount.toFixed(2)}
          </div>
        </div>

        <div style={{ background: '#111', border: '1px solid #222', borderRadius: '12px', padding: '18px' }}>
          <div style={{ fontSize: '0.72rem', color: '#888', textTransform: 'uppercase', fontWeight: 700 }}>
            Out-of-State Sales (Inter-State IGST)
          </div>
          <div style={{ fontSize: '1.45rem', fontWeight: 900, marginTop: '6px', color: '#38bdf8' }}>
            Taxable ₹{summary.interState.taxableValue.toFixed(2)}
          </div>
          <div style={{ fontSize: '0.76rem', color: '#d1d5db', marginTop: '4px' }}>
            {summary.interState.count} orders • IGST 18%: ₹{summary.interState.igstAmount.toFixed(2)}
          </div>
        </div>

        <div style={{ background: '#111', border: '1px solid #222', borderRadius: '12px', padding: '18px' }}>
          <div style={{ fontSize: '0.72rem', color: '#888', textTransform: 'uppercase', fontWeight: 700 }}>
            Overseas Exports (Zero-Rated 0%)
          </div>
          <div style={{ fontSize: '1.45rem', fontWeight: 900, marginTop: '6px', color: '#fbbf24' }}>
            ₹{summary.exportZeroRated.taxableValueInr.toFixed(2)}
          </div>
          <div style={{ fontSize: '0.76rem', color: '#9ca3af', marginTop: '4px' }}>
            {summary.exportZeroRated.count} orders • Total Tax ₹{summary.exportZeroRated.totalTax.toFixed(2)}
          </div>
        </div>

        <div style={{ background: '#111', border: '1px solid #222', borderRadius: '12px', padding: '18px' }}>
          <div style={{ fontSize: '0.72rem', color: '#888', textTransform: 'uppercase', fontWeight: 700 }}>
            Place of Supply Split Audit
          </div>
          <div style={{ fontSize: '1.35rem', fontWeight: 900, marginTop: '6px', color: summary.splitVerified ? '#46d369' : '#f87171' }}>
            {summary.splitVerified ? '100% SPLIT VERIFIED' : 'CHECK TAX SPLIT'}
          </div>
          <div style={{ fontSize: '0.76rem', color: '#9ca3af', marginTop: '4px' }}>
            B2B: {summary.b2b.count} • B2C: {summary.b2c.count} • Total Tax: ₹{summary.grandTotalTax.toFixed(2)}
          </div>
        </div>
      </div>

      {/* State-Wise Place of Supply Summary + SAC Summary */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 420px), 1fr))', gap: '18px', marginBottom: '24px' }}>
        <div style={{ background: '#111', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '12px', overflowX: 'auto' }}>
          <div style={{ padding: '14px 16px', borderBottom: '1px solid #222', fontWeight: 800, fontSize: '0.92rem' }}>
            Place of Supply State Rollup ({summary.byPlaceOfSupply.length} state(s))
          </div>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.8rem', textAlign: 'left' }}>
            <thead>
              <tr style={{ background: '#171717', color: '#888', fontSize: '0.7rem', textTransform: 'uppercase' }}>
                <th style={{ padding: '10px 12px' }}>Place of Supply</th>
                <th style={{ padding: '10px 12px' }}>Split Rule</th>
                <th style={{ padding: '10px 12px', textAlign: 'right' }}>Count</th>
                <th style={{ padding: '10px 12px', textAlign: 'right' }}>Taxable (INR)</th>
                <th style={{ padding: '10px 12px', textAlign: 'right' }}>CGST</th>
                <th style={{ padding: '10px 12px', textAlign: 'right' }}>SGST</th>
                <th style={{ padding: '10px 12px', textAlign: 'right' }}>IGST</th>
              </tr>
            </thead>
            <tbody>
              {summary.byPlaceOfSupply.map((b) => (
                <tr key={b.key} style={{ borderBottom: '1px solid #1b1b1b' }}>
                  <td style={{ padding: '10px 12px', fontWeight: 700 }}>{b.label}</td>
                  <td style={{ padding: '10px 12px', color: '#9ca3af', fontSize: '0.74rem' }}>{b.supplyCategory}</td>
                  <td style={{ padding: '10px 12px', textAlign: 'right' }}>{b.count}</td>
                  <td style={{ padding: '10px 12px', textAlign: 'right' }}>₹{b.taxableValue.toFixed(2)}</td>
                  <td style={{ padding: '10px 12px', textAlign: 'right', color: b.cgstAmount > 0 ? '#46d369' : '#555' }}>
                    ₹{b.cgstAmount.toFixed(2)}
                  </td>
                  <td style={{ padding: '10px 12px', textAlign: 'right', color: b.sgstAmount > 0 ? '#46d369' : '#555' }}>
                    ₹{b.sgstAmount.toFixed(2)}
                  </td>
                  <td style={{ padding: '10px 12px', textAlign: 'right', color: b.igstAmount > 0 ? '#38bdf8' : '#555' }}>
                    ₹{b.igstAmount.toFixed(2)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div style={{ background: '#111', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '12px', overflowX: 'auto', height: 'fit-content' }}>
          <div style={{ padding: '14px 16px', borderBottom: '1px solid #222', fontWeight: 800, fontSize: '0.92rem' }}>
            Service SAC Code Summary
          </div>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.8rem', textAlign: 'left' }}>
            <thead>
              <tr style={{ background: '#171717', color: '#888', fontSize: '0.7rem', textTransform: 'uppercase' }}>
                <th style={{ padding: '10px 12px' }}>SAC Code</th>
                <th style={{ padding: '10px 12px', textAlign: 'right' }}>Invoices</th>
                <th style={{ padding: '10px 12px', textAlign: 'right' }}>Taxable Value (INR)</th>
                <th style={{ padding: '10px 12px', textAlign: 'right' }}>CGST + SGST</th>
                <th style={{ padding: '10px 12px', textAlign: 'right' }}>IGST</th>
              </tr>
            </thead>
            <tbody>
              {summary.bySacCode.map((b) => (
                <tr key={b.key} style={{ borderBottom: '1px solid #1b1b1b' }}>
                  <td style={{ padding: '10px 12px', fontFamily: 'monospace', fontWeight: 800 }}>{b.label}</td>
                  <td style={{ padding: '10px 12px', textAlign: 'right' }}>{b.count}</td>
                  <td style={{ padding: '10px 12px', textAlign: 'right' }}>₹{b.taxableValue.toFixed(2)}</td>
                  <td style={{ padding: '10px 12px', textAlign: 'right', color: '#46d369' }}>
                    ₹{(b.cgstAmount + b.sgstAmount).toFixed(2)}
                  </td>
                  <td style={{ padding: '10px 12px', textAlign: 'right', color: '#38bdf8' }}>
                    ₹{b.igstAmount.toFixed(2)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Detailed 13-Column GST Tax Register */}
      <div
        style={{
          background: '#111',
          border: '1px solid rgba(255,255,255,0.1)',
          borderRadius: '12px',
          maxHeight: '70vh',
          overflow: 'auto',
        }}
      >
        <table style={{ width: '100%', minWidth: '1320px', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.8rem' }}>
          <thead style={{ position: 'sticky', top: 0, zIndex: 5, background: '#1a1a1a', color: '#888', fontSize: '0.7rem', textTransform: 'uppercase' }}>
            <tr>
              <th style={{ padding: '12px' }}>Invoice Number</th>
              <th style={{ padding: '12px' }}>Invoice Date</th>
              <th style={{ padding: '12px' }}>Customer GSTIN</th>
              <th style={{ padding: '12px' }}>Billing State</th>
              <th style={{ padding: '12px' }}>Place of Supply State</th>
              <th style={{ padding: '12px' }}>Service SAC Code</th>
              <th style={{ padding: '12px', textAlign: 'right' }}>Taxable Value</th>
              <th style={{ padding: '12px', textAlign: 'right' }}>CGST Rate %</th>
              <th style={{ padding: '12px', textAlign: 'right' }}>CGST Amount</th>
              <th style={{ padding: '12px', textAlign: 'right' }}>SGST Rate %</th>
              <th style={{ padding: '12px', textAlign: 'right' }}>SGST Amount</th>
              <th style={{ padding: '12px', textAlign: 'right' }}>IGST Rate %</th>
              <th style={{ padding: '12px', textAlign: 'right' }}>IGST Amount</th>
            </tr>
          </thead>
          <tbody>
            {filtered.length === 0 && (
              <tr>
                <td colSpan={13} style={{ padding: '30px', textAlign: 'center', color: '#666' }}>
                  No invoices match the selected filters.
                </td>
              </tr>
            )}
            {paged.pageItems.map((order) => (
              <tr key={`${order.type}-${order.id}`} style={{ borderBottom: '1px solid #1a1a1a' }}>
                <td style={{ padding: '10px 12px', fontFamily: 'monospace', whiteSpace: 'nowrap' }}>
                  <Link href={`/admin/invoices/${order.id}`} style={{ color: '#46d369', textDecoration: 'underline', fontWeight: 700 }}>
                    {order.invoiceNumber || order.id}
                  </Link>
                </td>
                <td style={{ padding: '10px 12px', whiteSpace: 'nowrap', color: '#d1d5db' }}>
                  {new Date(order.createdAt).toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata' })}
                </td>
                <td style={{ padding: '10px 12px', fontFamily: 'monospace', color: order.customerGstin ? '#38bdf8' : '#6b7280' }}>
                  {order.customerGstin || 'B2C'}
                </td>
                <td style={{ padding: '10px 12px' }}>{order.billingState}</td>
                <td style={{ padding: '10px 12px' }}>
                  <div style={{ fontWeight: 600 }}>{order.placeOfSupplyState}</div>
                  <div style={{ fontSize: '0.68rem', color: '#888' }}>{getGstSupplyCategory(order)}</div>
                </td>
                <td style={{ padding: '10px 12px', fontFamily: 'monospace' }}>{order.hsnCode}</td>
                <td style={{ padding: '10px 12px', textAlign: 'right', fontWeight: 700 }}>
                  ₹{order.taxableValueInr.toFixed(2)}
                </td>
                <td style={{ padding: '10px 12px', textAlign: 'right' }}>{order.cgstRate.toFixed(2)}%</td>
                <td style={{ padding: '10px 12px', textAlign: 'right', color: order.cgstAmount > 0 ? '#46d369' : '#666' }}>
                  ₹{order.cgstAmount.toFixed(2)}
                </td>
                <td style={{ padding: '10px 12px', textAlign: 'right' }}>{order.sgstRate.toFixed(2)}%</td>
                <td style={{ padding: '10px 12px', textAlign: 'right', color: order.sgstAmount > 0 ? '#46d369' : '#666' }}>
                  ₹{order.sgstAmount.toFixed(2)}
                </td>
                <td style={{ padding: '10px 12px', textAlign: 'right' }}>{order.igstRate.toFixed(2)}%</td>
                <td style={{ padding: '10px 12px', textAlign: 'right', color: order.igstAmount > 0 ? '#38bdf8' : '#666' }}>
                  ₹{order.igstAmount.toFixed(2)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {paged.totalPages > 1 && (
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px', marginTop: '14px', padding: '12px 16px', background: '#111', border: '1px solid #222', borderRadius: '10px', fontSize: '0.8rem' }}>
          <span style={{ color: '#9ca3af' }}>
            Page <strong style={{ color: '#fff' }}>{paged.currentPage}</strong> of <strong style={{ color: '#fff' }}>{paged.totalPages}</strong> • Showing {paged.startIndex.toLocaleString('en-IN')}–{paged.endIndex.toLocaleString('en-IN')} of {paged.totalItems.toLocaleString('en-IN')} GST invoices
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
