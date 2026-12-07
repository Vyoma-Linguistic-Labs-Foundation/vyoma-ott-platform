import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { getSessionIdentity } from '@/lib/auth';
import { buildCsvResponse } from '@/lib/csv';

const ALLOWED_ROLES = ['SUPER_ADMIN', 'ADMIN', 'FINANCE'];

export async function GET() {
  try {
    const actor = await getSessionIdentity();
    if (!actor || !ALLOWED_ROLES.includes(actor.role)) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const creditNotes = await prisma.creditNote.findMany({
      orderBy: [{ refundDate: 'desc' }, { createdAt: 'desc' }],
    });

    const headers = [
      'Refund ID',
      'Credit Note Number',
      'Original Order ID',
      'Original Invoice Number',
      'Refund Date',
      'Customer Name',
      'Customer Email',
      'Customer GSTIN',
      'Place of Supply',
      'Currency',
      'Refund Amount',
      'INR Refund Amount',
      'Taxable Reversed (INR)',
      'CGST Rate %',
      'CGST Reversed',
      'SGST Rate %',
      'SGST Reversed',
      'IGST Rate %',
      'IGST Reversed',
      'Total Tax Reversed',
      'Reason for Refund',
      'Gateway Refund Ref ID',
      'Gateway Payment ID',
      'Acquirer RRN / ARN',
      'Status',
    ];

    const rows = creditNotes.map((cn) => {
      const totalTaxReversed = cn.cgstReversed + cn.sgstReversed + cn.igstReversed;
      return [
        cn.id,
        cn.creditNoteNumber,
        cn.originalOrderId,
        cn.originalInvoiceNumber || '',
        cn.refundDate.toISOString(),
        cn.customerName || '',
        cn.customerEmail || '',
        cn.customerGstin || '',
        cn.placeOfSupply || '',
        cn.currency,
        cn.refundAmount.toFixed(2),
        cn.inrRefundAmount.toFixed(2),
        cn.taxableReversed.toFixed(2),
        cn.cgstRate.toFixed(2),
        cn.cgstReversed.toFixed(2),
        cn.sgstRate.toFixed(2),
        cn.sgstReversed.toFixed(2),
        cn.igstRate.toFixed(2),
        cn.igstReversed.toFixed(2),
        totalTaxReversed.toFixed(2),
        cn.reason,
        cn.gatewayRefundId || '',
        cn.gatewayPaymentId || '',
        cn.acquirerRrn || '',
        cn.status,
      ];
    });

    const stamp = new Date().toISOString().slice(0, 10);
    return buildCsvResponse(headers, rows, `vyoma-refunds-credit-notes-${stamp}.csv`);
  } catch (err) {
    console.error('Refunds export error:', err);
    return NextResponse.json({ error: 'Failed to export refunds report' }, { status: 500 });
  }
}
