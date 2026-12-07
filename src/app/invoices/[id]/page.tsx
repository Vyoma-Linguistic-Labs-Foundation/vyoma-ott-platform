import { notFound, redirect } from 'next/navigation';
import { getCurrentUser } from '@/lib/auth';
import { loadInvoiceData } from '@/lib/invoice-loader';
import TaxInvoiceDocument from '@/components/TaxInvoiceDocument';

export const dynamic = 'force-dynamic';

export default async function PublicInvoicePage({ params }: { params: Promise<{ id: string }> }) {
  const currentUser = await getCurrentUser();
  if (!currentUser) {
    redirect('/login');
  }

  const { id } = await params;
  const record = await loadInvoiceData(id);
  if (!record) {
    return notFound();
  }

  const isAuthorized =
    currentUser.id === record.user.id ||
    currentUser.role === 'ADMIN' ||
    currentUser.role === 'SUPER_ADMIN' ||
    currentUser.role === 'FINANCE';

  if (!isAuthorized) {
    return notFound();
  }

  return (
    <TaxInvoiceDocument
      record={record}
      backHref="/profile"
      backLabel="← Return to Dashboard"
      printVariant="black"
    />
  );
}
