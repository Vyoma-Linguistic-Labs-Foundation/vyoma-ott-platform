import prisma from '@/lib/prisma';
import { revalidatePath } from 'next/cache';
import { requireStaff } from '@/lib/auth';
import { getUnifiedFinancialOrders } from '@/lib/financial-ledger';
import { issueAdminRefundAndCreditNote } from '@/lib/refunds';
import RefundsClient from './RefundsClient';

export const dynamic = 'force-dynamic';

export default async function AdminRefundsPage() {
  await requireStaff('billing');

  const [rawNotes, allOrders] = await Promise.all([
    prisma.creditNote.findMany({
      orderBy: [{ refundDate: 'desc' }, { createdAt: 'desc' }],
    }),
    getUnifiedFinancialOrders(),
  ]);

  const creditNotes = rawNotes.map((cn) => ({
    id: cn.id,
    creditNoteNumber: cn.creditNoteNumber,
    refundDate: cn.refundDate.toISOString(),
    originalOrderId: cn.originalOrderId,
    originalOrderType: cn.originalOrderType,
    originalInvoiceNumber: cn.originalInvoiceNumber,
    customerName: cn.customerName,
    customerEmail: cn.customerEmail,
    customerGstin: cn.customerGstin,
    placeOfSupply: cn.placeOfSupply,
    currency: cn.currency,
    exchangeRate: cn.exchangeRate,
    refundAmount: cn.refundAmount,
    inrRefundAmount: cn.inrRefundAmount,
    taxableReversed: cn.taxableReversed,
    cgstRate: cn.cgstRate,
    cgstReversed: cn.cgstReversed,
    sgstRate: cn.sgstRate,
    sgstReversed: cn.sgstReversed,
    igstRate: cn.igstRate,
    igstReversed: cn.igstReversed,
    reason: cn.reason,
    gatewayRefundId: cn.gatewayRefundId,
    gatewayPaymentId: cn.gatewayPaymentId,
    acquirerRrn: cn.acquirerRrn,
    status: cn.status,
  }));

  const refundedTotalsByOrder = new Map<string, number>();
  for (const cn of rawNotes) {
    refundedTotalsByOrder.set(
      cn.originalOrderId,
      (refundedTotalsByOrder.get(cn.originalOrderId) || 0) + cn.refundAmount
    );
  }

  const refundableOrders = allOrders
    .filter((o) => o.amount - (refundedTotalsByOrder.get(o.id) || 0) > 0.01)
    .slice(0, 150)
    .map((o) => {
      const remaining = Math.max(0, o.amount - (refundedTotalsByOrder.get(o.id) || 0));
      return {
        id: o.id,
        invoiceNumber: o.invoiceNumber,
        amount: remaining,
        currency: o.currency,
        razorpayPaymentId: o.razorpayPaymentId,
        label: `${o.invoiceNumber || o.id} — ${o.user?.email || 'Customer'} (${o.currency} ${remaining.toFixed(2)})`,
      };
    });

  async function issueRefundAction(fd: FormData) {
    "use server";
    await requireStaff('billing');
    try {
      const originalOrderId = ((fd.get('originalOrderId') as string) || '').trim();
      const rawAmount = ((fd.get('refundAmount') as string) || '').trim();
      const reason = ((fd.get('reason') as string) || '').trim();
      const executeGatewayRefund = fd.get('executeGatewayRefund') === 'true';

      if (!originalOrderId || !reason) {
        return { success: false, error: 'Order and Refund Reason are required.' };
      }

      const refundAmount = rawAmount ? Number(rawAmount) : undefined;
      if (rawAmount && (!Number.isFinite(refundAmount) || (refundAmount || 0) <= 0)) {
        return { success: false, error: 'Enter a valid positive refund amount.' };
      }

      const note = await issueAdminRefundAndCreditNote({
        originalOrderId,
        refundAmount,
        reason,
        executeGatewayRefund,
      });

      revalidatePath('/admin/refunds');
      revalidatePath('/admin/orders');
      return {
        success: true,
        message: `Issued Credit Note ${note.creditNoteNumber} (${note.currency} ${note.refundAmount.toFixed(2)}, Gateway Ref: ${note.gatewayRefundId}).`,
      };
    } catch (err: any) {
      return {
        success: false,
        error: err?.error?.description || err?.message || 'Failed to issue refund.',
      };
    }
  }

  return (
    <RefundsClient
      creditNotes={creditNotes}
      refundableOrders={refundableOrders}
      issueRefund={issueRefundAction}
    />
  );
}
