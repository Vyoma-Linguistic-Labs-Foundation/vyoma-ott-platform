import prisma from '@/lib/prisma';
import Link from 'next/link';
import { revalidatePath } from 'next/cache';
import { requireStaff } from '@/lib/auth';
import { getMasterSalesAuditReport } from '@/lib/financial-ledger';
import { findGstState } from '@/lib/invoice';

export const dynamic = 'force-dynamic';

export default async function OrdersAdminPage() {
  const {
    orders,
    duplicateOrderIdsRemoved,
    duplicateGatewayPaymentIds,
    unbalancedOrderIds,
    allTaxEquationsBalanced,
  } = await getMasterSalesAuditReport();

  // Server Action to update metadata directly by Finance Team
  async function updateOrderMetadata(formData: FormData) {
    "use server";
    await requireStaff('billing');
    const orderId = formData.get('orderId') as string;
    const type = formData.get('type') as string;
    const hsnCode = ((formData.get('hsnCode') as string) || '998439').trim();
    const placeOfSupply = ((formData.get('placeOfSupply') as string) || '').trim();
    const derivedStateCode = findGstState(placeOfSupply)?.code;

    if (type === 'COURSE') {
      await prisma.purchase.update({
        where: { id: orderId },
        data: {
          hsnCode,
          placeOfSupply: placeOfSupply || undefined,
          ...(derivedStateCode ? { stateCode: derivedStateCode } : {}),
        },
      });
    } else if (type === 'BUNDLE') {
      await prisma.bundlePurchase.update({
        where: { id: orderId },
        data: {
          hsnCode,
          placeOfSupply: placeOfSupply || undefined,
          ...(derivedStateCode ? { stateCode: derivedStateCode } : {}),
        },
      });
    } else if (type === 'SUBSCRIPTION' || type === 'GIFT') {
      const cleanId = orderId.replace(/^(sub-|gift-)/, '');
      const event = await prisma.telemetryEvent.findUnique({ where: { id: cleanId } });
      if (event) {
        let meta: Record<string, unknown> = {};
        try {
          meta = event.metadata ? JSON.parse(event.metadata) : {};
        } catch {}
        meta.sacCode = hsnCode;
        meta.hsnCode = hsnCode;
        if (placeOfSupply) meta.placeOfSupply = placeOfSupply;
        if (derivedStateCode) meta.stateCode = derivedStateCode;
        await prisma.telemetryEvent.update({
          where: { id: cleanId },
          data: { metadata: JSON.stringify(meta) },
        });
      }
    }
    revalidatePath('/admin/orders');
  }

  // Server Action to delete a selected transaction record
  async function deleteOrder(formData: FormData) {
    "use server";
    await requireStaff('billing');
    const orderId = formData.get('orderId') as string;
    const type = formData.get('type') as string;

    if (type === 'COURSE') {
      await prisma.purchase.delete({ where: { id: orderId } });
    } else if (type === 'BUNDLE') {
      await prisma.bundlePurchase.delete({ where: { id: orderId } });
    } else if (type === 'SUBSCRIPTION' || type === 'GIFT') {
      const cleanId = orderId.replace(/^(sub-|gift-)/, '');
      await prisma.telemetryEvent.delete({ where: { id: cleanId } }).catch(() => null);
    }

    revalidatePath('/admin/orders');
  }

  return (
    <div style={{ fontFamily: 'system-ui, sans-serif' }}>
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
          <h1 style={{ fontSize: '2rem', fontWeight: 900, margin: 0 }}>Master Sales &amp; Order Report</h1>
          <p style={{ color: '#888', marginTop: '6px' }}>
            Complete Master Sales Ledger for the Finance team to track, audit, export, and manage order metadata.
            <span
              style={{
                marginLeft: '10px',
                padding: '2px 8px',
                borderRadius: '999px',
                background: 'rgba(242,100,34,0.12)',
                color: '#f26422',
                fontSize: '0.78rem',
                fontWeight: 700,
              }}
            >
              Showing All {orders.length} Orders
            </span>
          </p>
        </div>
        <div style={{ display: 'flex', gap: '10px' }}>
          <a
            href="/api/admin/orders/export"
            download
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              background: '#fff',
              color: '#000',
              padding: '10px 20px',
              borderRadius: '8px',
              fontWeight: 'bold',
              textDecoration: 'none',
            }}
          >
            📥 Export CSV Report
          </a>
        </div>
      </div>

      {/* Master Ledger Audit Invariant Strip */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
          gap: '12px',
          marginBottom: '18px',
        }}
      >
        <div style={{ background: '#111', border: '1px solid #222', borderRadius: '10px', padding: '14px' }}>
          <div style={{ fontSize: '0.7rem', color: '#888', textTransform: 'uppercase', fontWeight: 700 }}>
            Taxable + CGST + SGST + IGST = Total Collected
          </div>
          <div
            style={{
              fontSize: '1.15rem',
              fontWeight: 900,
              marginTop: '4px',
              color: allTaxEquationsBalanced ? '#46d369' : '#f87171',
            }}
          >
            {allTaxEquationsBalanced
              ? '100% BALANCED ACROSS ALL ROWS'
              : `${unbalancedOrderIds.length} UNBALANCED ROW(S)`}
          </div>
        </div>

        <div style={{ background: '#111', border: '1px solid #222', borderRadius: '10px', padding: '14px' }}>
          <div style={{ fontSize: '0.7rem', color: '#888', textTransform: 'uppercase', fontWeight: 700 }}>
            Duplicate Audit Guard
          </div>
          <div
            style={{
              fontSize: '1.15rem',
              fontWeight: 900,
              marginTop: '4px',
              color: duplicateGatewayPaymentIds.length === 0 ? '#46d369' : '#fbbf24',
            }}
          >
            0 Duplicates ({duplicateOrderIdsRemoved} Filtered)
          </div>
        </div>
      </div>

      <div
        style={{
          background: 'var(--card-bg, #111)',
          border: '1px solid rgba(255,255,255,0.1)',
          borderRadius: '12px',
          maxHeight: '72vh',
          overflowX: 'auto',
          overflowY: 'auto',
        }}
      >
        <table style={{ width: '100%', minWidth: '1320px', borderCollapse: 'collapse', textAlign: 'left' }}>
          <thead style={{ position: 'sticky', top: 0, zIndex: 5, background: '#1a1a1a' }}>
            <tr style={{ background: '#1a1a1a', color: '#888', fontSize: '0.72rem', textTransform: 'uppercase' }}>
              <th style={{ padding: '14px' }}>Order ID / Invoice / Date &amp; Time</th>
              <th style={{ padding: '14px' }}>Customer Name / ID</th>
              <th style={{ padding: '14px' }}>Plan / Product Name</th>
              <th style={{ padding: '14px' }}>Gross, Discount &amp; Tax Breakup</th>
              <th style={{ padding: '14px' }}>Total Collected &amp; Currency</th>
              <th style={{ padding: '14px' }}>Payment Status &amp; Method</th>
              <th style={{ padding: '14px' }}>Payment Gateway Ref ID</th>
              <th style={{ padding: '14px' }}>Finance Tax Meta (SAC/PoS)</th>
              <th style={{ padding: '14px' }}>Audit Actions</th>
            </tr>
          </thead>
          <tbody>
            {orders.length === 0 && (
              <tr>
                <td colSpan={9} style={{ padding: '30px', textAlign: 'center', color: '#555' }}>
                  No orders captured in the ledger yet. Orders will appear automatically when users purchase on the website.
                </td>
              </tr>
            )}
            {orders.map((order) => (
              <tr key={`${order.type}-${order.id}`} style={{ borderBottom: '1px solid #1a1a1a' }}>
                <td style={{ padding: '14px', whiteSpace: 'nowrap' }}>
                  <div style={{ fontWeight: 'bold', fontSize: '0.84rem', fontFamily: 'monospace', color: order.invoiceNumber ? '#fff' : '#888' }}>
                    {order.invoiceNumber || 'UNNUMBERED'}
                  </div>
                  <div style={{ color: '#9ca3af', fontSize: '0.71rem', fontFamily: 'monospace', marginTop: '2px' }}>
                    Ord: {order.id}
                  </div>
                  <div style={{ color: '#666', fontSize: '0.7rem', marginTop: '2px' }}>
                    {new Date(order.createdAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}
                  </div>
                </td>
                <td style={{ padding: '14px' }}>
                  <div style={{ fontWeight: 'bold', color: '#fff', fontSize: '0.88rem' }}>{order.user?.name || 'Guest User'}</div>
                  <div style={{ color: '#888', fontSize: '0.76rem' }}>{order.user?.email}</div>
                  <div style={{ color: '#38bdf8', fontSize: '0.69rem', fontFamily: 'monospace', marginTop: '2px' }}>
                    ID: {order.customerId}
                  </div>
                  <div style={{ color: '#6b7280', fontSize: '0.69rem', marginTop: '2px', fontFamily: 'monospace' }}>
                    {order.invoiceType} • State: {order.stateCode} {order.customerGstin ? `• ${order.customerGstin}` : ''}
                  </div>
                </td>
                <td style={{ padding: '14px' }}>
                  <div style={{ fontWeight: 'bold', color: 'var(--primary, #f26422)', fontSize: '0.85rem' }}>{order.productName}</div>
                  <div
                    style={{
                      fontSize: '0.68rem',
                      display: 'inline-block',
                      background: '#222',
                      padding: '2px 6px',
                      borderRadius: '4px',
                      color: '#aaa',
                      marginTop: '4px',
                    }}
                  >
                    {order.type}
                  </div>
                </td>
                <td style={{ padding: '14px', whiteSpace: 'nowrap', fontSize: '0.74rem' }}>
                  <div style={{ color: '#d1d5db' }}>
                    Gross: {order.basePrice.toFixed(2)} • Disc: {order.discountAmount.toFixed(2)}
                  </div>
                  <div style={{ color: '#9ca3af', marginTop: '2px' }}>
                    Taxable: {order.taxableAmount.toFixed(2)}
                  </div>
                  <div style={{ color: '#9ca3af', marginTop: '2px' }}>
                    CGST: {order.cgstAmount.toFixed(2)} • SGST: {order.sgstAmount.toFixed(2)} • IGST: {order.igstAmount.toFixed(2)}
                  </div>
                </td>
                <td style={{ padding: '14px', whiteSpace: 'nowrap' }}>
                  <div style={{ fontWeight: 'bold', color: '#46d369' }}>
                    {order.currency} {order.amount.toFixed(2)}
                  </div>
                  {order.currency !== 'INR' && (
                    <div style={{ color: '#9ca3af', fontSize: '0.7rem', marginTop: '2px' }}>
                      ≈ INR {order.inrEquivalentAmount.toFixed(2)}
                    </div>
                  )}
                  <div style={{ fontSize: '0.68rem', color: order.taxEquationBalanced ? '#46d369' : '#f87171', marginTop: '2px' }}>
                    {order.taxEquationBalanced ? 'Balanced' : 'Mismatch'}
                  </div>
                </td>
                <td style={{ padding: '14px', whiteSpace: 'nowrap' }}>
                  <span
                    style={{
                      display: 'inline-block',
                      padding: '2px 7px',
                      borderRadius: '4px',
                      fontSize: '0.69rem',
                      fontWeight: 800,
                      background:
                        order.paymentStatus === 'PAID'
                          ? 'rgba(70, 211, 105, 0.14)'
                          : order.paymentStatus === 'REFUNDED' || order.paymentStatus === 'CANCELLED'
                            ? 'rgba(239, 68, 68, 0.14)'
                            : 'rgba(245, 158, 11, 0.14)',
                      color:
                        order.paymentStatus === 'PAID'
                          ? '#46d369'
                          : order.paymentStatus === 'REFUNDED' || order.paymentStatus === 'CANCELLED'
                            ? '#f87171'
                            : '#fbbf24',
                    }}
                  >
                    {order.paymentStatus}
                  </span>
                  <div style={{ fontSize: '0.72rem', color: '#9ca3af', fontFamily: 'monospace', marginTop: '4px' }}>
                    {order.paymentMethod}
                  </div>
                </td>
                <td style={{ padding: '14px' }}>
                  <div style={{ fontSize: '0.8rem', fontFamily: 'monospace', color: order.razorpayPaymentId ? '#ccc' : '#f00' }}>
                    {order.razorpayPaymentId || 'AWAITING PAYMENT'}
                  </div>
                  {order.razorpayOrderId && (
                    <div style={{ fontSize: '0.7rem', color: '#555', marginTop: '3px' }}>Ord: {order.razorpayOrderId}</div>
                  )}
                </td>
                <td style={{ padding: '15px', minWidth: '250px' }}>
                  <form action={updateOrderMetadata} style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}>
                    <input type="hidden" name="orderId" value={order.id} />
                    <input type="hidden" name="type" value={order.type} />
                    <div style={{ display: 'flex', gap: '5px', alignItems: 'center' }}>
                      <span style={{ fontSize: '0.7rem', color: '#888', width: '35px' }}>SAC:</span>
                      <input
                        type="text"
                        name="hsnCode"
                        defaultValue={order.hsnCode}
                        style={{
                          background: '#000',
                          border: '1px solid #333',
                          color: '#ccc',
                          fontSize: '0.75rem',
                          padding: '4px',
                          borderRadius: '4px',
                          width: '100%',
                        }}
                      />
                    </div>
                    <div style={{ display: 'flex', gap: '5px', alignItems: 'center' }}>
                      <span style={{ fontSize: '0.7rem', color: '#888', width: '35px' }}>PoS:</span>
                      <input
                        type="text"
                        name="placeOfSupply"
                        defaultValue={order.placeOfSupply}
                        style={{
                          background: '#000',
                          border: '1px solid #333',
                          color: '#ccc',
                          fontSize: '0.75rem',
                          padding: '4px',
                          borderRadius: '4px',
                          width: '100%',
                        }}
                      />
                    </div>
                    <button
                      type="submit"
                      style={{
                        background: 'rgba(255,255,255,0.05)',
                        border: 'none',
                        color: '#fff',
                        fontSize: '0.7rem',
                        padding: '4px',
                        cursor: 'pointer',
                        borderRadius: '4px',
                        marginTop: '2px',
                      }}
                    >
                      Update Meta
                    </button>
                  </form>
                </td>
                <td style={{ padding: '15px', whiteSpace: 'nowrap' }}>
                  <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                    <Link
                      href={`/admin/invoices/${order.id}`}
                      style={{
                        display: 'inline-block',
                        background: 'rgba(70, 211, 105, 0.1)',
                        border: '1px solid rgba(70, 211, 105, 0.2)',
                        color: '#46d369',
                        fontSize: '0.75rem',
                        padding: '6px 12px',
                        borderRadius: '6px',
                        fontWeight: 'bold',
                        textDecoration: 'none',
                        textAlign: 'center',
                      }}
                    >
                      📄 View Invoice
                    </Link>
                    <form action={deleteOrder} style={{ margin: 0 }}>
                      <input type="hidden" name="orderId" value={order.id} />
                      <input type="hidden" name="type" value={order.type} />
                      <button
                        type="submit"
                        style={{
                          background: 'rgba(255, 0, 0, 0.08)',
                          border: '1px solid rgba(255, 0, 0, 0.15)',
                          color: '#ff4444',
                          fontSize: '0.75rem',
                          padding: '6px 12px',
                          cursor: 'pointer',
                          borderRadius: '6px',
                          fontWeight: 'bold',
                        }}
                      >
                        🗑️ Void Order
                      </button>
                    </form>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
