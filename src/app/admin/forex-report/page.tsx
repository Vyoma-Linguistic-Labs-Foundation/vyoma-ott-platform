import { Suspense } from 'react';
import Link from 'next/link';
import { requireStaff } from '@/lib/auth';
import { getUnifiedFinancialOrders } from '@/lib/financial-ledger';
import { roundInr2, type FxRateMode } from '@/lib/forex';
import { matchesFinanceSearch, paginateList } from '@/lib/order-filters';
import AdminPagination from '../components/AdminPagination';
import { TableSectionSkeleton } from '../components/AdminSkeletons';

export const dynamic = 'force-dynamic';

export default async function ForexSalesReportPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string; q?: string; fxMode?: string; month?: string; currency?: string }>;
}) {
  await requireStaff('billing');
  const sp = await searchParams;
  const requestedPage = Math.max(1, parseInt(sp.page || '1', 10) || 1);
  const q = (sp.q || '').trim();
  const month = (sp.month || '').trim();
  const currencyFilter = (sp.currency || 'ALL').trim().toUpperCase();
  const rawMode = (sp.fxMode || 'auto').trim().toLowerCase();
  const fxMode: FxRateMode =
    rawMode === 'daily' || rawMode === 'monthly' ? rawMode : 'auto';

  const exportParams = new URLSearchParams();
  if (q) exportParams.set('q', q);
  if (month) exportParams.set('month', month);
  if (currencyFilter && currencyFilter !== 'ALL') exportParams.set('currency', currencyFilter);
  if (fxMode !== 'auto') exportParams.set('fxMode', fxMode);
  const exportHref = exportParams.toString()
    ? `/api/admin/forex-report/export?${exportParams.toString()}`
    : '/api/admin/forex-report/export';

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
            International &amp; Forex Sales Report
          </h1>
          <p style={{ color: '#888', marginTop: '6px', marginBottom: 0 }}>
            Audit trail of foreign-currency orders, recorded purchase-time FX rates, INR equivalents, zero-rated export GST, and gateway fees.
          </p>
        </div>

        <div style={{ display: 'flex', gap: '10px' }}>
          <Link
            href="/admin/orders"
            style={{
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
            All Orders Ledger
          </Link>
          <a
            href={exportHref}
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
            Export Forex CSV
          </a>
        </div>
      </div>

      <Suspense
        key={`${requestedPage}|${q}|${fxMode}|${month}|${currencyFilter}`}
        fallback={<TableSectionSkeleton rows={8} kpiCount={4} />}
      >
        <ForexReportContent
          requestedPage={requestedPage}
          q={q}
          fxMode={fxMode}
          month={month}
          currencyFilter={currencyFilter}
        />
      </Suspense>
    </div>
  );
}

async function ForexReportContent({
  requestedPage,
  q,
  fxMode,
  month,
  currencyFilter,
}: {
  requestedPage: number;
  q: string;
  fxMode: FxRateMode;
  month: string;
  currencyFilter: string;
}) {
  const allOrders = await getUnifiedFinancialOrders({ fxMode });

  const allForeignOrders = allOrders.filter(
    (order) => order.isOverseas || order.currency !== 'INR'
  );
  const availableCurrencies = [...new Set(allForeignOrders.map((o) => o.currency))].sort();

  const intlOrders = allForeignOrders.filter((order) => {
    if (currencyFilter !== 'ALL' && order.currency !== currencyFilter) return false;
    if (month) {
      const istMonth = new Date(order.createdAt)
        .toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' })
        .slice(0, 7);
      if (istMonth !== month) return false;
    }
    if (q) {
      return matchesFinanceSearch(
        [
          order.id,
          order.invoiceNumber,
          order.customerCountry,
          order.currency,
          order.user?.name,
          order.user?.email,
          order.productName,
          order.taxCountryApplied,
          order.fxSource,
          order.exchangeRateApplied.toFixed(4),
          order.inrEquivalentAmount.toFixed(2),
          order.razorpayPaymentId,
          order.billingAddress,
        ],
        q
      );
    }
    return true;
  });

  const totalForeignByCurrency = new Map<string, number>();
  const countryBuckets = new Map<
    string,
    {
      country: string;
      currency: string;
      count: number;
      foreignTotal: number;
      inrTotal: number;
      feesTotal: number;
      allZeroRatedVerified: boolean;
    }
  >();

  let totalInrEquivalent = 0;
  let totalGatewayFees = 0;
  let allOverseasZeroRated = true;

  for (const o of intlOrders) {
    const foreignVal = o.amountBilledForeign > 0 ? o.amountBilledForeign : o.amount;
    totalForeignByCurrency.set(
      o.currency,
      roundInr2((totalForeignByCurrency.get(o.currency) || 0) + foreignVal)
    );
    totalInrEquivalent = roundInr2(totalInrEquivalent + o.inrEquivalentAmount);
    totalGatewayFees = roundInr2(totalGatewayFees + o.gatewayTotalFees);
    if (o.isOverseas && !o.zeroRatedGstVerified) {
      allOverseasZeroRated = false;
    }

    const bucketKey = `${o.customerCountry}__${o.currency}`;
    const bucket = countryBuckets.get(bucketKey) || {
      country: o.customerCountry,
      currency: o.currency,
      count: 0,
      foreignTotal: 0,
      inrTotal: 0,
      feesTotal: 0,
      allZeroRatedVerified: true,
    };
    bucket.count += 1;
    bucket.foreignTotal = roundInr2(bucket.foreignTotal + foreignVal);
    bucket.inrTotal = roundInr2(bucket.inrTotal + o.inrEquivalentAmount);
    bucket.feesTotal = roundInr2(bucket.feesTotal + o.gatewayTotalFees);
    if (o.isOverseas && !o.zeroRatedGstVerified) {
      bucket.allZeroRatedVerified = false;
    }
    countryBuckets.set(bucketKey, bucket);
  }

  const countrySummaries = [...countryBuckets.values()].sort(
    (a, b) => b.inrTotal - a.inrTotal
  );
  const currencySummaryText =
    totalForeignByCurrency.size > 0
      ? [...totalForeignByCurrency.entries()]
          .map(([cur, amt]) => `${cur} ${amt.toFixed(2)}`)
          .join(' • ')
      : 'USD 0.00';

  const pagedIntl = paginateList(intlOrders, requestedPage, 100);

  const buildPageHref = (pageNum: number) => {
    const qs = new URLSearchParams();
    if (q) qs.set('q', q);
    if (month) qs.set('month', month);
    if (currencyFilter !== 'ALL') qs.set('currency', currencyFilter);
    if (fxMode !== 'auto') qs.set('fxMode', fxMode);
    if (pageNum > 1) qs.set('page', String(pageNum));
    const str = qs.toString();
    return str ? `/admin/forex-report?${str}` : '/admin/forex-report';
  };

  return (
    <>
      {/* Forex Filters, FX Rate Mode & Search Bar */}
      <form
        method="GET"
        action="/admin/forex-report"
        style={{
          background: '#111',
          border: '1px solid #222',
          borderRadius: '12px',
          padding: '16px',
          marginBottom: '22px',
          display: 'flex',
          gap: '12px',
          alignItems: 'flex-end',
          flexWrap: 'wrap',
        }}
      >
        <div>
          <label style={{ display: 'block', fontSize: '0.7rem', color: '#888', fontWeight: 700, marginBottom: '4px', textTransform: 'uppercase' }}>
            Conversion Rate Basis
          </label>
          <select
            name="fxMode"
            defaultValue={fxMode}
            style={{ background: '#000', border: '1px solid #333', color: '#fff', padding: '8px 12px', borderRadius: '8px', fontSize: '0.84rem' }}
          >
            <option value="auto">Auto (Gateway / Day Rate Fallback)</option>
            <option value="daily">Daily Rate (Transaction Date ECB)</option>
            <option value="monthly">Monthly Average Rate (Transaction Month)</option>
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
            style={{ background: '#000', border: '1px solid #333', color: '#fff', padding: '7px 12px', borderRadius: '8px', fontSize: '0.84rem' }}
          />
        </div>

        <div>
          <label style={{ display: 'block', fontSize: '0.7rem', color: '#888', fontWeight: 700, marginBottom: '4px', textTransform: 'uppercase' }}>
            Currency
          </label>
          <select
            name="currency"
            defaultValue={currencyFilter}
            style={{ background: '#000', border: '1px solid #333', color: '#fff', padding: '8px 12px', borderRadius: '8px', fontSize: '0.84rem' }}
          >
            <option value="ALL">All Currencies ({allForeignOrders.length})</option>
            {availableCurrencies.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>

        <div style={{ flex: '1 1 240px', minWidth: '220px' }}>
          <label style={{ display: 'block', fontSize: '0.7rem', color: '#888', fontWeight: 700, marginBottom: '4px', textTransform: 'uppercase' }}>
            Search International Orders
          </label>
          <input
            type="text"
            name="q"
            defaultValue={q}
            placeholder="Order, Invoice, Email, Country (US/AU), USD..."
            style={{ width: '100%', background: '#000', border: '1px solid #333', color: '#fff', padding: '8px 12px', borderRadius: '8px', fontSize: '0.84rem' }}
          />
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
            fontSize: '0.84rem',
          }}
        >
          Apply
        </button>

        {(q || month || currencyFilter !== 'ALL' || fxMode !== 'auto') && (
          <Link
            href="/admin/forex-report"
            style={{ color: '#9ca3af', fontSize: '0.82rem', padding: '9px 10px', textDecoration: 'underline' }}
          >
            Reset
          </Link>
        )}
      </form>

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
          <div style={{ fontSize: '0.75rem', color: '#888', textTransform: 'uppercase', fontWeight: 700 }}>
            International Orders
          </div>
          <div style={{ fontSize: '1.6rem', fontWeight: 900, marginTop: '6px' }}>
            {intlOrders.length}
          </div>
          <div style={{ fontSize: '0.75rem', color: '#9ca3af', marginTop: '4px' }}>
            Out of {allOrders.length} total orders ({countrySummaries.length} country/currency bucket{countrySummaries.length === 1 ? '' : 's'})
          </div>
        </div>

        <div style={{ background: '#111', border: '1px solid #222', borderRadius: '12px', padding: '18px' }}>
          <div style={{ fontSize: '0.75rem', color: '#888', textTransform: 'uppercase', fontWeight: 700 }}>
            Foreign Billed Total
          </div>
          <div style={{ fontSize: '1.45rem', fontWeight: 900, marginTop: '6px', color: '#38bdf8' }}>
            {currencySummaryText}
          </div>
          <div style={{ fontSize: '0.75rem', color: '#6b7280', marginTop: '4px' }}>
            Exact currency charged to customer
          </div>
        </div>

        <div style={{ background: '#111', border: '1px solid #222', borderRadius: '12px', padding: '18px' }}>
          <div style={{ fontSize: '0.75rem', color: '#888', textTransform: 'uppercase', fontWeight: 700 }}>
            INR Equivalent Collected
          </div>
          <div style={{ fontSize: '1.6rem', fontWeight: 900, marginTop: '6px', color: '#46d369' }}>
            ₹{totalInrEquivalent.toFixed(2)}
          </div>
          <div style={{ fontSize: '0.75rem', color: '#9ca3af', marginTop: '4px' }}>
            Gateway Fees Charged: ₹{totalGatewayFees.toFixed(2)}
          </div>
        </div>

        <div style={{ background: '#111', border: '1px solid #222', borderRadius: '12px', padding: '18px' }}>
          <div style={{ fontSize: '0.75rem', color: '#888', textTransform: 'uppercase', fontWeight: 700 }}>
            Zero-Rated Overseas GST
          </div>
          <div
            style={{
              fontSize: '1.35rem',
              fontWeight: 900,
              marginTop: '6px',
              color: allOverseasZeroRated ? '#46d369' : '#f87171',
            }}
          >
            {allOverseasZeroRated ? '100% VERIFIED (0%)' : 'CHECK TAX AUDIT'}
          </div>
          <div style={{ fontSize: '0.75rem', color: '#9ca3af', marginTop: '4px' }}>
            Export Under LUT: ₹0.00 GST on overseas sales
          </div>
        </div>
      </div>

      {/* Country Summary Table */}
      {countrySummaries.length > 0 && (
        <div
          style={{
            background: '#111',
            border: '1px solid rgba(255,255,255,0.1)',
            borderRadius: '12px',
            marginBottom: '24px',
            overflowX: 'auto',
          }}
        >
          <div style={{ padding: '14px 18px', borderBottom: '1px solid #222', fontWeight: 800, fontSize: '0.95rem' }}>
            Country &amp; Currency Summary
          </div>
          <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.85rem' }}>
            <thead>
              <tr style={{ background: '#171717', color: '#888', fontSize: '0.72rem', textTransform: 'uppercase' }}>
                <th style={{ padding: '12px 16px' }}>Customer Country</th>
                <th style={{ padding: '12px 16px' }}>Currency Billed</th>
                <th style={{ padding: '12px 16px', textAlign: 'right' }}>Orders</th>
                <th style={{ padding: '12px 16px', textAlign: 'right' }}>Amount Billed (Foreign)</th>
                <th style={{ padding: '12px 16px', textAlign: 'right' }}>Avg FX Rate</th>
                <th style={{ padding: '12px 16px', textAlign: 'right' }}>INR Equivalent</th>
                <th style={{ padding: '12px 16px', textAlign: 'right' }}>Gateway Fees</th>
                <th style={{ padding: '12px 16px' }}>Zero-Rated GST Check</th>
              </tr>
            </thead>
            <tbody>
              {countrySummaries.map((c) => {
                const avgRate = c.foreignTotal > 0 ? c.inrTotal / c.foreignTotal : 1;
                return (
                  <tr key={`${c.country}-${c.currency}`} style={{ borderBottom: '1px solid #1b1b1b' }}>
                    <td style={{ padding: '12px 16px', fontWeight: 700 }}>{c.country}</td>
                    <td style={{ padding: '12px 16px', fontFamily: 'monospace' }}>{c.currency}</td>
                    <td style={{ padding: '12px 16px', textAlign: 'right' }}>{c.count}</td>
                    <td style={{ padding: '12px 16px', textAlign: 'right', color: '#38bdf8', fontWeight: 700 }}>
                      {c.currency} {c.foreignTotal.toFixed(2)}
                    </td>
                    <td style={{ padding: '12px 16px', textAlign: 'right', fontFamily: 'monospace' }}>
                      {avgRate.toFixed(4)}
                    </td>
                    <td style={{ padding: '12px 16px', textAlign: 'right', color: '#46d369', fontWeight: 700 }}>
                      ₹{c.inrTotal.toFixed(2)}
                    </td>
                    <td style={{ padding: '12px 16px', textAlign: 'right', color: '#fbbf24' }}>
                      ₹{c.feesTotal.toFixed(2)}
                    </td>
                    <td style={{ padding: '12px 16px', fontSize: '0.75rem', fontWeight: 800, color: c.allZeroRatedVerified ? '#46d369' : '#f87171' }}>
                      {c.allZeroRatedVerified ? '0% Export GST Verified' : 'Needs Review'}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Detailed International & Forex Transactions Table */}
      <div
        style={{
          background: '#111',
          border: '1px solid rgba(255,255,255,0.1)',
          borderRadius: '12px',
          overflowX: 'auto',
        }}
      >
        <table style={{ width: '100%', minWidth: '1120px', borderCollapse: 'collapse', textAlign: 'left' }}>
          <thead style={{ background: '#1a1a1a', color: '#888', fontSize: '0.73rem', textTransform: 'uppercase' }}>
            <tr>
              <th style={{ padding: '14px' }}>Order ID &amp; Date</th>
              <th style={{ padding: '14px' }}>Customer Country</th>
              <th style={{ padding: '14px' }}>Currency Billed</th>
              <th style={{ padding: '14px', textAlign: 'right' }}>Amount Billed (Foreign)</th>
              <th style={{ padding: '14px', textAlign: 'right' }}>Exchange Rate Applied</th>
              <th style={{ padding: '14px', textAlign: 'right' }}>INR Equivalent Amount</th>
              <th style={{ padding: '14px' }}>Tax Country Applied</th>
              <th style={{ padding: '14px', textAlign: 'right' }}>Gateway Fees Charged</th>
            </tr>
          </thead>
          <tbody>
            {intlOrders.length === 0 && (
              <tr>
                <td colSpan={8} style={{ padding: '32px', textAlign: 'center', color: '#666' }}>
                  No international or foreign-currency orders recorded yet. Overseas USD checkouts will appear here automatically with live exchange rates and 0% Export GST verification.
                </td>
              </tr>
            )}
            {pagedIntl.pageItems.map((order) => {
              const billedVal = order.amountBilledForeign > 0 ? order.amountBilledForeign : order.amount;
              return (
                <tr key={`${order.type}-${order.id}`} style={{ borderBottom: '1px solid #1c1c1c' }}>
                  <td style={{ padding: '14px', whiteSpace: 'nowrap' }}>
                    <Link
                      href={`/admin/invoices/${order.id}`}
                      style={{ fontFamily: 'monospace', fontWeight: 800, color: '#fff', textDecoration: 'underline', fontSize: '0.82rem' }}
                    >
                      {order.invoiceNumber || order.id}
                    </Link>
                    <div style={{ fontSize: '0.72rem', color: '#888', marginTop: '2px', fontFamily: 'monospace' }}>
                      Order: {order.id} • {new Date(order.createdAt).toLocaleDateString('en-IN')}
                    </div>
                  </td>
                  <td style={{ padding: '14px', whiteSpace: 'nowrap' }}>
                    <div style={{ fontWeight: 800 }}>{order.customerCountry}</div>
                    <div style={{ fontSize: '0.72rem', color: '#888' }}>{order.user?.email}</div>
                  </td>
                  <td style={{ padding: '14px', fontFamily: 'monospace', fontWeight: 700 }}>
                    {order.currency}
                  </td>
                  <td style={{ padding: '14px', textAlign: 'right', fontWeight: 800, color: '#38bdf8' }}>
                    {order.currency} {billedVal.toFixed(2)}
                  </td>
                  <td style={{ padding: '14px', textAlign: 'right', fontFamily: 'monospace' }}>
                    <div>1 {order.currency} = ₹{order.exchangeRateApplied.toFixed(4)}</div>
                    <div style={{ fontSize: '0.68rem', color: '#6b7280' }}>{order.fxSource}</div>
                  </td>
                  <td style={{ padding: '14px', textAlign: 'right', fontWeight: 900, color: '#46d369' }}>
                    ₹{order.inrEquivalentAmount.toFixed(2)}
                  </td>
                  <td style={{ padding: '14px' }}>
                    <div style={{ fontSize: '0.8rem', fontWeight: 700 }}>{order.taxCountryApplied}</div>
                    <div
                      style={{
                        display: 'inline-block',
                        marginTop: '3px',
                        fontSize: '0.68rem',
                        fontWeight: 800,
                        padding: '2px 7px',
                        borderRadius: '4px',
                        background: order.zeroRatedGstVerified ? 'rgba(70, 211, 105, 0.14)' : 'rgba(239, 68, 68, 0.14)',
                        color: order.zeroRatedGstVerified ? '#46d369' : '#f87171',
                      }}
                    >
                      {order.zeroRatedGstVerified ? '0% GST VERIFIED' : `TAX ₹${order.totalTaxAmount.toFixed(2)}`}
                    </div>
                  </td>
                  <td style={{ padding: '14px', textAlign: 'right', whiteSpace: 'nowrap' }}>
                    <div style={{ fontWeight: 700, color: '#fbbf24' }}>
                      ₹{order.gatewayTotalFees.toFixed(2)}
                    </div>
                    <div style={{ fontSize: '0.68rem', color: '#6b7280' }}>
                      Fee ₹{order.gatewayFee.toFixed(2)} + GST ₹{order.gatewayTax.toFixed(2)}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <AdminPagination
        currentPage={pagedIntl.currentPage}
        totalPages={pagedIntl.totalPages}
        totalItems={pagedIntl.totalItems}
        startIndex={pagedIntl.startIndex}
        endIndex={pagedIntl.endIndex}
        itemLabel="international orders"
        buildPageHref={buildPageHref}
      />
    </>
  );
}
