import { Suspense } from 'react';
import prisma from '@/lib/prisma';
import { revalidatePath } from 'next/cache';
import { requireStaff } from '@/lib/auth';
import {
  getUnsettledPaidOrdersSummary,
  reconcileBankStatementCsv,
  reconcileSingleSettlementWithBank,
  repairPreFixSettlementRows,
  syncRazorpaySettlements,
} from '@/lib/settlements';
import SettlementsClient from './SettlementsClient';
import { TableSectionSkeleton } from '../components/AdminSkeletons';

export const dynamic = 'force-dynamic';

export default async function AdminSettlementsPage() {
  await requireStaff('billing');

  return (
    <Suspense fallback={<TableSectionSkeleton rows={8} kpiCount={4} />}>
      <SettlementsContent />
    </Suspense>
  );
}

async function SettlementsContent() {
  await repairPreFixSettlementRows();

  const [rawSettlements, unsettledRaw] = await Promise.all([
    prisma.gatewaySettlement.findMany({
      orderBy: { settlementDate: 'desc' },
      include: {
        items: {
          orderBy: { settledAt: 'asc' },
        },
      },
    }),
    getUnsettledPaidOrdersSummary(),
  ]);

  const settlements = rawSettlements.map((s) => ({
    id: s.id,
    settlementId: s.settlementId,
    utr: s.utr,
    settlementDate: s.settlementDate.toISOString(),
    status: s.status,
    currency: s.currency,
    grossAmount: s.grossAmount,
    gatewayFee: s.gatewayFee,
    gstOnFee: s.gstOnFee,
    netDeposit: s.netDeposit,
    orderCount: s.orderCount,
    bankStatementUtr: s.bankStatementUtr,
    bankDepositAmount: s.bankDepositAmount,
    bankCreditDate: s.bankCreditDate ? s.bankCreditDate.toISOString() : null,
    reconciliationStatus: s.reconciliationStatus,
    varianceAmount: s.varianceAmount,
    reconciliationNotes: s.reconciliationNotes,
    items: s.items.map((item) => ({
      id: item.id,
      razorpayEntityId: item.razorpayEntityId,
      entityType: item.entityType,
      razorpayOrderId: item.razorpayOrderId,
      platformOrderId: item.platformOrderId,
      invoiceNumber: item.invoiceNumber,
      grossAmount: item.grossAmount,
      gatewayFee: item.gatewayFee,
      gstOnFee: item.gstOnFee,
      netAmount: item.netAmount,
      method: item.method,
    })),
  }));

  const unsettledOrders = unsettledRaw.map((u) => ({
    platformOrderId: u.platformOrderId,
    invoiceNumber: u.invoiceNumber,
    razorpayPaymentId: u.razorpayPaymentId,
    amount: u.amount,
    createdAt: u.createdAt.toISOString(),
  }));

  async function syncGatewaySettlementsAction(monthsBack: number) {
    "use server";
    await requireStaff('billing');
    try {
      const res = await syncRazorpaySettlements({ monthsBack });
      const { invalidateFinancialLedgerCache } = await import('@/lib/financial-ledger');
      invalidateFinancialLedgerCache();
      revalidatePath('/admin/settlements');
      revalidatePath('/admin/orders');
      revalidatePath('/admin/forex-report');
      return {
        success: true,
        message: `Synced ${res.syncedCount} settlement batch(es) and ${res.reconItemsCount} recon transaction(s) from Razorpay (${res.matchedOrdersCount} linked to platform orders).`,
      };
    } catch (err: any) {
      return {
        success: false,
        error: err?.error?.description || err?.message || 'Failed to fetch settlements from Razorpay.',
      };
    }
  }

  async function uploadBankStatementAction(fd: FormData) {
    "use server";
    await requireStaff('billing');
    try {
      const file = fd.get('bankCsvFile') as File | null;
      const pasted = ((fd.get('bankCsvText') as string) || '').trim();
      const csvText =
        file && typeof file.size === 'number' && file.size > 0
          ? await file.text()
          : pasted;

      if (!csvText) {
        return { success: false, error: 'Please select a CSV file or paste bank statement rows.' };
      }

      const res = await reconcileBankStatementCsv(csvText);
      revalidatePath('/admin/settlements');
      return {
        success: true,
        message: `Parsed ${res.parsedBankRows} bank deposit row(s): ${res.matchedCount} matched 100%, ${res.mismatchCount} mismatch(es), ${res.pendingCount} pending.`,
      };
    } catch (err: any) {
      return {
        success: false,
        error: err?.message || 'Failed to parse or match bank statement CSV.',
      };
    }
  }

  async function reconcileManualAction(fd: FormData) {
    "use server";
    await requireStaff('billing');
    try {
      const settlementId = ((fd.get('settlementId') as string) || '').trim();
      const bankStatementUtr = ((fd.get('bankStatementUtr') as string) || '').trim();
      const bankDepositAmount = Number(fd.get('bankDepositAmount'));
      const bankCreditDate = ((fd.get('bankCreditDate') as string) || '').trim();
      const notes = ((fd.get('notes') as string) || '').trim();

      if (!settlementId || !Number.isFinite(bankDepositAmount)) {
        return { success: false, error: 'Settlement ID and valid Bank Deposit Amount are required.' };
      }

      const updated = await reconcileSingleSettlementWithBank({
        settlementId,
        bankStatementUtr,
        bankDepositAmount,
        bankCreditDate,
        notes,
      });
      revalidatePath('/admin/settlements');

      return {
        success: true,
        message: `Settlement ${settlementId} marked ${updated.reconciliationStatus} (Variance: ₹${updated.varianceAmount.toFixed(2)}).`,
      };
    } catch (err: any) {
      return {
        success: false,
        error: err?.message || 'Failed to update settlement match.',
      };
    }
  }

  return (
    <SettlementsClient
      settlements={settlements}
      unsettledOrders={unsettledOrders}
      syncGatewaySettlements={syncGatewaySettlementsAction}
      uploadBankStatement={uploadBankStatementAction}
      reconcileManualSettlement={reconcileManualAction}
    />
  );
}
