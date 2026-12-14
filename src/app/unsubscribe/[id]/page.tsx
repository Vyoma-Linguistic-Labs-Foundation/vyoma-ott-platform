import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import prisma from '@/lib/prisma';
import { isValidUnsubscribeToken, unsubscribeLead } from '@/lib/leads';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Unsubscribe', robots: { index: false, follow: false } };

/**
 * Unsubscribe link from lead emails. It asks for a click first, so mail scanners that open every
 * link do not unsubscribe people by accident.
 */
export default async function UnsubscribePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ t?: string; done?: string }>;
}) {
  const { id } = await params;
  const { t = '', done } = await searchParams;
  const valid = isValidUnsubscribeToken(id, t);
  const lead = valid ? await prisma.lead.findUnique({ where: { id }, select: { status: true } }) : null;

  async function confirm() {
    'use server';
    const ok = await unsubscribeLead(id, t);
    redirect(ok ? `/unsubscribe/${id}?t=${t}&done=1` : `/unsubscribe/${id}`);
  }

  const box: React.CSSProperties = { maxWidth: 480, margin: '18vh auto 0', padding: '36px 28px', background: '#0b1220', border: '1px solid rgba(255,255,255,0.08)', borderRadius: 16, textAlign: 'center', color: '#e2e8f0' };
  const btn: React.CSSProperties = { marginTop: 18, padding: '12px 24px', background: '#f26422', color: '#fff', border: 0, borderRadius: 8, fontWeight: 700, cursor: 'pointer', fontSize: '0.95rem' };

  return (
    <main style={{ minHeight: '100vh', background: '#030b17', padding: '0 16px' }}>
      <div style={box}>
        {!lead ? (
          <>
            <h1 style={{ fontSize: '1.4rem', margin: 0 }}>This link is not valid</h1>
            <p style={{ color: '#94a3b8' }}>Please use the unsubscribe link from your latest email, or contact support.</p>
          </>
        ) : done || lead.status === 'UNSUBSCRIBED' ? (
          <>
            <h1 style={{ fontSize: '1.4rem', margin: 0 }}>You are unsubscribed</h1>
            <p style={{ color: '#94a3b8' }}>We will not send you any more update emails. You can subscribe again at any time from the bottom of any page.</p>
          </>
        ) : (
          <>
            <h1 style={{ fontSize: '1.4rem', margin: 0 }}>Unsubscribe from Vyoma updates?</h1>
            <p style={{ color: '#94a3b8' }}>You will stop receiving emails about new courses, releases and offers.</p>
            <form action={confirm}>
              <button type="submit" style={btn}>Unsubscribe</button>
            </form>
          </>
        )}
        <p style={{ marginTop: 24 }}><Link href="/" style={{ color: '#f26422' }}>Back to Vyoma</Link></p>
      </div>
    </main>
  );
}
