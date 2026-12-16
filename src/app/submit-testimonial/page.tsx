import NavBar from '@/app/components/NavBar';
import SubmitTestimonialClient from './SubmitTestimonialClient';
import Link from 'next/link';
import { getSessionIdentity } from '@/lib/auth';

// Rendered per request (as before): the root layout no longer forces dynamic rendering, and this
// page reads the database, which is not available at build time. Opt in to caching deliberately.
export const dynamic = 'force-dynamic';

export default async function SubmitTestimonialPage() {
  const user = await getSessionIdentity();
  return (
    <main style={{ minHeight: '100vh', background: 'var(--background)' }}>
      <NavBar />
      <div style={{ padding: 'clamp(96px, 12vw, 160px) 5% 50px', maxWidth: '800px', margin: '0 auto' }}>
        <div style={{ textAlign: 'center', marginBottom: '40px' }}>
          <h1 style={{ fontSize: '2.5rem', fontWeight: 900, marginBottom: '10px' }}>Share Your Vyoma Experience</h1>
          <p style={{ color: '#aaa', fontSize: '1.1rem' }}>We'd love to hear how Vyoma has helped you on your journey to learning Sanskrit!</p>
        </div>
        
        {user ? (
          <SubmitTestimonialClient defaultName={(user as any).name || ''} />
        ) : (
          <div style={{ textAlign: 'center', padding: '32px 20px', borderRadius: '16px', border: '1px solid rgba(255,255,255,0.1)', background: 'rgba(255,255,255,0.03)' }}>
            <p style={{ color: '#d1d5db', fontSize: '1.05rem', margin: '0 0 18px' }}>Please sign in to share your experience.</p>
            <Link href="/login?redirect=%2Fsubmit-testimonial" className="premium-glow-btn" style={{ display: 'inline-flex' }}>
              Sign in to continue
            </Link>
            <p style={{ color: '#9ca3af', fontSize: '0.9rem', margin: '14px 0 0' }}>
              New here? <Link href="/register?redirect=%2Fsubmit-testimonial" style={{ color: 'var(--primary)' }}>Register for free</Link>
            </p>
          </div>
        )}
      </div>
    </main>
  );
}
