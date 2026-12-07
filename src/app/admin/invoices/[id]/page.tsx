import { notFound } from 'next/navigation';
import { loadInvoiceData } from '@/lib/invoice-loader';
import TaxInvoiceDocument from '@/components/TaxInvoiceDocument';

export const dynamic = 'force-dynamic';

export default async function AdminInvoicePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const record = await loadInvoiceData(id);
  if (!record) {
    return notFound();
  }

  return (
    <TaxInvoiceDocument
      record={record}
      backHref="/admin/orders"
      backLabel="← Return to Financial Ledger"
      printVariant="blue"
    />
  );
}
