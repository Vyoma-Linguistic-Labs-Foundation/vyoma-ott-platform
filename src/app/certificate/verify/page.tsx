import type { Metadata } from 'next';
import Link from 'next/link';
import { Award, CheckCircle2, Search, ShieldCheck, XCircle, ArrowRight } from 'lucide-react';
import prisma from '@/lib/prisma';
import { getCurrentUser } from '@/lib/auth';
import { buildPageMetadata } from '@/lib/seo-schema';
import {
  formatCertificateRecipient,
  normalizeCertificateCode,
} from '@/lib/certificate-verify';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = buildPageMetadata({
  title: 'Verify Certificates — Official Credential Verification',
  description:
    'Verify authentic Digital Sanskrit and Sanskrit From Home completion certificates issued by Vyoma Linguistic Labs Foundation using the certificate verification code.',
  path: '/certificate/verify',
  keywords: [
    'verify Vyoma certificate',
    'Sanskrit course certificate verification',
    'Digital Sanskrit certification',
  ],
});

export default async function VerifyCertificatePage({
  searchParams,
}: {
  searchParams: Promise<{ code?: string }>;
}) {
  const resolvedParams = await searchParams;
  const queryCode = normalizeCertificateCode(resolvedParams?.code);
  const user = await getCurrentUser().catch(() => null);

  let verifiedCert: {
    id: string;
    code: string;
    issuedAt: Date;
    user: { name: string | null; email: string | null } | null;
    course: { id: string; title: string } | null;
  } | null = null;

  if (queryCode && queryCode.toLowerCase() !== 'undefined') {
    try {
      verifiedCert = await prisma.certificate.findFirst({
        where: {
          OR: [
            { code: { equals: queryCode, mode: 'insensitive' } },
            { id: queryCode },
          ],
        },
        include: {
          user: { select: { name: true, email: true } },
          course: { select: { id: true, title: true } },
        },
      });
    } catch {
      verifiedCert = null;
    }
  }

  let myCertificates: Array<{
    id: string;
    code: string;
    issuedAt: Date;
    course: { id: string; title: string };
  }> = [];

  if (user?.id) {
    try {
      myCertificates = await prisma.certificate.findMany({
        where: { userId: user.id },
        orderBy: { issuedAt: 'desc' },
        take: 10,
        include: {
          course: { select: { id: true, title: true } },
        },
      });
    } catch {
      myCertificates = [];
    }
  }

  return (
    <div
      style={{
        minHeight: '100vh',
        background: 'radial-gradient(circle at 20% 0%, #161d2f 0%, #050a14 60%, #030712 100%)',
        color: '#fff',
        padding: '40px 20px 80px',
        fontFamily: 'system-ui, -apple-system, sans-serif',
      }}
    >
      <div style={{ maxWidth: '820px', margin: '0 auto' }}>
        <div style={{ marginBottom: '28px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
          <Link
            href="/"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '8px',
              padding: '9px 18px',
              borderRadius: '30px',
              background: 'rgba(255,255,255,0.05)',
              border: '1px solid rgba(255,255,255,0.12)',
              color: '#e2e8f0',
              textDecoration: 'none',
              fontSize: '0.88rem',
              fontWeight: 600,
            }}
          >
            ← Back to Home
          </Link>

          <Link
            href="/profile#certificates"
            style={{
              color: '#c9922a',
              textDecoration: 'none',
              fontSize: '0.88rem',
              fontWeight: 700,
            }}
          >
            View My Certificates →
          </Link>
        </div>

        <div
          style={{
            background: 'rgba(13, 20, 35, 0.85)',
            border: '1px solid rgba(255,255,255,0.1)',
            borderRadius: '20px',
            padding: '36px 32px',
            boxShadow: '0 25px 60px rgba(0,0,0,0.5)',
            backdropFilter: 'blur(16px)',
          }}
        >
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', padding: '6px 14px', borderRadius: '999px', background: 'rgba(201, 146, 42, 0.12)', border: '1px solid rgba(201, 146, 42, 0.35)', color: '#c9922a', fontSize: '0.78rem', fontWeight: 800, letterSpacing: '0.8px', textTransform: 'uppercase', marginBottom: '16px' }}>
            <ShieldCheck size={15} /> Official Credential Verification
          </div>

          <h1 style={{ fontSize: 'clamp(1.7rem, 3vw, 2.3rem)', fontWeight: 800, margin: '0 0 10px 0', color: '#fff' }}>
            Verify Vyoma Certificate
          </h1>
          <p style={{ color: '#94a3b8', fontSize: '0.96rem', lineHeight: 1.6, margin: '0 0 28px 0' }}>
            Enter the unique verification code printed on a Digital Sanskrit or Sanskrit From Home certificate (for example, <code style={{ color: '#c9922a', background: 'rgba(201, 146, 42,0.08)', padding: '2px 7px', borderRadius: '6px' }}>VYOMA-CERT-A1B2C3D4</code>) to confirm its authenticity.
          </p>

          <form
            action="/certificate/verify"
            method="GET"
            style={{
              display: 'flex',
              gap: '12px',
              flexWrap: 'wrap',
              marginBottom: queryCode ? '28px' : '0',
            }}
          >
            <div style={{ flex: '1 1 260px', position: 'relative' }}>
              <Search
                size={18}
                color="#64748b"
                style={{ position: 'absolute', left: '16px', top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none' }}
              />
              <input
                type="text"
                name="code"
                defaultValue={queryCode}
                required
                placeholder="Enter verification code (e.g. VYOMA-CERT-XXXX)"
                aria-label="Certificate verification code"
                style={{
                  width: '100%',
                  padding: '14px 16px 14px 44px',
                  borderRadius: '12px',
                  border: '1px solid rgba(255,255,255,0.16)',
                  background: 'rgba(0,0,0,0.4)',
                  color: '#fff',
                  fontSize: '0.96rem',
                  fontFamily: 'monospace',
                  outline: 'none',
                  boxSizing: 'border-box',
                }}
              />
            </div>
            <button
              type="submit"
              style={{
                padding: '14px 26px',
                borderRadius: '12px',
                border: 'none',
                background: 'linear-gradient(135deg, #f26422 0%, #ff8c53 100%)',
                color: '#fff',
                fontWeight: 800,
                fontSize: '0.95rem',
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '8px',
                boxShadow: '0 8px 24px rgba(242,100,34,0.35)',
              }}
            >
              <Award size={18} /> Verify Now
            </button>
          </form>

          {queryCode && verifiedCert && (
            <div
              style={{
                background: 'linear-gradient(135deg, rgba(16, 185, 129, 0.14) 0%, rgba(6, 78, 59, 0.2) 100%)',
                border: '1px solid rgba(16, 185, 129, 0.45)',
                borderRadius: '16px',
                padding: '24px',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', color: '#34d399', fontWeight: 800, fontSize: '1.05rem', marginBottom: '16px' }}>
                <CheckCircle2 size={22} /> Authentic Vyoma Certificate Verified
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '16px', marginBottom: '20px' }}>
                <div>
                  <div style={{ fontSize: '0.72rem', color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.6px', fontWeight: 700 }}>Recipient</div>
                  <div style={{ fontSize: '1.05rem', color: '#fff', fontWeight: 700, marginTop: '4px' }}>
                    {formatCertificateRecipient(verifiedCert.user)}
                  </div>
                </div>
                <div>
                  <div style={{ fontSize: '0.72rem', color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.6px', fontWeight: 700 }}>Course Completed</div>
                  <div style={{ fontSize: '1.05rem', color: '#fff', fontWeight: 700, marginTop: '4px' }}>
                    {verifiedCert.course?.title?.replace(/&amp;/g, '&') || 'Vyoma Sanskrit Course'}
                  </div>
                </div>
                <div>
                  <div style={{ fontSize: '0.72rem', color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.6px', fontWeight: 700 }}>Issued Date</div>
                  <div style={{ fontSize: '1rem', color: '#e2e8f0', fontWeight: 600, marginTop: '4px' }}>
                    {new Date(verifiedCert.issuedAt).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })}
                  </div>
                </div>
                <div>
                  <div style={{ fontSize: '0.72rem', color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.6px', fontWeight: 700 }}>Serial Code</div>
                  <div style={{ fontSize: '1rem', color: '#c9922a', fontWeight: 800, fontFamily: 'monospace', marginTop: '4px' }}>
                    {verifiedCert.code}
                  </div>
                </div>
              </div>

              <Link
                href={`/certificate/${encodeURIComponent(verifiedCert.code)}`}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '8px',
                  padding: '10px 20px',
                  borderRadius: '10px',
                  background: '#10b981',
                  color: '#042f2e',
                  fontWeight: 800,
                  textDecoration: 'none',
                  fontSize: '0.9rem',
                }}
              >
                View Printable Certificate <ArrowRight size={16} />
              </Link>
            </div>
          )}

          {queryCode && !verifiedCert && (
            <div
              style={{
                background: 'rgba(239, 68, 68, 0.1)',
                border: '1px solid rgba(239, 68, 68, 0.4)',
                borderRadius: '16px',
                padding: '20px 22px',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', color: '#f87171', fontWeight: 800, fontSize: '1rem', marginBottom: '6px' }}>
                <XCircle size={20} /> No Certificate Found
              </div>
              <p style={{ color: '#cbd5e1', fontSize: '0.9rem', margin: 0, lineHeight: 1.5 }}>
                No issued certificate matches verification code <strong style={{ color: '#fff', fontFamily: 'monospace' }}>{queryCode}</strong>. Please check the serial code carefully and try again.
              </p>
            </div>
          )}
        </div>

        {myCertificates.length > 0 && (
          <div
            style={{
              marginTop: '28px',
              background: 'rgba(13, 20, 35, 0.7)',
              border: '1px solid rgba(255,255,255,0.08)',
              borderRadius: '18px',
              padding: '24px 28px',
            }}
          >
            <h2 style={{ fontSize: '1.1rem', fontWeight: 700, margin: '0 0 14px 0', color: '#c9922a', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Award size={18} /> Your Earned Certificates
            </h2>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              {myCertificates.map((c) => (
                <div
                  key={c.id}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    flexWrap: 'wrap',
                    gap: '12px',
                    padding: '12px 16px',
                    borderRadius: '12px',
                    background: 'rgba(255,255,255,0.03)',
                    border: '1px solid rgba(255,255,255,0.06)',
                  }}
                >
                  <div>
                    <div style={{ fontWeight: 700, color: '#fff', fontSize: '0.95rem' }}>
                      {c.course.title.replace(/&amp;/g, '&')}
                    </div>
                    <div style={{ fontSize: '0.78rem', color: '#94a3b8', marginTop: '3px', fontFamily: 'monospace' }}>
                      {c.code} • Issued {new Date(c.issuedAt).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' })}
                    </div>
                  </div>
                  <Link
                    href={`/certificate/${encodeURIComponent(c.code)}`}
                    style={{
                      padding: '8px 16px',
                      borderRadius: '8px',
                      background: 'rgba(242,100,34,0.16)',
                      border: '1px solid rgba(242,100,34,0.4)',
                      color: '#ff9666',
                      textDecoration: 'none',
                      fontSize: '0.84rem',
                      fontWeight: 700,
                    }}
                  >
                    Open Certificate →
                  </Link>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
