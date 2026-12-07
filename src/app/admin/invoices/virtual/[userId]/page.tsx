import { notFound } from 'next/navigation';
import { loadVirtualUserInvoice } from '@/lib/invoice-loader';
import TaxInvoiceDocument from '@/components/TaxInvoiceDocument';

export const dynamic = 'force-dynamic';

export default async function VirtualInvoicePage({ params }: { params: Promise<{ userId: string }> }) {
  const { userId } = await params;
  const record = await loadVirtualUserInvoice(userId);
  if (!record) {
    return notFound();
  }

  return (
    <TaxInvoiceDocument
      record={record}
      backHref="/admin/orders"
      backLabel="← Back to Ledger"
      printVariant="blue"
      isVirtualPreview={true}
    />
  );
}
