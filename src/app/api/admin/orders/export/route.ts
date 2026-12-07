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

    const headers = [
      'Invoice Number',
      'Order ID',
      'Date',
      'Order Type',
      'Supply Type (B2B/B2C/EXPORT)',
      'Customer Name',
      'Customer Email',
      'Customer GSTIN',
      'State Code',
      'Place of Supply',
      'Billing Address',
      'Product / Service Description',
      'SAC / HSN Code',
      'Currency',
      'Base Price',
      'Discount',
      'Taxable Amount',
      'CGST %',
      'CGST Amount',
      'SGST %',
      'SGST Amount',
      'IGST %',
      'IGST Amount',
      'Total Invoice Value',
      'Razorpay Order ID',
      'Razorpay Payment ID',
    ];

    const rows = orders.map((order) => [
      order.invoiceNumber || 'UNNUMBERED',
      order.id,
      new Date(order.createdAt).toISOString(),
      order.type,
      order.invoiceType,
      order.user?.name || 'Guest User',
      order.user?.email || 'N/A',
      order.customerGstin || '',
      order.stateCode,
      order.placeOfSupply,
      order.billingAddress,
      order.productName,
      order.hsnCode,
      order.currency,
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
      order.razorpayOrderId || '',
      order.razorpayPaymentId || 'AWAITING PAYMENT',
    ]);

    const stamp = new Date().toISOString().slice(0, 10);
    return buildCsvResponse(headers, rows, `vyoma-gst-financial-ledger-${stamp}.csv`);
  } catch (err) {
    console.error('Financial orders export error:', err);
    return NextResponse.json({ error: 'Failed to export orders' }, { status: 500 });
  }
}
