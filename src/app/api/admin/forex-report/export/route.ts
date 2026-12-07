import { NextResponse } from 'next/server';
import { getSessionIdentity } from '@/lib/auth';
import { buildCsvResponse } from '@/lib/csv';
import { getUnifiedFinancialOrders } from '@/lib/financial-ledger';

const ALLOWED_ROLES = ['SUPER_ADMIN', 'ADMIN', 'FINANCE'];

export async function GET() {
  try {
    const actor = await getSessionIdentity();
    if (!actor || !ALLOWED_ROLES.includes(actor.role)) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const orders = await getUnifiedFinancialOrders();
    const intlOrders = orders.filter((o) => o.isOverseas || o.currency !== 'INR');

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
        order.invoiceNumber || 'UNNUMBERED',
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
