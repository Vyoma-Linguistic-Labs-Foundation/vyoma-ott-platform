import React from 'react';
import { Metadata } from 'next';
import Link from 'next/link';
import {
  RotateCcw,
  Truck,
  Clock,
  CreditCard,
  CheckCircle,
  ArrowLeft,
  ShieldCheck,
  FileText,
  BadgeCheck,
  List,
  XCircle,
  Timer,
} from 'lucide-react';
import NavBar from '@/app/components/NavBar';
import Footer from '@/app/components/Footer';

// Rendered per request (as before): the root layout no longer forces dynamic rendering, and this
// page reads the database, which is not available at build time. Opt in to caching deliberately.
export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Shipping, Cancellation & Refund Policy | Vyoma Linguistic Labs Foundation',
  description: 'Official Shipping, Delivery, Cancellation, and Refund Policy of Vyoma Linguistic Labs Foundation for Sanskrit digital learning resources.',
};

const SECTIONS = [
  { id: 'delivery', label: 'Delivery Policy' },
  { id: 'cancellation', label: 'Cancellation Policy' },
  { id: 'refund', label: 'Refund Policy' },
];

const h2Style: React.CSSProperties = { fontSize: '1.4rem', fontWeight: 800, color: '#fff', margin: '0 0 16px', lineHeight: 1.35 };
const h3Style: React.CSSProperties = { fontSize: '1.1rem', fontWeight: 700, color: '#fff', margin: '0 0 12px', display: 'flex', alignItems: 'center', gap: '8px' };
const cardStyle: React.CSSProperties = { background: 'rgba(255, 255, 255, 0.03)', border: '1px solid rgba(255, 255, 255, 0.08)', borderRadius: '12px', padding: '18px', minWidth: 0 };
const cardTitleStyle: React.CSSProperties = { fontWeight: 700, marginBottom: '6px', display: 'flex', alignItems: 'center', gap: '8px', lineHeight: 1.4 };
const cardTextStyle: React.CSSProperties = { fontSize: '0.95rem', lineHeight: 1.7, margin: 0, color: '#94a3b8' };
const listStyle: React.CSSProperties = { paddingLeft: '22px', margin: '0 0 20px' };
const listItemStyle: React.CSSProperties = { marginBottom: '8px', paddingLeft: '4px' };
const dividerStyle: React.CSSProperties = { border: 0, borderTop: '1px solid rgba(255, 255, 255, 0.08)', margin: '32px 0' };

