"use client";

import { Fragment, useMemo, useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import AdminPagination from '../components/AdminPagination';
import { matchesFinanceSearch, paginateList } from '@/lib/order-filters';

export interface SerializedSettlementItem {
  id: string;
  razorpayEntityId: string;
  entityType: string;
  razorpayOrderId: string | null;
  platformOrderId: string | null;
  invoiceNumber: string | null;
  grossAmount: number;
  gatewayFee: number;
  gstOnFee: number;
  netAmount: number;
  method: string | null;
}

export interface SerializedSettlement {
  id: string;
  settlementId: string;
  utr: string | null;
  settlementDate: string;
  status: string;
  currency: string;
  grossAmount: number;
  gatewayFee: number;
  gstOnFee: number;
  netDeposit: number;
  orderCount: number;
  bankStatementUtr: string | null;
  bankDepositAmount: number | null;
  bankCreditDate: string | null;
  reconciliationStatus: string;
  varianceAmount: number;
  reconciliationNotes: string | null;
  items: SerializedSettlementItem[];
}

export interface UnsettledOrderItem {
  platformOrderId: string;
  invoiceNumber: string | null;
  razorpayPaymentId: string;
  amount: number;
  createdAt: string;
}

interface SettlementsClientProps {
  settlements: SerializedSettlement[];
  unsettledOrders: UnsettledOrderItem[];
  syncGatewaySettlements: (monthsBack: number) => Promise<{
    success: boolean;
    message?: string;
    error?: string;
  }>;
  uploadBankStatement: (fd: FormData) => Promise<{
    success: boolean;
    message?: string;
    error?: string;
  }>;
  reconcileManualSettlement: (fd: FormData) => Promise<{
    success: boolean;
    message?: string;
    error?: string;
  }>;
}

export default function SettlementsClient({
  settlements,
  unsettledOrders,
  syncGatewaySettlements,
  uploadBankStatement,
  reconcileManualSettlement,
}: SettlementsClientProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [monthsBack, setMonthsBack] = useState(6);
  const [banner, setBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [csvText, setCsvText] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [settlementPage, setSettlementPage] = useState(1);
  const [unsettledPage, setUnsettledPage] = useState(1);

  const filteredSettlements = useMemo(() => {
    if (!searchQuery.trim()) return settlements;
    return settlements.filter((s) =>
      matchesFinanceSearch(
        [
          s.settlementId,
          s.utr,
          s.status,
          s.reconciliationStatus,
          s.bankStatementUtr,
          s.reconciliationNotes,
          s.netDeposit.toFixed(2),
          s.grossAmount.toFixed(2),
          ...s.items.flatMap((i) => [
            i.invoiceNumber,
            i.platformOrderId,
            i.razorpayEntityId,
            i.razorpayOrderId,
            i.method,
          ]),
        ],
        searchQuery
      )
    );
  }, [settlements, searchQuery]);

  const filteredUnsettled = useMemo(() => {
    if (!searchQuery.trim()) return unsettledOrders;
    return unsettledOrders.filter((u) =>
      matchesFinanceSearch(
        [u.invoiceNumber, u.platformOrderId, u.razorpayPaymentId, u.amount.toFixed(2)],
        searchQuery
      )
    );
  }, [unsettledOrders, searchQuery]);

  const pagedSettlements = paginateList(filteredSettlements, settlementPage, 25);
  const pagedUnsettled = paginateList(filteredUnsettled, unsettledPage, 50);

  const totals = settlements.reduce(
    (acc, s) => {
      acc.gross += s.grossAmount;
      acc.fee += s.gatewayFee;
      acc.gst += s.gstOnFee;
      acc.net += s.netDeposit;
      if (s.reconciliationStatus === 'MATCHED') acc.matched++;
      else if (s.reconciliationStatus === 'MISMATCH') acc.mismatch++;
      else acc.pending++;
      return acc;
    },
    { gross: 0, fee: 0, gst: 0, net: 0, matched: 0, mismatch: 0, pending: 0 }
  );

  const handleSync = () => {
    setBanner(null);
    startTransition(async () => {
      const res = await syncGatewaySettlements(monthsBack);
      if (res.success) {
        setBanner({ type: 'success', text: res.message || 'Settlements synced successfully.' });
        router.refresh();
      } else {
        setBanner({ type: 'error', text: res.error || 'Failed to sync Razorpay settlements.' });
      }
    });
  };

  const handleBankCsvSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setBanner(null);
    const fd = new FormData(e.currentTarget);
    startTransition(async () => {
      const res = await uploadBankStatement(fd);
      if (res.success) {
        setBanner({ type: 'success', text: res.message || 'Bank statement reconciled.' });
        setCsvText('');
        router.refresh();
      } else {
        setBanner({ type: 'error', text: res.error || 'Failed to reconcile bank statement.' });
      }
    });
  };

  const handleManualReconcile = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setBanner(null);
    const fd = new FormData(e.currentTarget);
    startTransition(async () => {
      const res = await reconcileManualSettlement(fd);
      if (res.success) {
        setBanner({ type: 'success', text: res.message || 'Settlement updated.' });
        setEditingId(null);
        router.refresh();
      } else {
        setBanner({ type: 'error', text: res.error || 'Failed to update settlement match.' });
      }
    });
  };

  const statusBadge = (status: string) => {
    if (status === 'MATCHED') {
      return {
        label: '100% MATCHED',
        bg: 'rgba(70, 211, 105, 0.14)',
        color: '#46d369',
        border: '1px solid rgba(70, 211, 105, 0.35)',
      };
    }
    if (status === 'MISMATCH') {
      return {
        label: 'MISMATCH ALERT',
        bg: 'rgba(239, 68, 68, 0.14)',
        color: '#f87171',
        border: '1px solid rgba(239, 68, 68, 0.35)',
      };
    }
    return {
      label: 'PENDING BANK MATCH',
      bg: 'rgba(245, 158, 11, 0.14)',
      color: '#fbbf24',
      border: '1px solid rgba(245, 158, 11, 0.35)',
    };
  };

  return (
    <div style={{ fontFamily: 'system-ui, sans-serif', color: '#fff', paddingBottom: '60px' }}>
      {/* Header */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'flex-end',
          marginBottom: '24px',
          flexWrap: 'wrap',
          gap: '16px',
        }}
      >
        <div>
          <h1 style={{ fontSize: '2rem', fontWeight: 900, margin: 0 }}>
            Gateway Settlements &amp; Payout Reconciliation
          </h1>
          <p style={{ color: '#888', marginTop: '6px', marginBottom: 0 }}>
            100% payout matching across Razorpay settlements, commission + GST, order IDs, and bank statements.
          </p>
        </div>

        <div style={{ display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap' }}>
          <select
            value={monthsBack}
            onChange={(e) => setMonthsBack(Number(e.target.value))}
            disabled={isPending}
            style={{
              background: '#111',
              border: '1px solid #333',
              color: '#fff',
              padding: '10px 12px',
              borderRadius: '8px',
              fontSize: '0.85rem',
            }}
          >
            <option value={1}>Last 1 Month</option>
            <option value={2}>Last 2 Months</option>
            <option value={3}>Last 3 Months</option>
            <option value={6}>Last 6 Months</option>
            <option value={12}>Last 12 Months</option>
            <option value={24}>Last 24 Months</option>
          </select>

          <button
            type="button"
            onClick={handleSync}
            disabled={isPending}
            style={{
              background: '#f26422',
              color: '#fff',
              border: 'none',
              padding: '10px 18px',
              borderRadius: '8px',
              fontWeight: 800,
              cursor: isPending ? 'not-allowed' : 'pointer',
              opacity: isPending ? 0.6 : 1,
            }}
          >
            {isPending ? 'Syncing Razorpay...' : 'Sync Razorpay Settlements'}
          </button>

          <a
            href="/api/admin/settlements/export"
            download
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              background: '#fff',
              color: '#000',
              padding: '10px 18px',
              borderRadius: '8px',
              fontWeight: 800,
              textDecoration: 'none',
            }}
          >
            Export Recon CSV
          </a>
        </div>
      </div>

      {banner && (
        <div
          style={{
            marginBottom: '20px',
            padding: '14px 18px',
            borderRadius: '10px',
            background: banner.type === 'success' ? 'rgba(70, 211, 105, 0.12)' : 'rgba(239, 68, 68, 0.12)',
            border: `1px solid ${banner.type === 'success' ? 'rgba(70, 211, 105, 0.35)' : 'rgba(239, 68, 68, 0.35)'}`,
            color: banner.type === 'success' ? '#46d369' : '#f87171',
            fontWeight: 600,
          }}
        >
          {banner.text}
        </div>
      )}

      {/* KPI Cards */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
          gap: '16px',
          marginBottom: '24px',
        }}
      >
        <div style={{ background: '#111', border: '1px solid #222', borderRadius: '12px', padding: '18px' }}>
          <div style={{ fontSize: '0.75rem', color: '#888', textTransform: 'uppercase', fontWeight: 700 }}>
            Total Gross Collected
          </div>
          <div style={{ fontSize: '1.6rem', fontWeight: 900, marginTop: '6px' }}>
            ₹{totals.gross.toFixed(2)}
          </div>
          <div style={{ fontSize: '0.75rem', color: '#6b7280', marginTop: '4px' }}>
            Across {settlements.length} payout batch(es)
          </div>
        </div>

        <div style={{ background: '#111', border: '1px solid #222', borderRadius: '12px', padding: '18px' }}>
          <div style={{ fontSize: '0.75rem', color: '#888', textTransform: 'uppercase', fontWeight: 700 }}>
            Commission Fee + GST
          </div>
          <div style={{ fontSize: '1.6rem', fontWeight: 900, marginTop: '6px', color: '#fbbf24' }}>
            ₹{(totals.fee + totals.gst).toFixed(2)}
          </div>
          <div style={{ fontSize: '0.75rem', color: '#9ca3af', marginTop: '4px' }}>
            Fee: ₹{totals.fee.toFixed(2)} • GST: ₹{totals.gst.toFixed(2)}
          </div>
        </div>

        <div style={{ background: '#111', border: '1px solid #222', borderRadius: '12px', padding: '18px' }}>
          <div style={{ fontSize: '0.75rem', color: '#888', textTransform: 'uppercase', fontWeight: 700 }}>
            Net Bank Deposit Amount
          </div>
          <div style={{ fontSize: '1.6rem', fontWeight: 900, marginTop: '6px', color: '#46d369' }}>
            ₹{totals.net.toFixed(2)}
          </div>
          <div style={{ fontSize: '0.75rem', color: '#6b7280', marginTop: '4px' }}>
            Gross minus Commission &amp; GST
          </div>
        </div>

        <div style={{ background: '#111', border: '1px solid #222', borderRadius: '12px', padding: '18px' }}>
          <div style={{ fontSize: '0.75rem', color: '#888', textTransform: 'uppercase', fontWeight: 700 }}>
            Payout Bank Matching
          </div>
          <div style={{ fontSize: '1.6rem', fontWeight: 900, marginTop: '6px', color: totals.mismatch > 0 ? '#f87171' : '#38bdf8' }}>
            {totals.matched} Matched / {settlements.length}
          </div>
          <div style={{ fontSize: '0.75rem', color: '#9ca3af', marginTop: '4px' }}>
            {totals.pending} Pending • {totals.mismatch} Mismatch • {unsettledOrders.length} Unsettled
          </div>
        </div>
      </div>

      {/* Bank Statement Reconciliation Uploader */}
      <div
        style={{
          background: '#111',
          border: '1px solid rgba(255,255,255,0.1)',
          borderRadius: '12px',
          padding: '20px',
          marginBottom: '24px',
        }}
      >
        <h3 style={{ margin: '0 0 6px', fontSize: '1.05rem', fontWeight: 800 }}>
          Bank Statement CSV Reconciliation (UTR + Net Deposit Verification)
        </h3>
        <p style={{ color: '#888', fontSize: '0.82rem', margin: '0 0 14px' }}>
          Upload your bank statement CSV (or paste rows with Date, UTR/Narration, Credit/Deposit Amount) to run 100% UTR and payout amount verification.
        </p>
        <form
          onSubmit={handleBankCsvSubmit}
          style={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: '12px', alignItems: 'end' }}
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            <input
              type="file"
              name="bankCsvFile"
              accept=".csv,text/csv"
              style={{
                background: '#000',
                border: '1px solid #333',
                color: '#ccc',
                padding: '8px 10px',
                borderRadius: '8px',
                fontSize: '0.85rem',
              }}
            />
            <textarea
              name="bankCsvText"
              rows={2}
              value={csvText}
              onChange={(e) => setCsvText(e.target.value)}
              placeholder="Or paste CSV rows: Txn Date,Narration,UTR Number,Credit Amount"
              style={{
                background: '#000',
                border: '1px solid #333',
                color: '#ccc',
                padding: '8px 10px',
                borderRadius: '8px',
                fontSize: '0.8rem',
                fontFamily: 'monospace',
                resize: 'vertical',
              }}
            />
          </div>
          <button
            type="submit"
            disabled={isPending}
            style={{
              background: '#2563eb',
              color: '#fff',
              border: 'none',
              padding: '12px 18px',
              borderRadius: '8px',
              fontWeight: 800,
              cursor: isPending ? 'not-allowed' : 'pointer',
              whiteSpace: 'nowrap',
            }}
          >
            Run Bank Match
          </button>
        </form>
      </div>

      {/* Search Settlements & Unsettled Orders */}
      <div
        style={{
          background: '#111',
          border: '1px solid #222',
          borderRadius: '12px',
          padding: '14px 16px',
          marginBottom: '18px',
          display: 'flex',
          gap: '12px',
          alignItems: 'center',
          flexWrap: 'wrap',
        }}
      >
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => {
            setSearchQuery(e.target.value);
            setSettlementPage(1);
            setUnsettledPage(1);
          }}
          placeholder="Search Settlements & Unsettled Orders by Settlement ID, UTR, Invoice #, Order ID, Payment ID, Amount, or Status..."
          style={{
            flex: '1 1 340px',
            background: '#000',
            border: '1px solid #333',
            color: '#fff',
            padding: '9px 12px',
            borderRadius: '8px',
            fontSize: '0.85rem',
          }}
        />
        {searchQuery && (
          <button
            type="button"
            onClick={() => {
              setSearchQuery('');
              setSettlementPage(1);
              setUnsettledPage(1);
            }}
            style={{
              background: '#1f2937',
              color: '#cbd5e1',
              border: '1px solid #374151',
              padding: '8px 12px',
              borderRadius: '8px',
              fontSize: '0.8rem',
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            Clear
          </button>
        )}
        <span style={{ fontSize: '0.8rem', color: '#9ca3af' }}>
          <strong style={{ color: '#fff' }}>{filteredSettlements.length}</strong> batch(es) •{' '}
          <strong style={{ color: '#fff' }}>{filteredUnsettled.length}</strong> unsettled
        </span>
      </div>

      {/* Main Settlements Table */}
      <div
        style={{
          background: '#111',
          border: '1px solid rgba(255,255,255,0.1)',
          borderRadius: '12px',
          overflowX: 'auto',
          marginBottom: '28px',
        }}
      >
        <table style={{ width: '100%', minWidth: '1080px', borderCollapse: 'collapse', textAlign: 'left' }}>
          <thead style={{ background: '#1a1a1a', color: '#888', fontSize: '0.74rem', textTransform: 'uppercase' }}>
            <tr>
              <th style={{ padding: '14px' }}>Settlement ID &amp; UTR</th>
              <th style={{ padding: '14px' }}>Settlement Date</th>
              <th style={{ padding: '14px' }}>Total Gross Collected</th>
              <th style={{ padding: '14px' }}>Gateway Commission Fee</th>
              <th style={{ padding: '14px' }}>GST on Commission</th>
              <th style={{ padding: '14px' }}>Net Bank Deposit Amount</th>
              <th style={{ padding: '14px' }}>Order IDs Included</th>
              <th style={{ padding: '14px' }}>Bank Match Actions</th>
            </tr>
          </thead>
          <tbody>
            {pagedSettlements.pageItems.length === 0 && (
              <tr>
                <td colSpan={8} style={{ padding: '32px', textAlign: 'center', color: '#666' }}>
                  No settlements match your search or none recorded yet. Click &ldquo;Sync Razorpay Settlements&rdquo; or configure the Razorpay `settlement.processed` webhook.
                </td>
              </tr>
            )}
            {pagedSettlements.pageItems.map((s) => {
              const badge = statusBadge(s.reconciliationStatus);
              const isExpanded = expandedId === s.id;
              const isEditing = editingId === s.id;

              return (
                <Fragment key={s.id}>
                  <tr style={{ borderBottom: '1px solid #1d1d1d' }}>
                    <td style={{ padding: '14px', whiteSpace: 'nowrap' }}>
                      <div style={{ fontFamily: 'monospace', fontWeight: 800, fontSize: '0.85rem' }}>
                        {s.settlementId}
                      </div>
                      <div style={{ fontFamily: 'monospace', fontSize: '0.72rem', color: '#9ca3af', marginTop: '3px' }}>
                        UTR: {s.utr || 'Pending UTR'}
                      </div>
                    </td>
                    <td style={{ padding: '14px', whiteSpace: 'nowrap', fontSize: '0.85rem', color: '#d1d5db' }}>
                      {new Date(s.settlementDate).toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata' })}
                      <div style={{ fontSize: '0.7rem', color: '#6b7280', textTransform: 'uppercase' }}>
                        {s.status}
                      </div>
                    </td>
                    <td style={{ padding: '14px', whiteSpace: 'nowrap', fontWeight: 700 }}>
                      ₹{s.grossAmount.toFixed(2)}
                    </td>
                    <td style={{ padding: '14px', whiteSpace: 'nowrap', color: '#fbbf24', fontWeight: 600 }}>
                      ₹{s.gatewayFee.toFixed(2)}
                    </td>
                    <td style={{ padding: '14px', whiteSpace: 'nowrap', color: '#fbbf24', fontWeight: 600 }}>
                      ₹{s.gstOnFee.toFixed(2)}
                      {s.gstOnFee === 0 && s.gatewayFee > 0 && (
                        <div style={{ fontSize: '0.68rem', color: '#6b7280', fontWeight: 500 }}>
                          Not split by Razorpay
                        </div>
                      )}
                    </td>
                    <td style={{ padding: '14px', whiteSpace: 'nowrap' }}>
                      <div style={{ fontWeight: 900, color: '#46d369', fontSize: '0.95rem' }}>
                        ₹{s.netDeposit.toFixed(2)}
                      </div>
                      <span
                        style={{
                          display: 'inline-block',
                          marginTop: '4px',
                          fontSize: '0.68rem',
                          fontWeight: 800,
                          padding: '2px 7px',
                          borderRadius: '4px',
                          background: badge.bg,
                          color: badge.color,
                          border: badge.border,
                        }}
                      >
                        {badge.label}
                      </span>
                      {s.bankDepositAmount != null && (
                        <div style={{ fontSize: '0.7rem', color: '#9ca3af', marginTop: '3px' }}>
                          Bank: ₹{s.bankDepositAmount.toFixed(2)}{' '}
                          {s.varianceAmount !== 0 ? `(Var: ₹${s.varianceAmount.toFixed(2)})` : ''}
                        </div>
                      )}
                      {s.reconciliationStatus === 'MISMATCH' && s.reconciliationNotes && (
                        <div
                          style={{
                            fontSize: '0.68rem',
                            color: '#fca5a5',
                            marginTop: '4px',
                            maxWidth: '240px',
                            whiteSpace: 'normal',
                          }}
                        >
                          {s.reconciliationNotes}
                        </div>
                      )}
                    </td>
                    <td style={{ padding: '14px', minWidth: '220px' }}>
                      <div style={{ fontSize: '0.8rem', fontWeight: 700 }}>
                        {s.items.length || s.orderCount} Transaction(s)
                        {s.items.length > 0 && (
                          <span style={{ color: '#9ca3af', fontWeight: 500, fontSize: '0.74rem' }}>
                            {' '}
                            ({s.items.filter((i) => Boolean(i.platformOrderId)).length} linked)
                          </span>
                        )}
                      </div>
                      {s.items.length > 0 && (
                        <div style={{ fontSize: '0.72rem', color: '#9ca3af', fontFamily: 'monospace', marginTop: '2px' }}>
                          {s.items
                            .slice(0, 2)
                            .map((i) => i.invoiceNumber || i.platformOrderId || i.razorpayEntityId)
                            .join(', ')}
                          {s.items.length > 2 ? ` +${s.items.length - 2} more` : ''}
                        </div>
                      )}
                      {s.items.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setExpandedId(isExpanded ? null : s.id)}
                          style={{
                            marginTop: '4px',
                            background: 'none',
                            border: 'none',
                            color: '#38bdf8',
                            fontSize: '0.74rem',
                            cursor: 'pointer',
                            padding: 0,
                            fontWeight: 700,
                          }}
                        >
                          {isExpanded ? 'Hide Orders ▲' : 'Inspect All Orders ▼'}
                        </button>
                      )}
                    </td>
                    <td style={{ padding: '14px', whiteSpace: 'nowrap' }}>
                      <button
                        type="button"
                        onClick={() => setEditingId(isEditing ? null : s.id)}
                        style={{
                          background: 'rgba(255,255,255,0.08)',
                          border: '1px solid rgba(255,255,255,0.15)',
                          color: '#fff',
                          fontSize: '0.74rem',
                          padding: '6px 10px',
                          borderRadius: '6px',
                          cursor: 'pointer',
                          fontWeight: 700,
                        }}
                      >
                        {isEditing ? 'Cancel' : 'Verify Bank Credit'}
                      </button>
                    </td>
                  </tr>

                  {isEditing && (
                    <tr key={`${s.id}-edit`} style={{ background: '#0c0c0c', borderBottom: '1px solid #222' }}>
                      <td colSpan={8} style={{ padding: '14px' }}>
                        <form
                          onSubmit={handleManualReconcile}
                          style={{ display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap' }}
                        >
                          <input type="hidden" name="settlementId" value={s.settlementId} />
                          <input
                            type="text"
                            name="bankStatementUtr"
                            defaultValue={s.bankStatementUtr || s.utr || ''}
                            placeholder="Bank Statement UTR"
                            style={{
                              background: '#000',
                              border: '1px solid #333',
                              color: '#fff',
                              padding: '7px 10px',
                              borderRadius: '6px',
                              fontSize: '0.8rem',
                              fontFamily: 'monospace',
                            }}
                          />
                          <input
                            type="number"
                            step="0.01"
                            required
                            name="bankDepositAmount"
                            defaultValue={s.bankDepositAmount ?? s.netDeposit}
                            placeholder="Credited Amount"
                            style={{
                              background: '#000',
                              border: '1px solid #333',
                              color: '#fff',
                              padding: '7px 10px',
                              borderRadius: '6px',
                              fontSize: '0.8rem',
                              width: '150px',
                            }}
                          />
                          <input
                            type="date"
                            name="bankCreditDate"
                            defaultValue={(s.bankCreditDate || s.settlementDate).slice(0, 10)}
                            style={{
                              background: '#000',
                              border: '1px solid #333',
                              color: '#fff',
                              padding: '7px 10px',
                              borderRadius: '6px',
                              fontSize: '0.8rem',
                            }}
                          />
                          <input
                            type="text"
                            name="notes"
                            defaultValue={s.reconciliationNotes || ''}
                            placeholder="Reconciliation Notes"
                            style={{
                              background: '#000',
                              border: '1px solid #333',
                              color: '#fff',
                              padding: '7px 10px',
                              borderRadius: '6px',
                              fontSize: '0.8rem',
                              minWidth: '220px',
                            }}
                          />
                          <button
                            type="submit"
                            disabled={isPending}
                            style={{
                              background: '#46d369',
                              color: '#000',
                              border: 'none',
                              padding: '8px 14px',
                              borderRadius: '6px',
                              fontWeight: 800,
                              cursor: 'pointer',
                              fontSize: '0.8rem',
                            }}
                          >
                            Save Bank Match
                          </button>
                        </form>
                      </td>
                    </tr>
                  )}

                  {isExpanded && (
                    <tr key={`${s.id}-items`} style={{ background: '#090909', borderBottom: '1px solid #222' }}>
                      <td colSpan={8} style={{ padding: '14px 20px' }}>
                        <div style={{ fontSize: '0.78rem', fontWeight: 800, color: '#9ca3af', marginBottom: '8px', textTransform: 'uppercase' }}>
                          Included Orders &amp; Gateway Payments ({s.items.length})
                        </div>
                        <div style={{ width: '100%', overflowX: 'auto' }}>
                        <table style={{ width: '100%', minWidth: '720px', borderCollapse: 'collapse', fontSize: '0.78rem' }}>
                          <thead>
                            <tr style={{ color: '#6b7280', borderBottom: '1px solid #222' }}>
                              <th style={{ padding: '6px' }}>Platform Order ID</th>
                              <th style={{ padding: '6px' }}>Invoice Number</th>
                              <th style={{ padding: '6px' }}>Razorpay Entity / Order</th>
                              <th style={{ padding: '6px' }}>Method / Type</th>
                              <th style={{ padding: '6px', textAlign: 'right' }}>Gross</th>
                              <th style={{ padding: '6px', textAlign: 'right' }}>Commission Fee</th>
                              <th style={{ padding: '6px', textAlign: 'right' }}>GST on Fee</th>
                              <th style={{ padding: '6px', textAlign: 'right' }}>Net Settled</th>
                            </tr>
                          </thead>
                          <tbody>
                            {s.items.map((item) => (
                              <tr key={item.id} style={{ borderBottom: '1px solid #161616' }}>
                                <td style={{ padding: '6px', fontFamily: 'monospace' }}>
                                  {item.platformOrderId || 'Unlinked'}
                                </td>
                                <td style={{ padding: '6px', fontFamily: 'monospace' }}>
                                  {item.platformOrderId ? (
                                    <Link
                                      href={`/admin/invoices/${item.platformOrderId}`}
                                      style={{ color: '#46d369', textDecoration: 'underline' }}
                                    >
                                      {item.invoiceNumber || 'View Invoice'}
                                    </Link>
                                  ) : (
                                    item.invoiceNumber || '-'
                                  )}
                                </td>
                                <td style={{ padding: '6px', fontFamily: 'monospace', color: '#9ca3af' }}>
                                  {item.razorpayEntityId}
                                  {item.razorpayOrderId ? ` (${item.razorpayOrderId})` : ''}
                                </td>
                                <td style={{ padding: '6px', textTransform: 'uppercase', color: '#9ca3af' }}>
                                  {item.method || '-'} • {item.entityType}
                                </td>
                                <td style={{ padding: '6px', textAlign: 'right' }}>₹{item.grossAmount.toFixed(2)}</td>
                                <td style={{ padding: '6px', textAlign: 'right', color: '#fbbf24' }}>
                                  ₹{item.gatewayFee.toFixed(2)}
                                </td>
                                <td style={{ padding: '6px', textAlign: 'right', color: '#fbbf24' }}>
                                  ₹{item.gstOnFee.toFixed(2)}
                                </td>
                                <td style={{ padding: '6px', textAlign: 'right', color: '#46d369', fontWeight: 700 }}>
                                  ₹{item.netAmount.toFixed(2)}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                        </div>
                      </td>
                    </tr>
                  )}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>

      <AdminPagination
        currentPage={pagedSettlements.currentPage}
        totalPages={pagedSettlements.totalPages}
        totalItems={pagedSettlements.totalItems}
        startIndex={pagedSettlements.startIndex}
        endIndex={pagedSettlements.endIndex}
        itemLabel="settlement batches"
        onPageChange={(p) => setSettlementPage(p)}
      />

      {/* Unsettled Paid Orders Waiting Payout */}
      <div
        style={{
          background: '#111',
          border: '1px solid rgba(255,255,255,0.1)',
          borderRadius: '12px',
          padding: '20px',
          marginTop: '24px',
        }}
      >
        <h3 style={{ margin: '0 0 6px', fontSize: '1.05rem', fontWeight: 800 }}>
          Unsettled Captured Orders ({filteredUnsettled.length})
        </h3>
        <p style={{ color: '#888', fontSize: '0.8rem', margin: '0 0 12px' }}>
          Razorpay-paid orders in our platform ledger not yet linked to a settled payout batch.
        </p>

        {pagedUnsettled.pageItems.length === 0 ? (
          <div style={{ color: '#46d369', fontSize: '0.85rem', fontWeight: 600 }}>
            All matching captured Razorpay payments are mapped to gateway settlements.
          </div>
        ) : (
          <>
            <div style={{ maxHeight: '420px', overflowY: 'auto', overflowX: 'auto' }}>
              <table style={{ width: '100%', minWidth: '640px', borderCollapse: 'collapse', fontSize: '0.8rem', textAlign: 'left' }}>
                <thead>
                  <tr style={{ color: '#888', borderBottom: '1px solid #222' }}>
                    <th style={{ padding: '8px' }}>Invoice Number</th>
                    <th style={{ padding: '8px' }}>Platform Order ID</th>
                    <th style={{ padding: '8px' }}>Razorpay Payment ID</th>
                    <th style={{ padding: '8px' }}>Captured Date</th>
                    <th style={{ padding: '8px', textAlign: 'right' }}>Gross Amount</th>
                  </tr>
                </thead>
                <tbody>
                  {pagedUnsettled.pageItems.map((u) => (
                    <tr key={u.platformOrderId} style={{ borderBottom: '1px solid #1a1a1a' }}>
                      <td style={{ padding: '8px', fontFamily: 'monospace' }}>
                        <Link href={`/admin/invoices/${u.platformOrderId}`} style={{ color: '#38bdf8' }}>
                          {u.invoiceNumber || u.platformOrderId.slice(0, 10)}
                        </Link>
                      </td>
                      <td style={{ padding: '8px', fontFamily: 'monospace', color: '#ccc' }}>{u.platformOrderId}</td>
                      <td style={{ padding: '8px', fontFamily: 'monospace', color: '#9ca3af' }}>{u.razorpayPaymentId}</td>
                      <td style={{ padding: '8px', color: '#9ca3af' }}>{new Date(u.createdAt).toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata' })}</td>
                      <td style={{ padding: '8px', textAlign: 'right', fontWeight: 700 }}>₹{u.amount.toFixed(2)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <AdminPagination
              currentPage={pagedUnsettled.currentPage}
              totalPages={pagedUnsettled.totalPages}
              totalItems={pagedUnsettled.totalItems}
              startIndex={pagedUnsettled.startIndex}
              endIndex={pagedUnsettled.endIndex}
              itemLabel="unsettled orders"
              onPageChange={(p) => setUnsettledPage(p)}
            />
          </>
        )}
      </div>
    </div>
  );
}
