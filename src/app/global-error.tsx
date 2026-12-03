'use client'; // Error boundaries must be Client Components

/**
 * Last-resort error page when the root layout itself fails (NFR-012). It replaces the root
 * layout, so it renders its own <html>/<body> and inline styles (globals.css is not loaded).
 */
export default function GlobalError({
  error,
  unstable_retry,
}: {
  error: Error & { digest?: string };
  unstable_retry: () => void;
}) {
  return (
    <html lang="en">
      <body style={{ margin: 0, minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#030b17', color: '#fff', fontFamily: 'system-ui, -apple-system, sans-serif', padding: '20px' }}>
        <title>Something went wrong | Vyoma</title>
        <div style={{ maxWidth: '520px', textAlign: 'center' }}>
          <h1 style={{ fontSize: '1.6rem', margin: '0 0 10px' }}>Something went wrong</h1>
          <p style={{ color: '#aaa', lineHeight: 1.6, margin: '0 0 24px' }}>
            The site could not be loaded right now. Please try again in a moment.
          </p>
          <button
            onClick={() => unstable_retry()}
            style={{ background: '#f26422', color: '#fff', border: 'none', borderRadius: '8px', padding: '12px 22px', fontWeight: 700, cursor: 'pointer' }}
          >
            Try again
          </button>
          {error.digest && (
            <p style={{ color: '#666', fontSize: '0.75rem', marginTop: '24px' }}>Reference: {error.digest}</p>
          )}
        </div>
      </body>
    </html>
  );
}
