import Link from 'next/link';

export const metadata = {
  title: 'Page not found',
};

/** 404 for unknown URLs and for notFound() calls. */
export default function NotFound() {
  return (
    <main style={{ minHeight: '70vh', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '120px 20px 40px', color: '#fff' }}>
      <div style={{ maxWidth: '520px', textAlign: 'center' }}>
        <div style={{ fontSize: '3rem', fontWeight: 900, color: 'var(--primary, #f26422)', marginBottom: '8px' }}>404</div>
        <h1 style={{ fontSize: '1.6rem', margin: '0 0 10px' }}>Page not found</h1>
        <p style={{ color: '#aaa', lineHeight: 1.6, margin: '0 0 24px' }}>
          The page you are looking for has moved or does not exist.
        </p>
        <div style={{ display: 'flex', gap: '12px', justifyContent: 'center', flexWrap: 'wrap' }}>
          <Link href="/" style={{ background: 'var(--primary, #f26422)', color: '#fff', borderRadius: '8px', padding: '12px 22px', fontWeight: 700, textDecoration: 'none' }}>
            Go to home
          </Link>
          <Link href="/explore" style={{ color: '#fff', border: '1px solid #555', borderRadius: '8px', padding: '12px 22px', fontWeight: 700, textDecoration: 'none' }}>
            Explore courses
          </Link>
        </div>
      </div>
    </main>
  );
}