export default function ShippingAndRefundPolicyPage() {
  return (
    <>
      <NavBar />
      <style>{`
        html { scroll-behavior: smooth; }
        @media (prefers-reduced-motion: reduce) { html { scroll-behavior: auto; } }
        .back-btn-pill:hover, .back-btn-pill:focus-visible {
          background: rgba(255, 255, 255, 0.12) !important;
          border-color: rgba(255, 255, 255, 0.3) !important;
          color: #fff !important;
        }
        .toc-pill:hover, .toc-pill:focus-visible {
          background: rgba(242, 100, 34, 0.15) !important;
          border-color: rgba(242, 100, 34, 0.5) !important;
          color: #ff8c53 !important;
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
                transition: 'background 0.2s ease, border-color 0.2s ease, color 0.2s ease',
              }}
            >
              <ArrowLeft size={16} aria-hidden="true" /> Back to Home
            </Link>
          </div>

          {/* Header Banner */}
          <header
            className="legal-header"
            style={{
              background: 'linear-gradient(135deg, rgba(20, 27, 45, 0.8) 0%, rgba(10, 15, 28, 0.95) 100%)',
              border: '1px solid rgba(255, 255, 255, 0.1)',
              borderRadius: '20px',
              marginBottom: '24px',
              boxShadow: '0 20px 40px rgba(0, 0, 0, 0.4)',
              position: 'relative',
              overflow: 'hidden',
            }}
          >
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', background: 'rgba(34, 197, 94, 0.12)', border: '1px solid rgba(34, 197, 94, 0.3)', padding: '6px 14px', borderRadius: '20px', color: '#4ade80', fontSize: '0.82rem', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '16px' }}>
              <RotateCcw size={16} aria-hidden="true" /> Fulfillment &amp; Satisfaction Policy
            </div>

            <h1 style={{
              fontSize: 'clamp(1.75rem, 3.5vw, 2.8rem)',
              fontWeight: 900,
              color: '#ffffff',
              letterSpacing: '-0.02em',
              lineHeight: 1.2,
              margin: '0 0 12px',
            }}>
              Shipping, Cancellation &amp; Refund Policy
            </h1>

            <p style={{
              fontSize: '1.05rem',
              color: '#94a3b8',
              maxWidth: '72ch',
              lineHeight: 1.6,
              margin: 0,
            }}>
              At Vyoma Linguistic Labs Foundation, we are committed to delivering high-quality digital Sanskrit resources and ensuring a transparent, smooth experience for every learner.
            </p>
          </header>

          {/* Quick navigation, same as the Privacy and Terms pages */}
          <nav
            aria-label="On this page"
            style={{
              background: 'rgba(10, 15, 28, 0.6)',
              border: '1px solid rgba(255, 255, 255, 0.08)',
              borderRadius: '16px',
              padding: '16px 18px',
              marginBottom: '24px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: '#f26422', fontSize: '0.78rem', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: '12px' }}>
              <List size={15} aria-hidden="true" /> On this page
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
              {SECTIONS.map((s, i) => (
                <a
                  key={s.id}
                  href={`#${s.id}`}
                  className="toc-pill"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    minHeight: '36px',
                    padding: '6px 12px',
                    borderRadius: '8px',
                    background: 'rgba(255, 255, 255, 0.04)',
                    border: '1px solid rgba(255, 255, 255, 0.08)',
                    color: '#cbd5e1',
                    fontSize: '0.85rem',
                    textDecoration: 'none',
                    transition: 'background 0.2s ease, border-color 0.2s ease, color 0.2s ease',
                  }}
                >
                  <span style={{ color: '#f26422', fontWeight: 800 }}>{i + 1}.</span> {s.label}
                </a>
              ))}
            </div>
          </nav>

          {/* Document Content */}
          <article
            className="legal-article"
            style={{
              background: 'rgba(10, 15, 28, 0.85)',
              border: '1px solid rgba(255, 255, 255, 0.08)',
              borderRadius: '20px',
              fontSize: '1rem',
              lineHeight: 1.8,
              color: '#cbd5e1',
            }}
          >

            {/* Delivery Policy */}
            <section id="delivery" className="legal-section">
              <h2 style={h2Style}>
                <Truck size={22} color="#38bdf8" aria-hidden="true" /> <span>Delivery Policy (Digital Content &amp; Media)</span>
              </h2>
              <p style={{ margin: '0 0 16px' }}>
                All products and subscriptions hosted on our platform are <strong>100% digital</strong>, including flipbooks, e-books, audios, video discourses, multimedia software, audiobooks, and interactive games.
              </p>
              <div className="legal-card-grid">
                <div style={cardStyle}>
                  <div style={{ ...cardTitleStyle, color: '#22c55e' }}>
                    <CheckCircle size={16} aria-hidden="true" style={{ flexShrink: 0 }} /> Instantaneous Digital Access
                  </div>
                  <p style={cardTextStyle}>
                    Upon successful payment, access to your purchased courses and media is unlocked immediately (or within 24 hours at latest) directly inside your user account dashboard.
                  </p>
                </div>
                <div style={cardStyle}>
                  <div style={{ ...cardTitleStyle, color: '#38bdf8' }}>
                    <CheckCircle size={16} aria-hidden="true" style={{ flexShrink: 0 }} /> Zero Shipping Charges
                  </div>
                  <p style={cardTextStyle}>
                    Since all educational materials are delivered electronically via cloud streaming and online readers, absolutely no physical shipping or logistics fees apply.
                  </p>
                </div>
              </div>
            </section>

            <hr style={dividerStyle} />

            {/* Cancellation Policy */}
            <section id="cancellation" className="legal-section">
              <h2 style={h2Style}>
                <Clock size={22} color="#f26422" aria-hidden="true" /> <span>Cancellation Policy (Digital Content)</span>
              </h2>
              <p style={{ margin: '0 0 16px' }}>
                Due to the immediate access nature of digital goods, cancellations are generally not permitted once access has been activated. However, we understand that accidental duplicate purchases can occasionally occur.
              </p>
              <div style={{ background: 'rgba(242, 100, 34, 0.08)', border: '1px solid rgba(242, 100, 34, 0.25)', borderRadius: '12px', padding: '18px 20px', marginBottom: '16px' }}>
                <ul style={{ ...listStyle, margin: 0, color: '#fed7aa' }}>
                  <li style={listItemStyle}>You must submit a cancellation request within <strong>12 hours of purchase</strong> and <strong>before accessing or downloading</strong> any content.</li>
                  <li style={listItemStyle}>Requests made after playback, streaming, reading, or login activity will not be eligible for cancellation.</li>
                  <li style={{ ...listItemStyle, marginBottom: 0 }}>All cancellation requests are reviewed on a case-by-case basis by our administrative team.</li>
                </ul>
              </div>
              <p style={{ margin: 0 }}>
                To initiate a cancellation, please email our support team at <a href="mailto:support@vyomalabs.in" style={{ color: '#ff8c53', fontWeight: 700 }}>support@vyomalabs.in</a> with your registered email and order reference number.
              </p>
            </section>

            <hr style={dividerStyle} />

            {/* Refund Policy */}
            <section id="refund" className="legal-section">
              <h2 style={h2Style}>
                <CreditCard size={22} color="#22c55e" aria-hidden="true" /> <span>Refund Policy</span>
              </h2>

              <div style={{
                background: 'linear-gradient(135deg, rgba(34, 197, 94, 0.12) 0%, rgba(15, 23, 42, 0.9) 100%)',
                border: '1px solid rgba(34, 197, 94, 0.4)',
                borderRadius: '14px',
                padding: '20px 22px',
                marginBottom: '28px',
              }}>
                <h3 style={{ ...h3Style, fontSize: '1.15rem', fontWeight: 800, color: '#4ade80', alignItems: 'flex-start', lineHeight: 1.4 }}>
                  <BadgeCheck size={20} aria-hidden="true" style={{ flexShrink: 0, marginTop: '0.15em' }} />
                  <span>30-Day Full Refund Guarantee for Annual Subscriptions</span>
                </h3>
                <p style={{ margin: 0, color: '#e2e8f0', lineHeight: 1.7 }}>
                  Any registered paid User may request a refund of their entire subscription fees within <strong>30 (Thirty) days</strong> from the date of the first subscription if not satisfied with the Service. Email <a href="mailto:support@vyomalabs.in" style={{ color: '#4ade80', fontWeight: 700 }}>support@vyomalabs.in</a> and our team will initiate the reversal.
                </p>
              </div>

              <h3 style={h3Style}>
                <CheckCircle size={18} color="#22c55e" aria-hidden="true" /> When Refunds Are Considered:
              </h3>
              <ul style={listStyle}>
                <li style={listItemStyle}>There is an unresolvable technical fault preventing access to content that cannot be fixed within a reasonable time.</li>
                <li style={listItemStyle}>You were charged multiple times for the exact same digital resource due to payment gateway timeout.</li>
                <li style={listItemStyle}>The content delivered was demonstrably materially different from its product description and no replacement is feasible (claims must be lodged within 7 days of order).</li>
              </ul>

              <h3 style={h3Style}>
                <XCircle size={18} color="#f87171" aria-hidden="true" /> When Refunds Are Not Issued:
              </h3>
              <ul style={listStyle}>
                <li style={listItemStyle}>Change of mind after streaming or downloading study material;</li>
                <li style={listItemStyle}>Lack of usage or personal inability to finish a course;</li>
                <li style={listItemStyle}>Incompatibility with unsupported personal devices where our system requirements were documented.</li>
              </ul>

              <div style={cardStyle}>
                <div style={{ ...cardTitleStyle, color: '#fff' }}>
                  <Timer size={16} aria-hidden="true" style={{ flexShrink: 0 }} /> Refund Processing Timeline
                </div>
                <p style={cardTextStyle}>
                  Approved refunds are processed within <strong>10 working days</strong>{' '}and returned directly to your original payment method (Credit/Debit Card, UPI, Netbanking). Reflect timelines depend on your issuing bank&rsquo;s standard clearing cycle.
                </p>
              </div>
            </section>

            <hr style={dividerStyle} />

            <div className="legal-actions">
              <Link
                href="/terms-and-conditions"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '8px',
                  minHeight: '44px',
                  background: 'var(--primary, #f26422)',
                  color: '#fff',
                  padding: '12px 24px',
                  borderRadius: '10px',
                  fontWeight: 700,
                  textDecoration: 'none',
                }}
              >
                <FileText size={18} aria-hidden="true" /> View Terms &amp; Conditions
              </Link>
              <Link
                href="/privacy-policy"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '8px',
                  minHeight: '44px',
                  background: 'rgba(255, 255, 255, 0.08)',
                  color: '#cbd5e1',
                  padding: '12px 24px',
                  borderRadius: '10px',
                  fontWeight: 700,
                  textDecoration: 'none',
                  border: '1px solid rgba(255, 255, 255, 0.15)',
                }}
              >
                <ShieldCheck size={18} aria-hidden="true" /> View Privacy Policy
              </Link>
            </div>

          </article>

        </div>
      </main>

      <Footer />
    </>
  );
}
