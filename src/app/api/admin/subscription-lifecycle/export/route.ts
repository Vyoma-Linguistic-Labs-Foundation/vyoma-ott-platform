import { NextResponse } from 'next/server';
import { getSessionIdentity } from '@/lib/auth';
import { buildCsvResponse } from '@/lib/csv';
import { getSubscriptionLifecycleReport } from '@/lib/subscription-lifecycle-loader';
import { filterLifecycleRows } from '@/lib/subscription-lifecycle';

const ALLOWED_ROLES = ['SUPER_ADMIN', 'ADMIN', 'FINANCE'];

export async function GET(req: Request) {
  try {
    const actor = await getSessionIdentity();
    if (!actor || !ALLOWED_ROLES.includes(actor.role)) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const status = searchParams.get('status') || 'ALL';
    const changeType = searchParams.get('changeType') || 'ALL';
    const autoRenew = searchParams.get('autoRenew') || 'ALL';
    const q = searchParams.get('q') || '';

    const { rows } = await getSubscriptionLifecycleReport();
    const filtered = filterLifecycleRows(rows, { status, changeType, autoRenew, q });

    const headers = [
      'Subscription ID',
      'Customer ID',
      'Customer Name',
      'Customer Email',
      'Plan Name',
      'Lifecycle Event Type',
      'Start Date',
      'End Date',
      'Plan Status',
      'Next Renewal Date',
      'Auto-Renew Status',
      'Prorated Upgrade/Downgrade Amount',
      'Unused Credit Applied',
      'Currency',
      'Billed Amount',
      'Proration Notes',
      'Master Sales Order ID',
      'Invoice Number',
      'Master Sales Parity',
    ];

    const csvRows = filtered.map((r) => [
      r.subscriptionId,
      r.customerId,
      r.customerName,
      r.customerEmail,
      r.planName,
      r.changeType,
      new Date(r.startDate).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }),
      r.endDate ? new Date(r.endDate).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }) : '',
      r.planStatus,
      r.nextRenewalDate
        ? new Date(r.nextRenewalDate).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' })
        : '',
      r.autoRenewStatus,
      r.proratedAmount.toFixed(2),
      r.prorationCredit.toFixed(2),
      r.currency,
      r.billedAmount.toFixed(2),
      r.prorationNote,
      r.masterSalesOrderId,
      r.invoiceNumber || '',
      r.inMasterSalesReport ? 'MATCHED' : 'UNMATCHED',
    ]);

    const stamp = new Date().toISOString().slice(0, 10);
    return buildCsvResponse(headers, csvRows, `vyoma-subscription-lifecycle-${stamp}.csv`);
  } catch (err) {
    console.error('Subscription lifecycle export error:', err);
    return NextResponse.json({ error: 'Failed to export subscription lifecycle' }, { status: 500 });
  }
}
