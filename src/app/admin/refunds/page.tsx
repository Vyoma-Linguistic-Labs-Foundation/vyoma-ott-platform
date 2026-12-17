import { Suspense } from 'react';
import prisma from '@/lib/prisma';
import { revalidatePath } from 'next/cache';
import { requireStaff } from '@/lib/auth';
import { getUnifiedFinancialOrders } from '@/lib/financial-ledger';
import { issueAdminRefundAndCreditNote } from '@/lib/refunds';
import RefundsClient from './RefundsClient';
import { REFUND_CANCELLED_EVENT, CHARGE_AFTER_REFUND_EVENT, SUBSCRIPTION_REPLACED_EVENT } from '@/lib/subscription-cancel';
import { refundEligibility } from '@/lib/subscription-cancel-rules';
import { TableSectionSkeleton } from '../components/AdminSkeletons';

export const dynamic = 'force-dynamic';

export default async function AdminRefundsPage() {
  await requireStaff('billing');

  return (
    <Suspense fallback={<TableSectionSkeleton rows={8} kpiCount={3} />}>
      <RefundsContent />
    </Suspense>
  );
}

async function RefundsContent() {

  const [rawNotes, allOrders, autopayEvents] = await Promise.all([
    prisma.creditNote.findMany({
      orderBy: [{ refundDate: 'desc' }, { createdAt: 'desc' }],
    }),
    getUnifiedFinancialOrders(),
    prisma.telemetryEvent.findMany({
      where: { eventType: { in: [REFUND_CANCELLED_EVENT, CHARGE_AFTER_REFUND_EVENT, SUBSCRIPTION_REPLACED_EVENT] } },
      orderBy: { createdAt: 'desc' },
      take: 200,
      select: { eventType: true, sourceId: true, metadata: true, createdAt: true },
    }),
  ]);

  // Auto-pay that needs a person: a cancel that failed (and never succeeded later) or a charge after refund
  const stoppedOk = new Set<string>();
  for (const e of autopayEvents) {
    if (e.eventType === CHARGE_AFTER_REFUND_EVENT) continue;
    try { if (JSON.parse(e.metadata || '{}').cancelled === true && e.sourceId) stoppedOk.add(e.sourceId); } catch {}
  }
  const autopayAlerts = autopayEvents
    .filter((e) => e.eventType === CHARGE_AFTER_REFUND_EVENT || (e.sourceId && !stoppedOk.has(e.sourceId)))
    .map((e) => {
      let meta: any = {};
      try { meta = JSON.parse(e.metadata || '{}'); } catch {}
      return {
        key: `${e.eventType}-${e.sourceId}-${e.createdAt.toISOString()}`,
        when: e.createdAt.toISOString().slice(0, 16).replace('T', ' '),
        text: e.eventType === CHARGE_AFTER_REFUND_EVENT
          ? `Stopped (${meta.stoppedBecause || 'refunded'}) subscription ${e.sourceId} was charged again (payment ${meta.paymentId || '?'}). Refund that payment; no plan was granted.`
          : e.eventType === SUBSCRIPTION_REPLACED_EVENT
            ? `Old auto-pay ${e.sourceId} could not be stopped after the member changed plan (${meta.error || 'unknown error'}). Cancel it in the Razorpay dashboard.`
            : `Auto-pay ${e.sourceId} could not be stopped after refund ${meta.creditNoteNumber || ''}: ${meta.error || 'unknown error'}. Cancel it in the Razorpay dashboard.`,
      };
    });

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

  const candidates = allOrders
    .filter((o) => o.paymentStatus !== 'CANCELLED' && o.amount - (refundedTotalsByOrder.get(o.id) || 0) > 0.01)
    .slice(0, 500);

  // Policy check per order: last learning activity per user, and each user's first subscription
  const userIds = [...new Set(candidates.map((o) => o.user?.id).filter((id): id is string => Boolean(id)))];
  const lastActivity = new Map<string, Date>();
  if (userIds.length > 0) {
    const rows = await prisma.progress.groupBy({ by: ['userId'], where: { userId: { in: userIds } }, _max: { updatedAt: true } });
    for (const r of rows) if (r._max.updatedAt) lastActivity.set(r.userId, r._max.updatedAt);
  }
  const firstSubscription = new Map<string, number>();
  for (const o of allOrders) {
    if (o.type !== 'SUBSCRIPTION' || !o.user?.id || o.amount <= 0) continue;
    const t = new Date(o.createdAt).getTime();
    if (!firstSubscription.has(o.user.id) || t < firstSubscription.get(o.user.id)!) firstSubscription.set(o.user.id, t);
  }

  const refundableOrders = candidates
    .map((o) => {
      const remaining = Math.max(0, o.amount - (refundedTotalsByOrder.get(o.id) || 0));
      const createdAt = new Date(o.createdAt);
      const uid = o.user?.id || '';
      const eligibility = refundEligibility({
        type: o.type,
        productName: o.productName,
        createdAt,
        usedSincePurchase: (lastActivity.get(uid)?.getTime() ?? 0) >= createdAt.getTime(),
        isFirstSubscription: firstSubscription.get(uid) === createdAt.getTime(),
      });
      return {
        eligibility,
        id: o.id,
        invoiceNumber: o.invoiceNumber,
        amount: remaining,
        currency: o.currency,
        razorpayPaymentId: o.razorpayPaymentId,
        label: `${eligibility.code === 'OUTSIDE' ? '' : '✅ '}${o.invoiceNumber || o.id} — ${o.user?.email || 'Customer'} (${o.currency} ${remaining.toFixed(2)})`,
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

      // Subscription refunds also stop Razorpay auto-pay: say whether that worked
      const stops = await prisma.telemetryEvent.findMany({
        where: { eventType: REFUND_CANCELLED_EVENT, metadata: { contains: `"creditNoteNumber":"${note.creditNoteNumber}"` } },
        select: { sourceId: true, metadata: true },
      });
      const autopay = stops.map((e) => {
        const ok = (() => { try { return JSON.parse(e.metadata || '{}').cancelled === true; } catch { return false; } })();
        return ok ? `Auto-pay ${e.sourceId} stopped.` : `⚠ Could not stop auto-pay ${e.sourceId}: cancel it in the Razorpay dashboard now.`;
      }).join(' ');

      const { invalidateFinancialLedgerCache } = await import('@/lib/financial-ledger');
      invalidateFinancialLedgerCache();
      revalidatePath('/admin/refunds');
      revalidatePath('/admin/orders');
      revalidatePath('/admin/gst-report');
      revalidatePath('/admin/forex-report');
      revalidatePath('/admin/reports');
      return {
        success: true,
        message: `Issued Credit Note ${note.creditNoteNumber} (${note.currency} ${note.refundAmount.toFixed(2)}, Gateway Ref: ${note.gatewayRefundId}).${autopay ? ` ${autopay}` : ''}`,
      };
    } catch (err: any) {
      return {
        success: false,
        error: err?.error?.description || err?.message || 'Failed to issue refund.',
      };
    }
  }

  return (
    <>
      {autopayAlerts.length > 0 && (
        <div role="alert" style={{ margin: '0 0 20px', padding: '16px 20px', borderRadius: 12, background: 'rgba(255,77,79,0.1)', border: '1px solid rgba(255,77,79,0.4)', color: '#ffb3b3' }}>
          <strong style={{ color: '#ff6b6b' }}>Auto-pay needs attention ({autopayAlerts.length})</strong>
          <ul style={{ margin: '8px 0 0', paddingLeft: 18, fontSize: '0.85rem', lineHeight: 1.6 }}>
            {autopayAlerts.map((a) => <li key={a.key}>{a.when} UTC · {a.text}</li>)}
          </ul>
        </div>
      )}
    <RefundsClient
      creditNotes={creditNotes}
      refundableOrders={refundableOrders}
      issueRefund={issueRefundAction}
    />
    </>
  );
}
