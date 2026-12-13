import { notFound } from 'next/navigation';
import Link from 'next/link';
import prisma from '@/lib/prisma';
import PrintInvoiceButton from '@/components/PrintInvoiceButton';
import { amountToWords, VYOMA_COMPANY_INFO } from '@/lib/invoice';

export const dynamic = 'force-dynamic';

export default async function AdminCreditNotePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const note = await prisma.creditNote.findFirst({
    where: { OR: [{ id }, { creditNoteNumber: id }] },
  });

  if (!note) {
    return notFound();
  }

  const totalTaxReversed =
    note.cgstReversed + note.sgstReversed + note.igstReversed;
  const words = amountToWords(note.inrRefundAmount, 'INR');

  return (
    <div style={{ minHeight: '100vh', backgroundColor: '#f4f4f4', padding: '40px 16px' }}>
      <style
        dangerouslySetInnerHTML={{
          __html: `
        @media print {
          .no-print { display: none !important; }
          body { background-color: #fff !important; }
          .cn-card { box-shadow: none !important; border: none !important; padding: 0 !important; margin: 0 !important; }
        }
        .cn-card {
          max-width: 860px;
          margin: 0 auto;
          background: white;
          box-shadow: 0 10px 30px rgba(0,0,0,0.1);
          border: 1px solid #e5e7eb;
          padding: 46px;
          color: #1f2937;
          font-family: 'Segoe UI', Roboto, Helvetica, sans-serif;
          box-sizing: border-box;
        }
        .cn-actions {
          max-width: 860px;
          margin: 0 auto 20px;
          display: flex;
          justify-content: space-between;
          align-items: center;
          gap: 12px;
          flex-wrap: wrap;
        }
        .cn-header-row {
          display: flex;
          justify-content: space-between;
          align-items: flex-start;
          margin-bottom: 28px;
          gap: 20px;
        }
        .cn-card,
        .cn-card *,
        .cn-card p,
        .cn-card div,
        .cn-card span,
        .cn-card td,
        .cn-card th,
        .cn-card h1,
        .cn-card h2,
        .cn-card h3,
        .cn-card h4,
        .cn-card strong {
          color: #000000 !important;
        }
        .cn-meta-col {
          text-align: right;
          font-size: 13px;
          color: #000000 !important;
          min-width: 260px;
        }
        .cn-grid-2 {
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 24px;
          border-top: 2px solid #e5e7eb;
          border-bottom: 1px solid #e5e7eb;
          padding: 16px 0;
          margin-bottom: 24px;
          font-size: 13px;
        }
        .cn-grid-right {
          text-align: right;
        }
        .cn-table-scroll {
          width: 100%;
          overflow-x: auto;
          margin-bottom: 22px;
          -webkit-overflow-scrolling: touch;
        }
        .tax-table {
          width: 100%;
          min-width: 580px;
          border-collapse: collapse;
          font-size: 13px;
          background-color: #ffffff !important;
          color: #000000 !important;
        }
        .cn-card .tax-table thead tr,
        .cn-card .tax-table thead th {
          background-color: #f3f4f6 !important;
          color: #000000 !important;
        }
        .cn-card .tax-table tbody tr,
        .cn-card .tax-table tbody td {
          background-color: #ffffff !important;
          color: #000000 !important;
        }
        .tax-table th, .tax-table td {
          padding: 9px 10px;
          border: 1px solid #d1d5db !important;
          vertical-align: top;
          color: #000000 !important;
        }
        .cn-totals-row {
          display: flex;
          justify-content: space-between;
          align-items: flex-start;
          gap: 24px;
        }
        .cn-summary-box {
          width: 320px;
          font-size: 13px;
          flex-shrink: 0;
        }
        @media screen and (max-width: 768px) {
          .cn-card { padding: 20px 16px; }
          .cn-header-row { flex-direction: column; align-items: stretch; }
          .cn-meta-col { text-align: left; min-width: 0; }
          .cn-grid-2 { grid-template-columns: 1fr; gap: 16px; }
          .cn-grid-right { text-align: left; }
          .cn-totals-row { flex-direction: column; align-items: stretch; gap: 16px; }
          .cn-summary-box { width: 100%; }
        }
      `,
        }}
      />

      <div className="no-print cn-actions">
        <Link
          href="/admin/refunds"
          style={{
            background: '#fff',
            border: '1px solid #d1d5db',
            padding: '10px 16px',
            borderRadius: '8px',
            color: '#111',
            textDecoration: 'none',
            fontWeight: 600,
          }}
        >
          ← Back to Refunds &amp; Credit Notes
        </Link>
        <PrintInvoiceButton variant="blue" />
      </div>

      <div className="cn-card">
        <div className="cn-header-row">
          <div>
            <img
              src="/assets/vyoma-invoice-logo.png"
              alt="Vyoma"
              style={{ height: '64px', width: 'auto', objectFit: 'contain', marginBottom: '10px', maxWidth: '100%', display: 'block' }}
            />
            <div style={{ fontSize: '16px', fontWeight: 'bold', color: '#111' }}>
              {VYOMA_COMPANY_INFO.name}
            </div>
            <div style={{ fontSize: '13px', color: '#4b5563', lineHeight: '1.45', marginTop: '4px' }}>
              {VYOMA_COMPANY_INFO.addressLine1}
              <br />
              {VYOMA_COMPANY_INFO.addressLine2}
              <br />
              <strong>Company GSTIN:</strong> {VYOMA_COMPANY_INFO.gstin} &nbsp;|&nbsp;{' '}
              <strong>State / Code:</strong> {VYOMA_COMPANY_INFO.stateName} ({VYOMA_COMPANY_INFO.stateCode})
            </div>
          </div>

          <div className="cn-meta-col">
            <h2 style={{ fontSize: '21px', color: '#b91c1c', margin: '0 0 6px', fontWeight: 900, textTransform: 'uppercase' }}>
              GST Credit Note
            </h2>
            <div style={{ fontSize: '11px', fontWeight: 700, color: '#6b7280', marginBottom: '10px' }}>
              Issued under Section 34 of the CGST Act, 2017
            </div>
            <div style={{ lineHeight: '1.65' }}>
              <div>
                <strong>Credit Note No:</strong>{' '}
                <span style={{ fontFamily: 'monospace', fontWeight: 800, color: '#111' }}>
                  {note.creditNoteNumber}
                </span>
              </div>
              <div>
                <strong>Refund Date:</strong> {new Date(note.refundDate).toLocaleDateString('en-GB')}
              </div>
              <div>
                <strong>Original Invoice:</strong>{' '}
                <span style={{ fontFamily: 'monospace' }}>
                  {note.originalInvoiceNumber || note.originalOrderId}
                </span>
              </div>
              <div>
                <strong>Place of Supply:</strong> {note.placeOfSupply || 'Karnataka (29)'}
              </div>
            </div>
          </div>
        </div>

        <div className="cn-grid-2">
          <div>
            <div style={{ fontSize: '11px', textTransform: 'uppercase', color: '#6b7280', fontWeight: 700, marginBottom: '6px' }}>
              Issued To (Customer)
            </div>
            <div style={{ fontWeight: 700, color: '#111' }}>{note.customerName || 'Valued Learner'}</div>
            <div style={{ color: '#4b5563' }}>{note.customerEmail || '-'}</div>
            <div style={{ marginTop: '4px' }}>
              <strong>Customer GSTIN:</strong>{' '}
              <span style={{ fontFamily: 'monospace' }}>
                {note.customerGstin || 'Unregistered (B2C / Export)'}
              </span>
            </div>
          </div>

          <div className="cn-grid-right">
            <div style={{ fontSize: '11px', textTransform: 'uppercase', color: '#6b7280', fontWeight: 700, marginBottom: '6px' }}>
              Refund &amp; Gateway Reference
            </div>
            <div>
              <strong>Refund ID:</strong>{' '}
              <span style={{ fontFamily: 'monospace' }}>{note.id}</span>
            </div>
            <div>
              <strong>Original Order ID:</strong>{' '}
              <span style={{ fontFamily: 'monospace' }}>{note.originalOrderId}</span>
            </div>
            <div>
              <strong>Gateway Refund Ref:</strong>{' '}
              <span style={{ fontFamily: 'monospace' }}>{note.gatewayRefundId || '-'}</span>
            </div>
            {note.acquirerRrn && (
              <div>
                <strong>ARN / RRN:</strong> <span style={{ fontFamily: 'monospace' }}>{note.acquirerRrn}</span>
              </div>
            )}
          </div>
        </div>

        <div
          style={{
            background: '#fef2f2',
            border: '1px solid #fecaca',
            padding: '12px 14px',
            borderRadius: '6px',
            fontSize: '13px',
            marginBottom: '20px',
            color: '#7f1d1d',
          }}
        >
          <strong>Reason for Credit Note / Refund:</strong> {note.reason}
        </div>

        <div className="cn-table-scroll">
          <table className="tax-table">
            <thead style={{ background: '#f9fafb', color: '#374151' }}>
              <tr>
                <th style={{ textAlign: 'left' }}>Description</th>
                <th style={{ textAlign: 'center', width: '95px' }}>SAC Code</th>
                <th style={{ textAlign: 'right', width: '120px' }}>Taxable Reversed</th>
                <th style={{ textAlign: 'right', width: '100px' }}>CGST Reversed</th>
                <th style={{ textAlign: 'right', width: '100px' }}>SGST Reversed</th>
                <th style={{ textAlign: 'right', width: '100px' }}>IGST Reversed</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>
                  <div style={{ fontWeight: 700, color: '#111' }}>
                    Refund / Reversal of Digital Service ({note.originalOrderType})
                  </div>
                  <div style={{ fontSize: '12px', color: '#6b7280', marginTop: '3px' }}>
                    Ref Order: {note.originalOrderId} • Billed Currency: {note.currency} {note.refundAmount.toFixed(2)}
                  </div>
                </td>
                <td style={{ textAlign: 'center', fontFamily: 'monospace' }}>{note.sacCode}</td>
                <td style={{ textAlign: 'right' }}>₹{note.taxableReversed.toFixed(2)}</td>
                <td style={{ textAlign: 'right' }}>
                  {note.cgstRate.toFixed(2)}%
                  <br />₹{note.cgstReversed.toFixed(2)}
                </td>
                <td style={{ textAlign: 'right' }}>
                  {note.sgstRate.toFixed(2)}%
                  <br />₹{note.sgstReversed.toFixed(2)}
                </td>
                <td style={{ textAlign: 'right' }}>
                  {note.igstRate.toFixed(2)}%
                  <br />₹{note.igstReversed.toFixed(2)}
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <div className="cn-totals-row">
          <div style={{ flex: 1, fontSize: '12px', color: '#374151', background: '#f9fafb', border: '1px solid #e5e7eb', borderRadius: '6px', padding: '12px 14px' }}>
            <div style={{ fontWeight: 700, color: '#6b7280', textTransform: 'uppercase', fontSize: '11px', marginBottom: '4px' }}>
              Total Credit Note Value (In Words)
            </div>
            <div style={{ fontWeight: 700, color: '#111', fontSize: '13px' }}>{words}</div>
          </div>

          <div className="cn-summary-box">
            <div style={{ display: 'flex', justifyContent: 'space-between', padding: '4px 0' }}>
              <span>Taxable Value Reversed:</span>
              <span>₹{note.taxableReversed.toFixed(2)}</span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', padding: '4px 0' }}>
              <span>Total GST Reversed:</span>
              <span>₹{totalTaxReversed.toFixed(2)}</span>
            </div>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                padding: '10px 0 4px',
                borderTop: '2px solid #111',
                fontWeight: 900,
                fontSize: '16px',
                color: '#111',
              }}
            >
              <span>Total Refund Value:</span>
              <span>₹{note.inrRefundAmount.toFixed(2)}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
