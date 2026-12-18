import Link from 'next/link';
import PrintInvoiceButton from '@/components/PrintInvoiceButton';
import {
  amountToWords,
  computeGstBreakup,
  formatCustomerLocationLabel,
  getIndianFinancialYear,
  isValidIndianGstin,
  normalizeGstin,
  resolveInvoiceCurrency,
  resolvePlaceOfSupply,
  VYOMA_COMPANY_INFO,
} from '@/lib/invoice';

export interface TaxInvoiceRecord {
  id: string;
  invoiceNumber: string | null;
  productType: string;
  productName: string;
  category: string;
  durationText: string;
  sacCode: string;
  amount: number;
  basePriceGross?: number | null;
  discountGross?: number | null;
  currency?: 'INR' | 'USD';
  createdAt: Date | string;
  placeOfSupply?: string | null;
  stateCode?: string | null;
  customerGstin?: string | null;
  billingAddress?: string | null;
  razorpayPaymentId?: string | null;
  razorpayOrderId?: string | null;
  user: {
    id: string;
    name?: string | null;
    email: string;
    address?: string | null;
    city?: string | null;
    state?: string | null;
    stateCode?: string | null;
    gstin?: string | null;
    zipCode?: string | null;
    country?: string | null;
  };
}

export default function TaxInvoiceDocument({
  record,
  backHref,
  backLabel,
  printVariant = 'black',
  isVirtualPreview = false,
}: {
  record: TaxInvoiceRecord;
  backHref: string;
  backLabel: string;
  printVariant?: 'black' | 'blue';
  isVirtualPreview?: boolean;
}) {
  const customerGstin = normalizeGstin(record.customerGstin || record.user.gstin);
  const isB2B = isValidIndianGstin(customerGstin);

  const pos = resolvePlaceOfSupply({
    placeOfSupply: record.placeOfSupply,
    userState: record.user.state,
    userStateCode: record.stateCode || record.user.stateCode,
    userCity: record.user.city,
    billingAddress: record.billingAddress || record.user.address,
    customerGstin,
    country: record.user.country,
  });

  const currency = resolveInvoiceCurrency({
    currency: record.currency,
    country: record.user.country,
    isExport: pos.isExport,
    stateCode: record.stateCode || record.user.stateCode || pos.stateCode,
    placeOfSupply: record.placeOfSupply || pos.placeOfSupplyLabel,
  });
  const currencySymbol = currency === 'USD' ? '$' : '₹';

  const tax = computeGstBreakup({
    paidAmount: record.amount,
    basePriceGross: record.basePriceGross,
    discountGross: record.discountGross,
    isIntraState: pos.isIntraState,
    isExport: pos.isExport,
  });

  const createdDate = new Date(record.createdAt);
  const dateStr = createdDate.toLocaleDateString('en-GB');
  const fallbackFy = getIndianFinancialYear(createdDate);
  const invoiceNo =
    record.invoiceNumber ||
    (isVirtualPreview
      ? `OTT/${fallbackFy}/DRAFT`
      : record.amount === 0
        ? `CANCELLED/${fallbackFy}`
        : `REF/${fallbackFy}/${record.id.slice(-5).toUpperCase()}`);

  const locationDisplay = formatCustomerLocationLabel({
    isExport: pos.isExport,
    country: record.user.country,
    stateName: pos.stateName,
    userState: record.user.state,
    userCity: record.user.city,
    billingAddress: record.billingAddress || record.user.address,
    placeOfSupply: record.placeOfSupply,
  });

  const sacCode = (record.sacCode || '998439').trim();
  const billingLines = [
    record.billingAddress || record.user.address || 'Address not provided',
    locationDisplay,
    record.user.zipCode ? `${pos.isExport ? 'ZIP' : 'PIN'}: ${record.user.zipCode}` : '',
  ].filter(Boolean);

  const invoiceClassification = pos.isExport
    ? 'INTERNATIONAL INVOICE'
    : isB2B
      ? 'B2B TAX INVOICE'
      : 'B2C TAX INVOICE';

  const words = amountToWords(tax.totalAmount, currency);

  return (
    <div style={{ minHeight: '100vh', backgroundColor: '#f4f4f4', padding: '40px 20px' }}>
      <style
        dangerouslySetInnerHTML={{
          __html: `
        @media print {
          .no-print { display: none !important; }
          body { background-color: #fff !important; }
          .invoice-card {
            box-shadow: none !important;
            border: none !important;
            padding: 0 !important;
            margin: 0 !important;
          }
        }
        .invoice-card {
          max-width: 860px;
          margin: 0 auto;
          background: white !important;
          box-shadow: 0 10px 30px rgba(0,0,0,0.1);
          border: 1px solid #e5e7eb;
          padding: 46px;
          color: #000000 !important;
          font-family: 'Segoe UI', Roboto, Helvetica, sans-serif;
        }
        .invoice-card,
        .invoice-card *,
        .invoice-card p,
        .invoice-card div,
        .invoice-card span,
        .invoice-card td,
        .invoice-card th,
        .invoice-card h1,
        .invoice-card h2,
        .invoice-card h3,
        .invoice-card h4,
        .invoice-card strong {
          color: #000000 !important;
        }
        .invoice-card table,
        .invoice-card .tax-table {
          background-color: #ffffff !important;
          color: #000000 !important;
        }
        .invoice-card table tr,
        .invoice-card .tax-table tr {
          background-color: #ffffff !important;
          color: #000000 !important;
        }
        .invoice-card table thead tr,
        .invoice-card table thead th,
        .invoice-card .tax-table thead tr,
        .invoice-card .tax-table thead th {
          background-color: #f3f4f6 !important;
          color: #000000 !important;
        }
        .invoice-card table tbody tr,
        .invoice-card table tbody td,
        .invoice-card .tax-table tbody tr,
        .invoice-card .tax-table tbody td {
          background-color: #ffffff !important;
          color: #000000 !important;
        }
        .flex-row { display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 12px; }
        .invoice-header-row { display: flex; justify-content: space-between; align-items: flex-start; gap: 20px; margin-bottom: 28px; }
        .invoice-meta-col { text-align: right; font-size: 13px; color: #000000 !important; min-width: 250px; }
        .invoice-grid-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 32px; }
        .invoice-totals-grid { display: grid; grid-template-columns: 1.1fr 1fr; gap: 28px; align-items: flex-start; }
        .invoice-table-scroll { width: 100%; overflow-x: auto; margin-bottom: 26px; }
        .text-sm { font-size: 0.875rem; }
        .font-bold { font-weight: 700; }
        .invoice-card table th,
        .invoice-card table td,
        .tax-table th,
        .tax-table td {
          padding: 9px 10px;
          border: 1px solid #d1d5db !important;
          vertical-align: top;
          color: #000000 !important;
        }
        @media screen and (max-width: 768px) {
          .invoice-card { padding: 20px 16px; }
          .invoice-header-row { flex-direction: column; gap: 16px; }
          .invoice-meta-col { text-align: left; min-width: 0; width: 100%; }
          .invoice-grid-2, .invoice-totals-grid { grid-template-columns: 1fr; gap: 18px; }
        }
      `,
        }}
      />

      <div
        className="no-print"
        style={{
          maxWidth: '860px',
          margin: '0 auto 20px',
          width: '100%',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '12px',
        }}
      >
        <Link
          href={backHref}
          style={{
            color: '#2563eb',
            textDecoration: 'none',
            fontWeight: 600,
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px',
            fontSize: '14px',
          }}
        >
          {backLabel}
        </Link>
        <PrintInvoiceButton
          label={printVariant === 'blue' ? '🖨️ Print / Download PDF' : '🖨️ Download Invoice PDF'}
          variant={printVariant}
        />
      </div>

      <div className="invoice-card">
        {/* 1. Company Details & 3. Invoice Metadata Header */}
        <div className="invoice-header-row">
          <div>
            <img
              src="/assets/vyoma-invoice-logo.png"
              alt="Vyoma"
              style={{ height: '64px', width: 'auto', objectFit: 'contain', marginBottom: '10px', display: 'block' }}
            />
            <div style={{ fontSize: '16px', fontWeight: 'bold', color: '#111' }}>
              {VYOMA_COMPANY_INFO.name}
            </div>
            <div style={{ fontSize: '13px', color: '#4b5563', lineHeight: '1.45', marginTop: '4px' }}>
              {VYOMA_COMPANY_INFO.addressLine1}<br />
              {VYOMA_COMPANY_INFO.addressLine2}<br />
              {!pos.isExport && (
                <>
                  <strong>Company GSTIN:</strong> {VYOMA_COMPANY_INFO.gstin} &nbsp;|&nbsp;{' '}
                </>
              )}
              <strong>PAN:</strong> {VYOMA_COMPANY_INFO.pan}<br />
              {!pos.isExport && (
                <>
                  <strong>State / Code:</strong> {VYOMA_COMPANY_INFO.stateName} ({VYOMA_COMPANY_INFO.stateCode}) &nbsp;|&nbsp;{' '}
                </>
              )}
              {VYOMA_COMPANY_INFO.email}
            </div>
          </div>

          <div className="invoice-meta-col">
            <h2 style={{ fontSize: '21px', color: '#111', margin: '0 0 6px', fontWeight: 900, textTransform: 'uppercase' }}>
              {pos.isExport ? 'Invoice' : 'Tax Invoice'}
            </h2>
            <div
              style={{
                display: 'inline-block',
                fontSize: '11px',
                fontWeight: 800,
                padding: '3px 8px',
                borderRadius: '4px',
                marginBottom: '10px',
                background: isB2B ? '#dbeafe' : '#f3f4f6',
                color: isB2B ? '#1d4ed8' : '#374151',
                border: `1px solid ${isB2B ? '#93c5fd' : '#d1d5db'}`,
              }}
            >
              {invoiceClassification}
            </div>
            <div style={{ lineHeight: '1.6' }}>
              <div><strong>Invoice Number:</strong> <span style={{ fontFamily: 'monospace', fontWeight: 700, color: '#111' }}>{invoiceNo}</span></div>
              <div><strong>Invoice Date:</strong> {dateStr}</div>
              <div><strong>Place of Supply:</strong> {locationDisplay} ({pos.stateCode})</div>
            </div>
          </div>
        </div>

        {/* 2. Customer Details & Supplier Summary */}
        <div
          className="invoice-grid-2"
          style={{
            marginBottom: '28px',
            borderTop: '2px solid #e5e7eb',
            borderBottom: '1px solid #e5e7eb',
            padding: '18px 0',
          }}
        >
          <div>
            <h4 style={{ textTransform: 'uppercase', color: '#6b7280', fontSize: '11px', margin: '0 0 8px', letterSpacing: '0.8px' }}>
              Billed To (Customer Details)
            </h4>
            <div style={{ fontSize: '13.5px', lineHeight: '1.55', color: '#1f2937' }}>
              <div style={{ fontWeight: 700, fontSize: '14.5px', color: '#111' }}>
                {record.user.name || 'Member Account'}
              </div>
              <div style={{ color: '#4b5563', whiteSpace: 'pre-wrap' }}>
                {billingLines.join('\n')}
              </div>
              {pos.isExport ? (
                <div><strong>Country / State:</strong> {locationDisplay}</div>
              ) : (
                <div><strong>State Code:</strong> {pos.stateCode} ({locationDisplay})</div>
              )}
              {!pos.isExport && (
                <div>
                  <strong>Customer GSTIN:</strong>{' '}
                  {customerGstin ? (
                    <span style={{ fontFamily: 'monospace', fontWeight: 700, color: '#111' }}>{customerGstin}</span>
                  ) : (
                    <span style={{ color: '#6b7280' }}>Unregistered (B2C)</span>
                  )}
                </div>
              )}
              <div><strong>Email:</strong> {record.user.email}</div>
            </div>
          </div>

          <div>
            <h4 style={{ textTransform: 'uppercase', color: '#6b7280', fontSize: '11px', margin: '0 0 8px', letterSpacing: '0.8px' }}>
              Transaction &amp; Supply Summary
            </h4>
            <div style={{ fontSize: '13px', lineHeight: '1.6', color: '#374151' }}>
              <div><strong>Supply Category:</strong> {isB2B ? 'B2B Registered' : pos.isExport ? 'International' : 'B2C Unregistered'}</div>
              <div><strong>Place of Supply:</strong> {pos.isExport ? locationDisplay : `${locationDisplay} (${pos.stateCode})`}</div>
              <div><strong>Payment Gateway:</strong> Razorpay Online</div>
              <div><strong>Payment ID:</strong> <span style={{ fontFamily: 'monospace' }}>{record.razorpayPaymentId || 'pay_CAPTURED'}</span></div>
              <div><strong>Order / Mandate ID:</strong> <span style={{ fontFamily: 'monospace' }}>{record.razorpayOrderId || 'order_CAPTURED'}</span></div>
            </div>
          </div>
        </div>

        {/* 4. Itemized Details Table */}
        <div className="invoice-table-scroll">
        <table
          className="tax-table"
          style={{ width: '100%', minWidth: '580px', borderCollapse: 'collapse', fontSize: '12.5px', textAlign: 'left' }}
        >
          <thead>
            <tr style={{ background: '#f9fafb', fontWeight: 'bold', color: '#111' }}>
              <th>Service Description</th>
              {!pos.isExport && <th style={{ whiteSpace: 'nowrap' }}>SAC Code</th>}
              <th style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>Base Price</th>
              <th style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>Discount</th>
              <th style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>Taxable Amt</th>
              <th style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>Total ({currency})</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>
                <div style={{ fontWeight: 'bold', fontSize: '13.5px', color: '#111' }}>{record.productName}</div>
                <div style={{ color: '#6b7280', fontSize: '11.5px', marginTop: '2px' }}>
                  {record.category} &bull; {record.productType} &bull; {record.durationText}
                </div>
              </td>
              {!pos.isExport && <td style={{ fontFamily: 'monospace', fontWeight: 600 }}>{sacCode}</td>}
              <td style={{ textAlign: 'right' }}>{currencySymbol}{tax.basePrice.toFixed(2)}</td>
              <td style={{ textAlign: 'right', color: tax.discount > 0 ? '#15803d' : '#6b7280' }}>
                {tax.discount > 0 ? `-${currencySymbol}${tax.discount.toFixed(2)}` : `${currencySymbol}0.00`}
              </td>
              <td style={{ textAlign: 'right', fontWeight: 600 }}>{currencySymbol}{tax.taxableAmount.toFixed(2)}</td>
              <td style={{ textAlign: 'right', fontWeight: 700, color: '#111' }}>
                {currencySymbol}{tax.totalAmount.toFixed(2)}
              </td>
            </tr>
          </tbody>
        </table>
        </div>

        {/* 5. Tax Breakup & Total in Figures & Words */}
        <div className="invoice-totals-grid" style={{ marginBottom: '32px' }}>
          <div style={{ fontSize: '12.5px', color: '#374151', background: '#f9fafb', padding: '14px 16px', borderRadius: '8px', border: '1px solid #e5e7eb' }}>
            <div style={{ fontSize: '11px', textTransform: 'uppercase', color: '#6b7280', fontWeight: 700, marginBottom: '6px' }}>
              Total Invoice Value (In Words)
            </div>
            <div style={{ fontWeight: 700, color: '#111', lineHeight: 1.45 }}>
              {words}
            </div>
            {!pos.isExport && (
              <div style={{ marginTop: '10px', fontSize: '11.5px', color: '#6b7280' }}>
                Tax payable on reverse charge basis: No.
              </div>
            )}
          </div>

          <div style={{ width: '100%' }}>
            <table
              className="tax-table"
              style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12.5px' }}
            >
              <tbody>
                <tr>
                  <td style={{ color: '#4b5563' }}>{pos.isExport ? 'Subtotal' : 'Taxable Amount'}</td>
                  <td style={{ textAlign: 'right', fontWeight: 600 }}>
                    {currencySymbol}{tax.taxableAmount.toFixed(2)}
                  </td>
                </tr>
                {!pos.isExport && (
                  <>
                    <tr>
                      <td style={{ color: '#4b5563' }}>CGST ({tax.cgstRate}%)</td>
                      <td style={{ textAlign: 'right' }}>
                        {currencySymbol}{tax.cgstAmount.toFixed(2)}
                      </td>
                    </tr>
                    <tr>
                      <td style={{ color: '#4b5563' }}>SGST ({tax.sgstRate}%)</td>
                      <td style={{ textAlign: 'right' }}>
                        {currencySymbol}{tax.sgstAmount.toFixed(2)}
                      </td>
                    </tr>
                    <tr>
                      <td style={{ color: '#4b5563' }}>IGST ({tax.igstRate}%)</td>
                      <td style={{ textAlign: 'right' }}>
                        {currencySymbol}{tax.igstAmount.toFixed(2)}
                      </td>
                    </tr>
                  </>
                )}
                <tr style={{ background: '#f9fafb' }}>
                  <td style={{ fontWeight: 800, fontSize: '14px', color: '#111' }}>Total Invoice Value</td>
                  <td style={{ textAlign: 'right', fontWeight: 800, fontSize: '15px', color: '#111' }}>
                    {currencySymbol}{tax.totalAmount.toFixed(2)}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        {/* Signature Box */}
        <div className="flex-row" style={{ marginTop: '48px', alignItems: 'flex-end' }}>
          <div style={{ fontSize: '12px', color: '#6b7280', maxWidth: '380px' }}>
            {pos.isExport
              ? 'This is a computer-generated Invoice and does not require a physical signature under the Information Technology Act, 2000.'
              : 'This is a computer-generated GST Tax Invoice and does not require a physical signature under the Information Technology Act, 2000.'}
          </div>
          <div style={{ textAlign: 'right' }}>
            <div style={{ fontSize: '11px', color: '#6b7280', textTransform: 'uppercase', marginBottom: '5px' }}>
              For {VYOMA_COMPANY_INFO.name}
            </div>
            <div style={{ height: '38px', display: 'flex', justifyContent: 'flex-end', alignItems: 'center' }}>
              <span style={{ fontSize: '13px', fontStyle: 'italic', color: '#4b5563', borderBottom: '1px dashed #9ca3af', paddingBottom: '2px' }}>
                Authorized Signatory
              </span>
            </div>
          </div>
        </div>

        <div style={{ marginTop: '44px', paddingTop: '16px', borderTop: '1px solid #e5e7eb', textAlign: 'center', fontSize: '12px', color: '#9ca3af' }}>
          Thank you for learning on DigitalSanskrit &mdash; {VYOMA_COMPANY_INFO.name}.
        </div>
      </div>
    </div>
  );
}
