import { redirect } from 'next/navigation';

// Rendered per request (as before): the root layout no longer forces dynamic rendering, and this
// page reads the database, which is not available at build time. Opt in to caching deliberately.
export const dynamic = 'force-dynamic';

export default function RefundAndCancellationPolicyRedirectPage() {
  redirect('/shipping-and-cancellation-and-refund-policy');
}
