import { matchesFinanceSearch } from './finance-search.mjs';

export type LifecyclePlanStatus = 'ACTIVE' | 'EXPIRED' | 'CANCELLED' | 'HALTED';
export type LifecycleAutoRenewStatus = 'ENABLED' | 'CANCELLED' | 'DISABLED';

export interface SubscriptionLifecycleRow {
  eventId: string;
  masterSalesOrderId: string;
  invoiceNumber: string | null;
  subscriptionId: string;
  customerId: string;
  customerName: string;
  customerEmail: string;
  planName: string;
  transitionLabel: string;
  interval: string;
  startDate: string;
  endDate: string | null;
  planStatus: LifecyclePlanStatus;
  nextRenewalDate: string | null;
  autoRenewStatus: LifecycleAutoRenewStatus;
  proratedAmount: number;
  prorationCredit: number;
  prorationNote: string;
  currency: string;
  billedAmount: number;
  changeType: string;
  inMasterSalesReport: boolean;
  createdAt: string;
}

const DAY_MS = 24 * 60 * 60 * 1000;

export function addCycleDays(start: Date, interval: string): Date {
  const days = interval.toUpperCase().includes('YEAR') ? 365 : 30;
  return new Date(start.getTime() + days * DAY_MS);
}

/**
 * Pure builder deriving normalized Subscription Lifecycle fields (Start Date, End Date,
 * Plan Status, Next Renewal Date, Auto-Renew Status, Prorated Upgrade/Downgrade Amount)
 * and validating 1:1 parity with Master Sales Report Order IDs.
 */
