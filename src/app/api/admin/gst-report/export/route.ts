import { NextResponse } from 'next/server';
import { getSessionIdentity } from '@/lib/auth';
import { buildCsvResponse } from '@/lib/csv';
import { getUnifiedFinancialOrders } from '@/lib/financial-ledger';
import { filterGstReportOrders, getGstSupplyCategory } from '@/lib/gst-report';

const ALLOWED_ROLES = ['SUPER_ADMIN', 'ADMIN', 'FINANCE'];

export async function GET(req: Request) {
  try {
    const actor = await getSessionIdentity();
    if (!actor || !ALLOWED_ROLES.includes(actor.role)) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const fy = searchParams.get('fy') || 'ALL';
    const month = searchParams.get('month') || '';
    const supply = searchParams.get('supply') || 'ALL';
    const q = searchParams.get('q') || '';

    const allOrders = await getUnifiedFinancialOrders();
    const filtered = filterGstReportOrders(allOrders, { fy, month, supply, q });

    const headers = [
      'Invoice Number',
      'Invoice Date',
      'Supply Classification',
      'Customer GSTIN',
      'Billing State',
      'Place of Supply State',
      'Service SAC Code',
      'Taxable Value (INR)',
      'CGST Rate %',
      'CGST Amount',
      'SGST Rate %',
      'SGST Amount',
      'IGST Rate %',
      'IGST Amount',
      'Total Invoice Value (INR)',
      'Invoice Type',
      'Order ID',
    ];

    const rows = filtered.map((order) => [
      order.invoiceNumber || `REF-${order.id.slice(-6).toUpperCase()}`,
      new Date(order.createdAt).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }),
      getGstSupplyCategory(order),
      order.customerGstin || '',
      order.billingState,
      order.placeOfSupplyState,
      order.hsnCode,
      order.taxableValueInr.toFixed(2),
      order.cgstRate.toFixed(2),
      (order.cgstAmountInr ?? order.cgstAmount).toFixed(2),
      order.sgstRate.toFixed(2),
      (order.sgstAmountInr ?? order.sgstAmount).toFixed(2),
      order.igstRate.toFixed(2),
      (order.igstAmountInr ?? order.igstAmount).toFixed(2),
      order.inrEquivalentAmount.toFixed(2),
      order.invoiceType,
      order.id,
    ]);

    const stamp = new Date().toISOString().slice(0, 10);
    return buildCsvResponse(headers, rows, `vyoma-gst-tax-summary-${stamp}.csv`);
  } catch (err) {
    console.error('GST report export error:', err);
    return NextResponse.json({ error: 'Failed to export GST tax summary' }, { status: 500 });
  }
}
