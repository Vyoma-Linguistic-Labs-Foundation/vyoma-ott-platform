import { NextResponse } from 'next/server';
import { getSessionIdentity } from '@/lib/auth';
import { buildCsvResponse } from '@/lib/csv';
import { getUnifiedFinancialOrders } from '@/lib/financial-ledger';
import type { FxRateMode } from '@/lib/forex';
import { matchesFinanceSearch } from '@/lib/order-filters';

const ALLOWED_ROLES = ['SUPER_ADMIN', 'ADMIN', 'FINANCE'];

export async function GET(req: Request) {
  try {
    const actor = await getSessionIdentity();
    if (!actor || !ALLOWED_ROLES.includes(actor.role)) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const q = (searchParams.get('q') || '').trim();
    const month = (searchParams.get('month') || '').trim();
    const currencyFilter = (searchParams.get('currency') || 'ALL').trim().toUpperCase();
    const rawMode = (searchParams.get('fxMode') || 'auto').trim().toLowerCase();
    const fxMode: FxRateMode =
      rawMode === 'daily' || rawMode === 'monthly' ? rawMode : 'auto';

    const orders = await getUnifiedFinancialOrders({ fxMode });
    const intlOrders = orders.filter((o) => {
      if (!o.isOverseas && o.currency === 'INR') return false;
      if (currencyFilter !== 'ALL' && o.currency !== currencyFilter) return false;
      if (month) {
        const istMonth = new Date(o.createdAt)
          .toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' })
          .slice(0, 7);
        if (istMonth !== month) return false;
      }
      if (q) {
        return matchesFinanceSearch(
          [
            o.id,
            o.invoiceNumber,
            o.customerCountry,
            o.currency,
            o.user?.name,
            o.user?.email,
            o.productName,
            o.taxCountryApplied,
            o.fxSource,
            o.exchangeRateApplied.toFixed(4),
            o.inrEquivalentAmount.toFixed(2),
            o.razorpayPaymentId,
            o.billingAddress,
          ],
          q
        );
      }
      return true;
    });

    const headers = [
      'Order ID',
      'Invoice Number',
      'Date',
      'Customer Name',
      'Customer Email',
      'Customer Country',
      'Currency Billed',
      'Amount Billed (Foreign)',
      'Exchange Rate Applied',
      'FX Rate Source',
      'INR Equivalent Amount',
      'Tax Country Applied',
      'GST Tax Charged',
      'Zero-Rated GST Verified',
      'Gateway Commission Fee',
      'GST on Commission',
      'Gateway Fees Charged',
      'Product / Service Description',
      'Razorpay Payment ID',
    ];

    const rows = intlOrders.map((order) => {
      const foreignAmount =
        order.amountBilledForeign > 0 ? order.amountBilledForeign : order.amount;
      return [
        order.id,
        order.invoiceNumber || (order.paymentStatus === 'CANCELLED' ? 'CANCELLED - NO INVOICE' : `REF-${order.id.slice(-6).toUpperCase()}`),
        new Date(order.createdAt).toISOString(),
        order.user?.name || 'Guest User',
        order.user?.email || 'N/A',
        order.customerCountry,
        order.currency,
        foreignAmount.toFixed(2),
        order.exchangeRateApplied.toFixed(4),
        order.fxSource,
        order.inrEquivalentAmount.toFixed(2),
        order.taxCountryApplied,
        order.totalTaxAmount.toFixed(2),
        order.zeroRatedGstVerified ? 'VERIFIED_ZERO_RATED' : 'REVIEW_TAX',
        order.gatewayFee.toFixed(2),
        order.gatewayTax.toFixed(2),
        order.gatewayTotalFees.toFixed(2),
        order.productName,
        order.razorpayPaymentId || 'AWAITING PAYMENT',
      ];
    });

    const stamp = new Date().toISOString().slice(0, 10);
    return buildCsvResponse(headers, rows, `vyoma-international-forex-sales-${stamp}.csv`);
  } catch (err) {
    console.error('Forex report export error:', err);
    return NextResponse.json({ error: 'Failed to export forex report' }, { status: 500 });
  }
}
