'use client'; // Error boundaries must be Client Components

import { useEffect } from 'react';
import Link from 'next/link';
import { isStaleBuildError, reloadForNewBuild } from '@/lib/stale-build';
import EmojiIcon from '@/app/components/EmojiIcon';

/**
 * Shown when a page fails while rendering (NFR-012). The real error stays on the server and in
 * the logs; the visitor sees a short message, a retry and a way home. `digest` matches the
 * server-side log entry, so support can find it.
 */
export default function Error({
  error,
  unstable_retry,
}: {
  error: Error & { digest?: string };
  unstable_retry: () => void;
}) {
  useEffect(() => {
    console.error('[page error]', error.digest || '', error.message);
    // A deploy happened while this tab was open: load the new build instead of an error page
    if (isStaleBuildError(error)) reloadForNewBuild();
  }, [error]);

  return (
    <main style={{ minHeight: '70vh', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '120px 20px 40px', color: '#fff' }}>
      <div style={{ maxWidth: '520px', textAlign: 'center' }}>
        <div style={{ fontSize: '2.5rem', marginBottom: '12px' }}><EmojiIcon char="🪔" /></div>
        <h1 style={{ fontSize: '1.6rem', margin: '0 0 10px' }}>Something went wrong</h1>
        <p style={{ color: '#aaa', lineHeight: 1.6, margin: '0 0 24px' }}>
          This page could not be loaded right now. Please try again in a moment.
        </p>
        <div style={{ display: 'flex', gap: '12px', justifyContent: 'center', flexWrap: 'wrap' }}>
          <button
            onClick={() => unstable_retry()}
            style={{ background: 'var(--primary, #f26422)', color: '#fff', border: 'none', borderRadius: '8px', padding: '12px 22px', fontWeight: 700, cursor: 'pointer' }}
          >
            Try again
          </button>
          <Link href="/" style={{ color: '#fff', border: '1px solid #555', borderRadius: '8px', padding: '12px 22px', fontWeight: 700, textDecoration: 'none' }}>
            Go to home
          </Link>
        </div>
        {error.digest && (
          <p style={{ color: '#666', fontSize: '0.75rem', marginTop: '24px' }}>Reference: {error.digest}</p>
        )}
      </div>
    </main>
  );
}
