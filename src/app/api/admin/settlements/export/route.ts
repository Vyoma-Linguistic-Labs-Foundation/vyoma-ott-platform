import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { getSessionIdentity } from '@/lib/auth';
import { buildCsvResponse } from '@/lib/csv';
import { repairPreFixSettlementRows } from '@/lib/settlements';

const ALLOWED_ROLES = ['SUPER_ADMIN', 'ADMIN', 'FINANCE'];

export async function GET() {
  try {
    const actor = await getSessionIdentity();
    if (!actor || !ALLOWED_ROLES.includes(actor.role)) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    await repairPreFixSettlementRows();

    const settlements = await prisma.gatewaySettlement.findMany({
      orderBy: { settlementDate: 'desc' },
      include: {
        items: {
          orderBy: { settledAt: 'asc' },
        },
      },
    });

    const headers = [
      'Settlement ID',
      'Razorpay UTR',
      'Settlement Date',
      'Gateway Status',
      'Reconciliation Status',
      'Currency',
      'Total Gross Collected',
      'Gateway Commission Fee',
      'GST on Commission',
      'Net Bank Deposit Amount (Expected)',
      'Bank Statement Deposit Amount',
      'Bank Statement UTR',
      'Bank Credit Date',
      'Variance Amount',
      'Orders Count',
      'Platform Order IDs Included',
      'Invoice Numbers Included',
      'Razorpay Payment IDs',
      'Reconciliation Notes',
    ];

    const rows = settlements.map((s) => {
      const platformOrderIds = s.items.map((i) => i.platformOrderId || i.razorpayOrderId || i.razorpayEntityId).filter(Boolean).join('; ');
      const invoiceNumbers = s.items.map((i) => i.invoiceNumber).filter(Boolean).join('; ');
      const paymentIds = s.items.map((i) => i.razorpayEntityId).filter(Boolean).join('; ');

      return [
        s.settlementId,
        s.utr || '',
        s.settlementDate.toISOString(),
        s.status,
        s.reconciliationStatus,
        s.currency,
        s.grossAmount.toFixed(2),
        s.gatewayFee.toFixed(2),
        s.gstOnFee.toFixed(2),
        s.netDeposit.toFixed(2),
        s.bankDepositAmount != null ? s.bankDepositAmount.toFixed(2) : '',
        s.bankStatementUtr || '',
        s.bankCreditDate ? s.bankCreditDate.toISOString() : '',
        s.varianceAmount.toFixed(2),
        s.orderCount || s.items.length,
        platformOrderIds,
        invoiceNumbers,
        paymentIds,
        s.reconciliationNotes || '',
      ];
    });

    const stamp = new Date().toISOString().slice(0, 10);
    return buildCsvResponse(headers, rows, `vyoma-settlement-reconciliation-${stamp}.csv`);
  } catch (err) {
    console.error('Settlements export error:', err);
    return NextResponse.json({ error: 'Failed to export settlement report' }, { status: 500 });
  }
}
