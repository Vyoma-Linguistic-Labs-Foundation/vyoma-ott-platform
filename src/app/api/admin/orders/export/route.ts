import { NextResponse } from 'next/server';
import { getSessionIdentity } from '@/lib/auth';
import { buildCsvResponse } from '@/lib/csv';
import { getUnifiedFinancialOrders, type FinancialLedgerScope } from '@/lib/financial-ledger';
import { filterMasterSalesOrders, normalizeMasterOrderFilters } from '@/lib/order-filters';

const ALLOWED_ROLES = ['SUPER_ADMIN', 'ADMIN', 'FINANCE'];

export async function GET(req: Request) {
  try {
    const actor = await getSessionIdentity();
    if (!actor || !ALLOWED_ROLES.includes(actor.role)) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const filterInput = normalizeMasterOrderFilters({
      view: searchParams.get('view'),
      month: searchParams.get('month'),
      year: searchParams.get('year'),
      fy: searchParams.get('fy'),
      startDate: searchParams.get('start'),
      endDate: searchParams.get('end'),
      type: searchParams.get('type'),
      status: searchParams.get('status'),
      method: searchParams.get('method'),
      q: searchParams.get('q'),
    });

    const rawScope = (searchParams.get('scope') || 'LIVE').trim().toUpperCase();
    const scope: FinancialLedgerScope =
      rawScope === 'LEGACY_WP' || rawScope === 'ALL' ? rawScope : 'LIVE';

    const allOrders = await getUnifiedFinancialOrders({ scope });
    const orders = filterMasterSalesOrders(allOrders, filterInput);

    const headers = [
      'Invoice Number',
      'Order ID',
      'Payment Gateway Ref ID',
      'Razorpay Order ID',
      'Date & Time',
      'Order Type',
      'Supply Type (B2B/B2C/EXPORT)',
      'Customer ID',
      'Customer Name',
      'Customer Email',
      'Customer Country',
      'Customer GSTIN',
      'Billing State',
      'Customer Location',
      'State Code',
      'Place of Supply',
      'Tax Country Applied',
      'Billing Address',
      'Plan / Product Name',
      'SAC / HSN Code',
      'Currency',
      'Amount Billed (Foreign)',
      'Exchange Rate Applied',
      'INR Equivalent Amount',
      'Gross Price',
      'Discount Given',
      'Taxable Amount',
      'CGST %',
      'CGST Amount',
      'SGST %',
      'SGST Amount',
      'IGST %',
      'IGST Amount',
      'Total Collected',
      'Tax Equation Verified',
      'Payment Status',
      'Payment Method',
      'Gateway Commission Fee',
      'GST on Commission',
      'Gateway Fees Charged',
    ];

    const rows = orders.map((order) => [
      order.invoiceNumber || (order.paymentStatus === 'CANCELLED' ? 'CANCELLED - NO INVOICE' : `REF-${order.id.slice(-6).toUpperCase()}`),
      order.id,
      order.razorpayPaymentId || 'AWAITING PAYMENT',
      order.razorpayOrderId || '',
      new Date(order.createdAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }),
      order.type,
      order.invoiceType,
      order.customerId,
      order.user?.name || 'Guest User',
      order.user?.email || 'N/A',
      order.customerCountry,
      order.customerGstin || '',
      order.billingState,
      order.locationDisplay || order.placeOfSupplyState,
      order.stateCode,
      order.placeOfSupply,
      order.taxCountryApplied,
      order.billingAddress,
      order.productName,
      order.hsnCode,
      order.currency,
      order.amountBilledForeign > 0 ? order.amountBilledForeign.toFixed(2) : '',
      order.exchangeRateApplied.toFixed(4),
      order.inrEquivalentAmount.toFixed(2),
      order.basePrice.toFixed(2),
      order.discountAmount.toFixed(2),
      order.taxableAmount.toFixed(2),
      order.cgstRate.toFixed(2),
      order.cgstAmount.toFixed(2),
      order.sgstRate.toFixed(2),
      order.sgstAmount.toFixed(2),
      order.igstRate.toFixed(2),
      order.igstAmount.toFixed(2),
      order.amount.toFixed(2),
      order.taxEquationBalanced ? 'BALANCED' : 'MISMATCH',
      order.paymentStatus,
      order.paymentMethod,
      order.gatewayFee.toFixed(2),
      order.gatewayTax.toFixed(2),
      order.gatewayTotalFees.toFixed(2),
    ]);

    const periodTag =
      filterInput.view === 'MONTH' && filterInput.month
        ? filterInput.month
        : filterInput.view === 'YEAR' && filterInput.year
          ? `year-${filterInput.year}`
          : filterInput.view === 'FY' && filterInput.fy !== 'ALL'
            ? `fy-${filterInput.fy}`
            : new Date().toISOString().slice(0, 10);
    return buildCsvResponse(headers, rows, `vyoma-master-sales-ledger-${periodTag}.csv`);
  } catch (err) {
    console.error('Financial orders export error:', err);
    return NextResponse.json({ error: 'Failed to export orders' }, { status: 500 });
  }
}
