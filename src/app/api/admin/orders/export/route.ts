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
      'Order ID',
      'Date',
      'Type',
      'Customer Name',
      'Customer Email',
      'Product',
      'Gross Amount (INR)',
      'HSN Code',
      'Place of Supply',
      'Billing Address',
      'Razorpay Order ID',
      'Razorpay Payment ID',
    ];

    const rows = orders.map((order) => [
      order.id,
      new Date(order.createdAt).toISOString(),
      order.type,
      order.user?.name || 'Guest User',
      order.user?.email || 'N/A',
      order.productName,
      order.amount || 0,
      order.hsnCode,
      order.placeOfSupply,
      order.billingAddress,
      order.razorpayOrderId || '',
      order.razorpayPaymentId || 'AWAITING PAYMENT',
    ]);

    const stamp = new Date().toISOString().slice(0, 10);
    return buildCsvResponse(headers, rows, `vyoma-financial-ledger-${stamp}.csv`);
  } catch (err) {
    console.error('Financial orders export error:', err);
    return NextResponse.json({ error: 'Failed to export orders' }, { status: 500 });
  }
}
