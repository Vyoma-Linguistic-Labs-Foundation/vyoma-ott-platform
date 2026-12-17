import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowLeft, BookOpen, Compass, HelpCircle, RotateCcw, Scale, ShieldCheck } from 'lucide-react';
import NavBar from '../components/NavBar';
import Footer from '../components/Footer';
import FAQClient from './FAQClient';
import { FAQ_ITEMS } from '@/lib/faq-data';
import { getSystemSettingsMap } from '@/lib/settings';
import { SUPPORT_EMAIL, resolveSupportPhone, formatPhoneForDisplay } from '@/lib/contact';
import { buildBreadcrumbSchema, buildFaqSchema, buildPageMetadata, serializeJsonLd } from '@/lib/seo-schema';

// Rendered per request (as before): the root layout no longer forces dynamic rendering, and this
// page reads the database, which is not available at build time. Opt in to caching deliberately.
export const dynamic = 'force-dynamic';

export const metadata: Metadata = buildPageMetadata({
  title: 'FAQ & User Guide',
  description:
    'Answers on streaming Digital Sanskrit series, enrolling in Sanskrit From Home courses, certificates, Gold & Platinum subscriptions, and study tools.',
  path: '/faq',
  keywords: [
    'Vyoma OTT FAQ',
    'Digital Sanskrit help',
    'Sanskrit From Home guide',
    'Vyoma subscription FAQ',
  ],
});

