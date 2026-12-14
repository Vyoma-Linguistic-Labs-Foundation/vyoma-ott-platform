"use client";

import Link from 'next/link';
import { Sparkles } from 'lucide-react';
import { useViewerKind } from './useAuthStatus';

/**
 * Call to action on category pages, chosen in the browser because the pages are cached and the
 * same for everyone: visitors are asked to sign up, free members to upgrade, subscribers see nothing.
 */
export default function CategoryCta({ categoryName }: { categoryName: string }) {
  const viewer = useViewerKind();
  if (viewer === null || viewer === 'paid') return null;

  const guest = viewer === 'guest';
  return (
    <aside aria-label="Get full access" style={{
      margin: '28px 0', padding: '22px clamp(16px, 3vw, 28px)', borderRadius: 16,
      background: 'linear-gradient(120deg, rgba(242,100,34,0.18), rgba(168,85,247,0.10))', border: '1px solid rgba(242,100,34,0.3)',
      display: 'flex', flexWrap: 'wrap', gap: 16, alignItems: 'center', justifyContent: 'space-between',
    }}>
      <div style={{ display: 'flex', gap: 12, alignItems: 'flex-start', flex: '1 1 280px', minWidth: 0 }}>
        <Sparkles size={24} color="#f26422" style={{ flexShrink: 0, marginTop: 2 }} aria-hidden="true" />
        <div>
          <div style={{ color: '#fff', fontWeight: 700, fontSize: '1.05rem' }}>
            {guest ? `Start learning ${categoryName} for free` : `Unlock every ${categoryName} title`}
          </div>
          <div style={{ color: '#cbd5e1', fontSize: '0.88rem', marginTop: 4, lineHeight: 1.5 }}>
            {guest
              ? 'Create a free account to watch free content, save your progress and earn certificates.'
              : 'Gold and Platinum members get every course, audiobook and e-book, plus certificates.'}
          </div>
        </div>
      </div>
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
        {guest && (
          <Link href="/register" style={{ padding: '11px 20px', borderRadius: 8, background: '#f26422', color: '#fff', fontWeight: 700, textDecoration: 'none', fontSize: '0.9rem' }}>
            Create free account
          </Link>
        )}
        <Link href="/subscribe" style={{
          padding: '11px 20px', borderRadius: 8, fontWeight: 700, textDecoration: 'none', fontSize: '0.9rem',
          ...(guest ? { background: 'rgba(255,255,255,0.08)', color: '#fff', border: '1px solid rgba(255,255,255,0.18)' } : { background: '#f26422', color: '#fff' }),
        }}>
          {guest ? 'See plans' : 'Upgrade now'}
        </Link>
      </div>
    </aside>
  );
}
