"use client";

import { useMemo, useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import AdminPagination from '../components/AdminPagination';
import { matchesFinanceSearch, paginateList } from '@/lib/order-filters';
import EmojiIcon from '@/app/components/EmojiIcon';

export interface SerializedCreditNote {
  id: string;
  creditNoteNumber: string;
  refundDate: string;
  originalOrderId: string;
  originalOrderType: string;
  originalInvoiceNumber: string | null;
  customerName: string | null;
  customerEmail: string | null;
  customerGstin: string | null;
  placeOfSupply: string | null;
  currency: string;
  exchangeRate: number;
  refundAmount: number;
  inrRefundAmount: number;
  taxableReversed: number;
  cgstRate: number;
  cgstReversed: number;
  sgstRate: number;
  sgstReversed: number;
  igstRate: number;
  igstReversed: number;
  reason: string;
  gatewayRefundId: string | null;
  gatewayPaymentId: string | null;
  acquirerRrn: string | null;
  status: string;
}

export interface RefundableOrderOption {
  id: string;
  invoiceNumber: string | null;
  label: string;
  amount: number;
  currency: string;
  razorpayPaymentId: string | null;
  /** Which refund-policy rule applies (shown under the order picker). */
  eligibility?: { code: 'CANCEL_12H' | 'GUARANTEE_30D' | 'OUTSIDE'; text: string };
}

interface RefundsClientProps {
  creditNotes: SerializedCreditNote[];
  refundableOrders: RefundableOrderOption[];
  issueRefund: (fd: FormData) => Promise<{ success: boolean; message?: string; error?: string }>;
}

export default function RefundsClient({
  creditNotes,
  refundableOrders,
  issueRefund,
}: RefundsClientProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [selectedOrderId, setSelectedOrderId] = useState(refundableOrders[0]?.id || '');
  const [refundAmount, setRefundAmount] = useState('');
  const [reason, setReason] = useState('');
  const [executeGatewayRefund, setExecuteGatewayRefund] = useState(false);
  const [banner, setBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [noteQuery, setNoteQuery] = useState('');
  const [orderQuery, setOrderQuery] = useState('');
  const [notesPage, setNotesPage] = useState(1);

  const filteredRefundableOrders = useMemo(() => {
    if (!orderQuery.trim()) return refundableOrders.slice(0, 150);
    return refundableOrders
      .filter((o) =>
        matchesFinanceSearch([o.id, o.invoiceNumber, o.label, o.razorpayPaymentId], orderQuery)
      )
      .slice(0, 150);
  }, [refundableOrders, orderQuery]);

  const filteredCreditNotes = useMemo(() => {
    if (!noteQuery.trim()) return creditNotes;
    return creditNotes.filter((cn) =>
      matchesFinanceSearch(
        [
          cn.id,
          cn.creditNoteNumber,
          cn.originalOrderId,
          cn.originalInvoiceNumber,
          cn.customerName,
          cn.customerEmail,
          cn.customerGstin,
          cn.placeOfSupply,
          cn.gatewayRefundId,
          cn.gatewayPaymentId,
          cn.acquirerRrn,
          cn.reason,
          cn.status,
          cn.currency,
          cn.refundAmount.toFixed(2),
        ],
        noteQuery
      )
    );
  }, [creditNotes, noteQuery]);

  const pagedNotes = paginateList(filteredCreditNotes, notesPage, 50);

  const selectedOrder = refundableOrders.find((o) => o.id === selectedOrderId) || null;

  const totals = creditNotes.reduce(
    (acc, cn) => {
      acc.inrRefunded += cn.inrRefundAmount;
      acc.cgst += cn.cgstReversed;
      acc.sgst += cn.sgstReversed;
      acc.igst += cn.igstReversed;
      return acc;
    },
    { inrRefunded: 0, cgst: 0, sgst: 0, igst: 0 }
  );

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setBanner(null);
    const fd = new FormData(e.currentTarget);
    startTransition(async () => {
      const res = await issueRefund(fd);
      if (res.success) {
        setBanner({ type: 'success', text: res.message || 'Refund & Credit Note issued.' });
        setReason('');
        setRefundAmount('');
        router.refresh();
      } else {
        setBanner({ type: 'error', text: res.error || 'Failed to process refund.' });
      }
    });
  };

  return (
    <div style={{ fontFamily: 'system-ui, sans-serif', color: '#fff', paddingBottom: '60px' }}>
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
            Refunds &amp; Credit Notes Report
          </h1>
          <p style={{ color: '#888', marginTop: '6px', marginBottom: 0 }}>
            Every processed refund automatically revokes product access, preserves the original Tax Invoice, and issues a sequential GST Credit Note (`CN/FY/00001`).
          </p>
        </div>

        <a
          href="/api/admin/refunds/export"
          download
          style={{
            background: '#fff',
            color: '#000',
            padding: '10px 18px',
            borderRadius: '8px',
            fontWeight: 800,
            textDecoration: 'none',
            fontSize: '0.85rem',
          }}
        >
          Export Refunds CSV
        </a>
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

      {/* KPI Strip */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
          gap: '16px',
          marginBottom: '24px',
        }}
      >
        <div style={{ background: '#111', border: '1px solid #222', borderRadius: '12px', padding: '18px' }}>
          <div style={{ fontSize: '0.72rem', color: '#888', textTransform: 'uppercase', fontWeight: 700 }}>
            Credit Notes Issued
          </div>
          <div style={{ fontSize: '1.6rem', fontWeight: 900, marginTop: '6px' }}>
            {creditNotes.length}
          </div>
          <div style={{ fontSize: '0.75rem', color: '#9ca3af', marginTop: '4px' }}>
            1:1 automated issuance per refund
          </div>
        </div>

        <div style={{ background: '#111', border: '1px solid #222', borderRadius: '12px', padding: '18px' }}>
          <div style={{ fontSize: '0.72rem', color: '#888', textTransform: 'uppercase', fontWeight: 700 }}>
            Total Refunded (INR Eq.)
          </div>
          <div style={{ fontSize: '1.6rem', fontWeight: 900, marginTop: '6px', color: '#f87171' }}>
            ₹{totals.inrRefunded.toFixed(2)}
          </div>
          <div style={{ fontSize: '0.75rem', color: '#6b7280', marginTop: '4px' }}>
            Full &amp; partial refunds combined
          </div>
        </div>

        <div style={{ background: '#111', border: '1px solid #222', borderRadius: '12px', padding: '18px' }}>
          <div style={{ fontSize: '0.72rem', color: '#888', textTransform: 'uppercase', fontWeight: 700 }}>
            Total GST Reversed
          </div>
          <div style={{ fontSize: '1.6rem', fontWeight: 900, marginTop: '6px', color: '#fbbf24' }}>
            ₹{(totals.cgst + totals.sgst + totals.igst).toFixed(2)}
          </div>
          <div style={{ fontSize: '0.74rem', color: '#9ca3af', marginTop: '4px' }}>
            CGST ₹{totals.cgst.toFixed(2)} • SGST ₹{totals.sgst.toFixed(2)} • IGST ₹{totals.igst.toFixed(2)}
          </div>
        </div>
      </div>

      {/* Issue Refund & Credit Note Form */}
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
          Issue Refund &amp; Auto-Generate GST Credit Note
        </h3>
        <p style={{ color: '#888', fontSize: '0.82rem', margin: '0 0 14px' }}>
          Select an order to issue a Razorpay API refund (or record an offline bank refund). A sequential Credit Note and GST reversal are created automatically.
        </p>

        <form
          onSubmit={handleSubmit}
          style={{ display: 'grid', gridTemplateColumns: '2fr 1fr 2fr', gap: '12px', alignItems: 'end' }}
        >
          <div>
            <label style={{ display: 'block', fontSize: '0.7rem', color: '#888', fontWeight: 700, marginBottom: '5px', textTransform: 'uppercase' }}>
              Original Order / Invoice ({refundableOrders.length.toLocaleString('en-IN')} eligible)
            </label>
            <input
              type="text"
              value={orderQuery}
              onChange={(e) => setOrderQuery(e.target.value)}
              placeholder="Filter orders by Invoice #, Order ID, email, or payment ID..."
              style={{ width: '100%', background: '#000', border: '1px solid #333', color: '#fff', padding: '7px 10px', borderRadius: '8px', fontSize: '0.8rem', marginBottom: '6px' }}
            />
            <select
              name="originalOrderId"
              value={selectedOrderId}
              onChange={(e) => {
                setSelectedOrderId(e.target.value);
                setRefundAmount('');
              }}
              required
              style={{ width: '100%', background: '#000', border: '1px solid #333', color: '#fff', padding: '9px 10px', borderRadius: '8px', fontSize: '0.82rem' }}
            >
              {filteredRefundableOrders.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.label}
                </option>
              ))}
            </select>
            {selectedOrder?.eligibility && (
              <div style={{ marginTop: 6, fontSize: '0.75rem', fontWeight: 600, color: selectedOrder.eligibility.code === 'OUTSIDE' ? '#fbbf24' : '#46d369' }}>
                <EmojiIcon char={selectedOrder.eligibility.code === 'OUTSIDE' ? '⚠' : '✅'} />{selectedOrder.eligibility.text}
              </div>
            )}
          </div>

          <div>
            <label style={{ display: 'block', fontSize: '0.7rem', color: '#888', fontWeight: 700, marginBottom: '5px', textTransform: 'uppercase' }}>
              Refund Amount ({selectedOrder?.currency || 'INR'})
            </label>
            <input
              type="number"
              name="refundAmount"
              step="0.01"
              min="0.01"
              value={refundAmount}
              onChange={(e) => setRefundAmount(e.target.value)}
              placeholder={selectedOrder ? `${selectedOrder.amount.toFixed(2)} (Full)` : 'Full amount'}
              style={{ width: '100%', background: '#000', border: '1px solid #333', color: '#fff', padding: '9px 10px', borderRadius: '8px', fontSize: '0.82rem' }}
            />
          </div>

          <div>
            <label style={{ display: 'block', fontSize: '0.7rem', color: '#888', fontWeight: 700, marginBottom: '5px', textTransform: 'uppercase' }}>
              Reason for Refund
            </label>
            <input
              type="text"
              name="reason"
              required
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g. 30-day customer cancellation request"
              style={{ width: '100%', background: '#000', border: '1px solid #333', color: '#fff', padding: '9px 10px', borderRadius: '8px', fontSize: '0.82rem' }}
            />
          </div>

          <div style={{ gridColumn: 'span 2', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <input
              type="checkbox"
              id="executeGatewayRefund"
              name="executeGatewayRefund"
              value="true"
              checked={executeGatewayRefund}
              onChange={(e) => setExecuteGatewayRefund(e.target.checked)}
              style={{ width: '16px', height: '16px', accentColor: '#f26422' }}
            />
            <label htmlFor="executeGatewayRefund" style={{ fontSize: '0.82rem', color: '#d1d5db', cursor: 'pointer' }}>
              Execute live refund via Razorpay API (`client.payments.refund`) — leave unchecked for offline/manual Credit Note
            </label>
          </div>

          <div style={{ textAlign: 'right' }}>
            <button
              type="submit"
              disabled={isPending || refundableOrders.length === 0}
              style={{
                background: '#dc2626',
                color: '#fff',
                border: 'none',
                padding: '10px 18px',
                borderRadius: '8px',
                fontWeight: 800,
                cursor: isPending ? 'not-allowed' : 'pointer',
                fontSize: '0.85rem',
              }}
            >
              {isPending ? 'Issuing Credit Note...' : 'Issue Refund & Credit Note'}
            </button>
          </div>
        </form>
      </div>

      {/* Search Credit Notes */}
      <div
        style={{
          background: '#111',
          border: '1px solid #222',
          borderRadius: '12px',
          padding: '14px 16px',
          marginBottom: '16px',
          display: 'flex',
          gap: '12px',
          alignItems: 'center',
          flexWrap: 'wrap',
        }}
      >
        <input
          type="text"
          value={noteQuery}
          onChange={(e) => {
            setNoteQuery(e.target.value);
            setNotesPage(1);
          }}
          placeholder="Search Credit Notes by CN #, Invoice #, Order ID, Customer Email, Gateway Refund Ref, RRN, or Reason..."
          style={{
            flex: '1 1 320px',
            background: '#000',
            border: '1px solid #333',
            color: '#fff',
            padding: '9px 12px',
            borderRadius: '8px',
            fontSize: '0.85rem',
          }}
        />
        {noteQuery && (
          <button
            type="button"
            onClick={() => {
              setNoteQuery('');
              setNotesPage(1);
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
          Matching: <strong style={{ color: '#fff' }}>{filteredCreditNotes.length}</strong> credit note(s)
        </span>
      </div>

      {/* Refunds & Credit Notes Table */}
      <div
        style={{
          background: '#111',
          border: '1px solid rgba(255,255,255,0.1)',
          borderRadius: '12px',
          overflowX: 'auto',
        }}
      >
        <table style={{ width: '100%', minWidth: '1160px', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.8rem' }}>
          <thead style={{ background: '#1a1a1a', color: '#888', fontSize: '0.72rem', textTransform: 'uppercase' }}>
            <tr>
              <th style={{ padding: '14px' }}>Refund ID &amp; Credit Note</th>
              <th style={{ padding: '14px' }}>Original Order ID</th>
              <th style={{ padding: '14px' }}>Refund Date</th>
              <th style={{ padding: '14px', textAlign: 'right' }}>Refund Amount</th>
              <th style={{ padding: '14px', textAlign: 'right' }}>Tax Reversed (CGST / SGST / IGST)</th>
              <th style={{ padding: '14px' }}>Reason for Refund</th>
              <th style={{ padding: '14px' }}>Gateway Refund Ref ID</th>
            </tr>
          </thead>
          <tbody>
            {pagedNotes.pageItems.length === 0 && (
              <tr>
                <td colSpan={7} style={{ padding: '32px', textAlign: 'center', color: '#666' }}>
                  No matching refunds or credit notes found.
                </td>
              </tr>
            )}
            {pagedNotes.pageItems.map((cn) => (
              <tr key={cn.id} style={{ borderBottom: '1px solid #1b1b1b' }}>
                <td style={{ padding: '14px', whiteSpace: 'nowrap' }}>
                  <Link
                    href={`/admin/credit-notes/${cn.id}`}
                    style={{ fontFamily: 'monospace', fontWeight: 800, color: '#f87171', textDecoration: 'underline', fontSize: '0.85rem' }}
                  >
                    {cn.creditNoteNumber}
                  </Link>
                  <div style={{ fontSize: '0.7rem', color: '#888', fontFamily: 'monospace', marginTop: '2px' }}>
                    Refund ID: {cn.id}
                  </div>
                </td>
                <td style={{ padding: '14px', whiteSpace: 'nowrap' }}>
                  <Link
                    href={`/admin/invoices/${cn.originalOrderId}`}
                    style={{ fontFamily: 'monospace', color: '#46d369', textDecoration: 'underline', fontWeight: 700 }}
                  >
                    {cn.originalInvoiceNumber || cn.originalOrderId}
                  </Link>
                  <div style={{ fontSize: '0.7rem', color: '#9ca3af', fontFamily: 'monospace', marginTop: '2px' }}>
                    Order: {cn.originalOrderId} • {cn.customerEmail || '-'}
                  </div>
                </td>
                <td style={{ padding: '14px', whiteSpace: 'nowrap', color: '#d1d5db' }}>
                  {new Date(cn.refundDate).toLocaleDateString('en-IN')}
                  <div style={{ fontSize: '0.68rem', color: '#6b7280' }}>{cn.status}</div>
                </td>
                <td style={{ padding: '14px', textAlign: 'right', whiteSpace: 'nowrap' }}>
                  <div style={{ fontWeight: 800, color: '#f87171' }}>
                    {cn.currency !== 'INR' ? `${cn.currency} ` : '₹'}{cn.refundAmount.toFixed(2)}
                  </div>
                  {cn.currency !== 'INR' && (
                    <div style={{ fontSize: '0.7rem', color: '#9ca3af' }}>
                      INR ₹{cn.inrRefundAmount.toFixed(2)}
                    </div>
                  )}
                </td>
                <td style={{ padding: '14px', textAlign: 'right', whiteSpace: 'nowrap' }}>
                  <div style={{ fontWeight: 700, color: '#fbbf24' }}>
                    Total GST: ₹{(cn.cgstReversed + cn.sgstReversed + cn.igstReversed).toFixed(2)}
                  </div>
                  <div style={{ fontSize: '0.7rem', color: '#9ca3af', marginTop: '2px' }}>
                    C: ₹{cn.cgstReversed.toFixed(2)} • S: ₹{cn.sgstReversed.toFixed(2)} • I: ₹{cn.igstReversed.toFixed(2)}
                  </div>
                </td>
                <td style={{ padding: '14px', maxWidth: '240px', color: '#e5e7eb' }}>
                  {cn.reason}
                </td>
                <td style={{ padding: '14px', fontFamily: 'monospace', whiteSpace: 'nowrap' }}>
                  <div style={{ color: '#fff', fontWeight: 600 }}>{cn.gatewayRefundId || '-'}</div>
                  {cn.acquirerRrn && (
                    <div style={{ fontSize: '0.7rem', color: '#9ca3af' }}>RRN: {cn.acquirerRrn}</div>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <AdminPagination
        currentPage={pagedNotes.currentPage}
        totalPages={pagedNotes.totalPages}
        totalItems={pagedNotes.totalItems}
        startIndex={pagedNotes.startIndex}
        endIndex={pagedNotes.endIndex}
        itemLabel="credit notes"
        onPageChange={(p) => setNotesPage(p)}
      />
    </div>
  );
}