export default async function FAQPage() {
  // Contact buttons use Admin → Contact settings, falling back to the canonical Vyoma support contact
  const settings = await getSystemSettingsMap();
  const phone = resolveSupportPhone(settings.get('CONTACT_PHONE_NUMBER'));
  const email = settings.get('CONTACT_EMAIL_ADDRESS') || SUPPORT_EMAIL;
  const whatsappEnabled = settings.get('CONTACT_WHATSAPP_ENABLED') !== 'false';
  const whatsappPhone = whatsappEnabled ? resolveSupportPhone(settings.get('CONTACT_WHATSAPP_NUMBER')) : '';
  const whatsappDigits = whatsappPhone.replace(/\D/g, '');
  const faqSchema = buildFaqSchema(FAQ_ITEMS);
  const breadcrumbSchema = buildBreadcrumbSchema([
    { name: 'Home', path: '/' },
    { name: 'FAQ & User Guide', path: '/faq' },
  ]);

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd([faqSchema, breadcrumbSchema]) }}
      />
      <NavBar />
      <style>{`
        html { scroll-behavior: smooth; }
        .back-btn-pill:hover, .back-btn-pill:focus-visible {
          background: rgba(255, 255, 255, 0.12) !important;
          border-color: rgba(255, 255, 255, 0.3) !important;
          color: #fff !important;
        }
      `}</style>

      <main
        className="legal-main"
        style={{
          minHeight: '100vh',
          background: 'radial-gradient(ellipse at top, #141b2d 0%, #080b12 70%)',
          color: '#e2e8f0',
          fontFamily: "'Futura', 'Futura PT', 'Jost', 'Outfit', 'Inter', system-ui, -apple-system, sans-serif",
        }}
      >
        <div className="legal-container">
          {/* Back Navigation */}
          <div style={{ marginBottom: '24px' }}>
            <Link
              href="/"
              className="back-btn-pill"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '8px',
                minHeight: '40px',
                padding: '8px 18px',
                borderRadius: '30px',
                background: 'rgba(255, 255, 255, 0.05)',
                border: '1px solid rgba(255, 255, 255, 0.1)',
                color: '#94a3b8',
                fontSize: '0.88rem',
                fontWeight: 600,
                textDecoration: 'none',
                transition: 'all 0.2s ease',
              }}
            >
              <ArrowLeft size={16} aria-hidden="true" /> Back to Home
            </Link>
          </div>

          {/* Unified Hero Header Card */}
          <header
            className="legal-header"
            style={{
              background: 'linear-gradient(135deg, rgba(20, 27, 45, 0.85) 0%, rgba(10, 15, 28, 0.96) 100%)',
              border: '1px solid rgba(255, 255, 255, 0.1)',
              borderRadius: '20px',
              marginBottom: '24px',
              boxShadow: '0 20px 40px rgba(0, 0, 0, 0.4)',
              position: 'relative',
              overflow: 'hidden',
            }}
          >
            <div style={{
              position: 'absolute',
              top: '-60px',
              right: '-60px',
              width: '200px',
              height: '200px',
              borderRadius: '50%',
              background: 'radial-gradient(circle, rgba(201, 146, 42, 0.14) 0%, transparent 70%)',
              pointerEvents: 'none',
            }} />

            <div style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', background: 'rgba(242, 100, 34, 0.12)', border: '1px solid rgba(242, 100, 34, 0.3)', padding: '6px 14px', borderRadius: '20px', color: '#ff8c53', fontSize: '0.82rem', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '16px' }}>
              <BookOpen size={15} aria-hidden="true" /> Platform User Guide &amp; FAQ
            </div>

            <h1 style={{
              fontSize: 'clamp(1.85rem, 3.5vw, 2.8rem)',
              fontWeight: 900,
              color: '#ffffff',
              letterSpacing: '-0.02em',
              lineHeight: 1.2,
              margin: '0 0 12px',
            }}>
              OTT 2.0 User Guide
            </h1>

            <p style={{
              fontSize: '1.05rem',
              color: '#94a3b8',
              maxWidth: '72ch',
              lineHeight: 1.65,
              margin: '0 0 22px',
            }}>
              Everything you need to know to sign in seamlessly, explore courses and e-books, manage subscriptions, and get the most out of Vyoma Digital Sanskrit OTT 2.0.
            </p>

            <div style={{
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              gap: '12px',
              paddingTop: '16px',
              borderTop: '1px solid rgba(255, 255, 255, 0.08)',
              fontSize: '0.85rem',
            }}>
              <a
                href="#migration-guide"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '8px',
                  background: 'rgba(201, 146, 42, 0.12)',
                  border: '1px solid rgba(201, 146, 42, 0.3)',
                  color: '#c9922a',
                  padding: '8px 14px',
                  borderRadius: '10px',
                  fontWeight: 700,
                  textDecoration: 'none',
                }}
              >
                <Compass size={15} aria-hidden="true" /> Migrating from the Old Portal? Quick Start ↓
              </a>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', background: 'rgba(255, 255, 255, 0.05)', padding: '8px 12px', borderRadius: '10px', border: '1px solid rgba(255,255,255,0.06)', color: '#cbd5e1' }}>
                <HelpCircle size={15} color="#38bdf8" aria-hidden="true" /> {FAQ_ITEMS.length} Essential Guides
              </span>
            </div>
          </header>

          {/* Aligned Guide & Accordion Content */}
          <FAQClient />

          {/* Unified Support Footer Box (same 100% container width) */}
          <section
            style={{
              marginTop: '28px',
              padding: '32px',
              background: 'linear-gradient(135deg, rgba(20, 27, 45, 0.85) 0%, rgba(10, 15, 28, 0.95) 100%)',
              borderRadius: '20px',
              border: '1px solid rgba(201, 146, 42, 0.22)',
              boxShadow: '0 16px 36px rgba(0, 0, 0, 0.35)',
            }}
          >
            <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '20px' }}>
              <div style={{ maxWidth: '520px' }}>
                <h2 style={{ fontSize: '1.45rem', fontWeight: 800, margin: '0 0 8px', color: '#ffffff' }}>
                  Still Need Help?
                </h2>
                <p style={{ color: '#94a3b8', margin: 0, lineHeight: 1.6, fontSize: '0.96rem' }}>
                  Our learner support team is happy to assist you with account access, billing, certificates, or technical issues.
                </p>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px 18px', marginTop: '12px', fontSize: '0.9rem', color: '#e2e8f0', fontWeight: 600 }}>
                  <span>Phone: <a href={`tel:${phone}`} style={{ color: '#34d399', textDecoration: 'none' }}>{formatPhoneForDisplay(phone)}</a></span>
                  {whatsappDigits && (
                    <span>WhatsApp: <a href={`https://wa.me/${whatsappDigits}`} target="_blank" rel="noopener noreferrer" style={{ color: '#4ade80', textDecoration: 'none' }}>{formatPhoneForDisplay(whatsappPhone)}</a></span>
                  )}
                  <span>Email: <a href={`mailto:${email}`} style={{ color: '#60a5fa', textDecoration: 'none' }}>{email}</a></span>
                </div>
              </div>

              <div className="legal-actions" style={{ alignItems: 'center' }}>
                {whatsappDigits && (
                  <a
                    href={`https://wa.me/${whatsappDigits}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '8px',
                      minHeight: '44px',
                      background: '#25D366',
                      color: '#fff',
                      padding: '10px 20px',
                      borderRadius: '10px',
                      fontWeight: 700,
                      textDecoration: 'none',
                      fontSize: '0.9rem',
                    }}
                  >
                    WhatsApp {formatPhoneForDisplay(whatsappPhone)}
                  </a>
                )}
                <a
                  href={`tel:${phone}`}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '8px',
                    minHeight: '44px',
                    background: '#10b981',
                    color: '#fff',
                    padding: '10px 20px',
                    borderRadius: '10px',
                    fontWeight: 700,
                    textDecoration: 'none',
                    fontSize: '0.9rem',
                  }}
                >
                  Call {formatPhoneForDisplay(phone)}
                </a>
                <a
                  href={`mailto:${email}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '8px',
                    minHeight: '44px',
                    background: '#3b82f6',
                    color: '#fff',
                    padding: '10px 20px',
                    borderRadius: '10px',
                    fontWeight: 700,
                    textDecoration: 'none',
                    fontSize: '0.9rem',
                  }}
                >
                  Email {email}
                </a>
              </div>
            </div>

            <div className="legal-actions" style={{ marginTop: '22px', paddingTop: '20px', borderTop: '1px solid rgba(255, 255, 255, 0.08)' }}>
              <Link
                href="/terms-and-conditions"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '8px',
                  minHeight: '40px',
                  background: 'rgba(255, 255, 255, 0.05)',
                  color: '#cbd5e1',
                  padding: '8px 16px',
                  borderRadius: '10px',
                  fontWeight: 600,
                  fontSize: '0.86rem',
                  textDecoration: 'none',
                  border: '1px solid rgba(255, 255, 255, 0.12)',
                }}
              >
                <Scale size={15} aria-hidden="true" /> Terms &amp; Conditions
              </Link>
              <Link
                href="/privacy-policy"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '8px',
                  minHeight: '40px',
                  background: 'rgba(255, 255, 255, 0.05)',
                  color: '#cbd5e1',
                  padding: '8px 16px',
                  borderRadius: '10px',
                  fontWeight: 600,
                  fontSize: '0.86rem',
                  textDecoration: 'none',
                  border: '1px solid rgba(255, 255, 255, 0.12)',
                }}
              >
                <ShieldCheck size={15} aria-hidden="true" /> Privacy Policy
              </Link>
              <Link
                href="/shipping-and-cancellation-and-refund-policy"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '8px',
                  minHeight: '40px',
                  background: 'rgba(255, 255, 255, 0.05)',
                  color: '#cbd5e1',
                  padding: '8px 16px',
                  borderRadius: '10px',
                  fontWeight: 600,
                  fontSize: '0.86rem',
                  textDecoration: 'none',
                  border: '1px solid rgba(255, 255, 255, 0.12)',
                }}
              >
                <RotateCcw size={15} aria-hidden="true" /> Refund &amp; Cancellation Policy
              </Link>
            </div>
          </section>
        </div>
      </main>
      <Footer />
    </>
  );
}