export function buildSubscriptionLifecycleRow(input: {
  eventId: string;
  eventType: 'PLAN_UPGRADE' | 'AUTO_RENEWAL' | 'SUBSCRIPTION_CANCELLED';
  sourceId: string;
  createdAt: Date | string;
  meta: Record<string, any>;
  user?: {
    id: string;
    name?: string | null;
    email?: string | null;
    plan?: string | null;
    planInterval?: string | null;
    planStartedAt?: Date | string | null;
    planExpiresAt?: Date | string | null;
    razorpaySubscriptionId?: string | null;
  } | null;
  masterSalesIds: Set<string>;
  masterInvoiceById: Map<string, string | null>;
  now?: Date;
}): SubscriptionLifecycleRow {
  const { meta, user } = input;
  const created = new Date(input.createdAt);
  const now = input.now || new Date();
  const masterSalesOrderId = `sub-${input.eventId}`;

  const rawInterval = String(
    meta.interval || user?.planInterval || 'YEARLY'
  ).toUpperCase();
  const interval = rawInterval.includes('YEAR') ? 'YEARLY' : 'MONTHLY';

  const subscriptionId =
    (typeof meta.subscriptionId === 'string' && meta.subscriptionId.trim()) ||
    user?.razorpaySubscriptionId ||
    `MANUAL-${(user?.id || input.eventId).slice(0, 8)}`;

  const hasMandate = subscriptionId.startsWith('sub_');
  const metaStatus =
    typeof meta.paymentStatus === 'string' ? meta.paymentStatus.trim().toUpperCase() : '';
  const isCancel =
    input.eventType === 'SUBSCRIPTION_CANCELLED' ||
    metaStatus === 'CANCELLED' ||
    metaStatus === 'FAILED';

  const startDt =
    meta.startDate
      ? new Date(meta.startDate)
      : !isCancel
        ? created
        : user?.planStartedAt
          ? new Date(user.planStartedAt)
          : created;

  const endDt =
    meta.endDate
      ? new Date(meta.endDate)
      : isCancel
        ? created
        : addCycleDays(startDt, interval);

  let planStatus: LifecyclePlanStatus;
  if (isCancel) {
    planStatus =
      meta.changeType === 'HALTED' ||
      String(meta.reason || '').toLowerCase().includes('halted')
        ? 'HALTED'
        : 'CANCELLED';
  } else if (endDt.getTime() < now.getTime()) {
    planStatus = 'EXPIRED';
  } else if (user && user.plan === 'FREE' && subscriptionId === user.razorpaySubscriptionId) {
    planStatus = 'CANCELLED';
  } else {
    planStatus = 'ACTIVE';
  }

  let autoRenewStatus: LifecycleAutoRenewStatus;
  if (planStatus === 'CANCELLED' || planStatus === 'HALTED') {
    autoRenewStatus = 'CANCELLED';
  } else if (
    typeof meta.autoRenew === 'boolean'
      ? meta.autoRenew && planStatus === 'ACTIVE'
      : hasMandate && planStatus === 'ACTIVE'
  ) {
    autoRenewStatus = 'ENABLED';
  } else {
    autoRenewStatus = 'DISABLED';
  }

  const nextRenewalDt =
    meta.nextRenewalDate && autoRenewStatus === 'ENABLED'
      ? new Date(meta.nextRenewalDate)
      : autoRenewStatus === 'ENABLED'
        ? endDt
        : null;

  const billedAmount = Number(meta.amount || 0);
  const prorationCredit = Number(meta.prorationCredit || 0);
  const isProrated = Boolean(meta.prorated);

  let proratedAmount = 0;
  let prorationNote = 'Standard Cycle';
  if (isCancel) {
    proratedAmount = prorationCredit ? -Math.abs(prorationCredit) : 0;
    prorationNote = `Cancelled / Downgraded (${meta.previousPlan || 'PAID'} → FREE)`;
  } else if (isProrated || meta.changeType === 'PRORATED_UPGRADE') {
    proratedAmount = billedAmount;
    prorationNote =
      prorationCredit > 0
        ? `Prorated Upgrade (${meta.from || 'GOLD'} → ${meta.to || 'PLATINUM'}, Credit ${prorationCredit.toFixed(2)})`
        : `Upgrade (${meta.from || 'GOLD'} → ${meta.to || 'PLATINUM'})`;
  } else if (input.eventType === 'AUTO_RENEWAL') {
    prorationNote = 'Auto-Renewal Cycle';
  } else if (meta.changeType === 'ADMIN_PLAN_CHANGE' || meta.changeType === 'ADMIN_ACTIVATION') {
    prorationNote = 'Admin Plan Update';
  }

  const planTier = isCancel
    ? `FREE (from ${meta.previousPlan || 'PAID'})`
    : `${meta.to || meta.plan || user?.plan || 'MEMBERSHIP'} ${interval}`;

  const changeType =
    typeof meta.changeType === 'string'
      ? meta.changeType
      : isCancel
        ? 'CANCELLED'
        : input.eventType === 'AUTO_RENEWAL'
          ? 'AUTO_RENEWAL'
          : isProrated
            ? 'PRORATED_UPGRADE'
            : 'NEW_SUBSCRIPTION';

  const inMasterSalesReport = input.masterSalesIds.has(masterSalesOrderId);
  const invoiceNumber =
    input.masterInvoiceById.get(masterSalesOrderId) ??
    (typeof meta.invoiceNumber === 'string' ? meta.invoiceNumber : null);

  return {
    eventId: input.eventId,
    masterSalesOrderId,
    invoiceNumber,
    subscriptionId,
    customerId: user?.id || 'UNKNOWN',
    customerName: user?.name || meta.name || 'Subscriber',
    customerEmail: user?.email || meta.email || 'N/A',
    planName: planTier,
    transitionLabel: input.sourceId || planTier,
    interval,
    startDate: startDt.toISOString(),
    endDate: endDt ? endDt.toISOString() : null,
    planStatus,
    nextRenewalDate: nextRenewalDt ? nextRenewalDt.toISOString() : null,
    autoRenewStatus,
    proratedAmount,
    prorationCredit,
    prorationNote,
    currency: typeof meta.currency === 'string' ? meta.currency : 'INR',
    billedAmount,
    changeType,
    inMasterSalesReport,
    createdAt: created.toISOString(),
  };
}

export function filterLifecycleRows(
  rows: SubscriptionLifecycleRow[],
  filters?: { status?: string; changeType?: string; autoRenew?: string; q?: string }
): SubscriptionLifecycleRow[] {
  const status = (filters?.status || 'ALL').toUpperCase();
  const changeType = (filters?.changeType || 'ALL').toUpperCase();
  const autoRenew = (filters?.autoRenew || 'ALL').toUpperCase();
  const q = (filters?.q || '').trim();

  return rows.filter((r) => {
    if (status !== 'ALL' && r.planStatus !== status) return false;
    if (autoRenew !== 'ALL' && r.autoRenewStatus !== autoRenew) return false;
    if (changeType !== 'ALL') {
      if (changeType === 'DOWNGRADE_OR_CANCEL') {
        if (!['CANCELLED', 'HALTED', 'ADMIN_DOWNGRADE_CANCEL'].includes(r.changeType)) {
          return false;
        }
      } else if (r.changeType !== changeType) {
        return false;
      }
    }
    if (q) {
      const matched = matchesFinanceSearch(
        [
          r.subscriptionId,
          r.customerId,
          r.customerName,
          r.customerEmail,
          r.planName,
          r.transitionLabel,
          r.interval,
          r.planStatus,
          r.autoRenewStatus,
          r.changeType,
          r.masterSalesOrderId,
          r.invoiceNumber,
          r.currency,
          r.billedAmount.toFixed(2),
          r.prorationNote,
        ],
        q
      );
      if (!matched) return false;
    }
    return true;
  });
}
