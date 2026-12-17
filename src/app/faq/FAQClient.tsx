"use client";
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { FAQ_ITEMS } from '@/lib/faq-data';

export default function FAQClient() {
  const [openIndex, setOpenIndex] = useState<number>(0);

  useEffect(() => {
    const syncFromHash = () => {
      if (window.location.hash === '#migration-guide') {
        const migrationFaqIdx = FAQ_ITEMS.findIndex((item) =>
          item.question.toLowerCase().includes('log in')
        );
        if (migrationFaqIdx >= 0) {
          setOpenIndex(migrationFaqIdx);
        }
        const el = document.getElementById('migration-guide');
        if (el) {
          el.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
      }
    };

    syncFromHash();
    window.addEventListener('hashchange', syncFromHash);
    return () => window.removeEventListener('hashchange', syncFromHash);
  }, []);

  const toggleAccordion = (index: number) => {
    setOpenIndex(openIndex === index ? -1 : index);
  };

  return (
    <div style={{ width: '100%' }}>
      {/* MIGRATION & QUICK START GUIDE TARGET */}
      <section
        id="migration-guide"
        className="legal-section"
        style={{
          marginBottom: '24px',
          padding: '26px 28px',
          borderRadius: '20px',
          background: 'linear-gradient(135deg, rgba(242,100,34,0.12) 0%, rgba(201, 146, 42,0.05) 100%)',
          border: '1px solid rgba(201, 146, 42,0.28)',
        }}
      >
        <h2 style={{ fontSize: '1.25rem', fontWeight: 800, color: '#c9922a', margin: '0 0 18px 0', lineHeight: 1.35 }}>
          Migrating from the Old Portal? Quick Start Guide
        </h2>
        <div className="legal-card-grid">
          <div style={{ background: 'rgba(10, 15, 28, 0.55)', border: '1px solid rgba(255,255,255,0.08)', borderRadius: '14px', padding: '18px' }}>
            <div style={{ fontSize: '0.78rem', fontWeight: 800, color: '#c9922a', letterSpacing: '0.06em', textTransform: 'uppercase', marginBottom: '6px' }}>
              Step 01
            </div>
            <div style={{ fontWeight: 700, color: '#fff', fontSize: '1rem', marginBottom: '6px' }}>
              Sign in with your email
            </div>
            <p style={{ margin: 0, color: '#cbd5e1', fontSize: '0.92rem', lineHeight: 1.6 }}>
              Open{' '}
              <Link href="/login" style={{ color: '#c9922a', textDecoration: 'underline', fontWeight: 600 }}>
                Login
              </Link>{' '}
              and enter the email address linked to your previous portal account.
            </p>
          </div>

          <div style={{ background: 'rgba(10, 15, 28, 0.55)', border: '1px solid rgba(255,255,255,0.08)', borderRadius: '14px', padding: '18px' }}>
            <div style={{ fontSize: '0.78rem', fontWeight: 800, color: '#c9922a', letterSpacing: '0.06em', textTransform: 'uppercase', marginBottom: '6px' }}>
              Step 02
            </div>
            <div style={{ fontWeight: 700, color: '#fff', fontSize: '1rem', marginBottom: '6px' }}>
              Reset password if needed
            </div>
            <p style={{ margin: 0, color: '#cbd5e1', fontSize: '0.92rem', lineHeight: 1.6 }}>
              Use{' '}
              <Link href="/forgot-password" style={{ color: '#c9922a', textDecoration: 'underline', fontWeight: 600 }}>
                Forgot Password
              </Link>{' '}
              to set a new OTT 2.0 password — all courses &amp; history stay linked.
            </p>
          </div>

          <div style={{ background: 'rgba(10, 15, 28, 0.55)', border: '1px solid rgba(255,255,255,0.08)', borderRadius: '14px', padding: '18px' }}>
            <div style={{ fontSize: '0.78rem', fontWeight: 800, color: '#c9922a', letterSpacing: '0.06em', textTransform: 'uppercase', marginBottom: '6px' }}>
              Step 03
            </div>
            <div style={{ fontWeight: 700, color: '#fff', fontSize: '1rem', marginBottom: '6px' }}>
              Open your learning library
            </div>
            <p style={{ margin: 0, color: '#cbd5e1', fontSize: '0.92rem', lineHeight: 1.6 }}>
              Visit{' '}
              <Link href="/profile" style={{ color: '#c9922a', textDecoration: 'underline', fontWeight: 600 }}>
                Profile Dashboard
              </Link>{' '}
              or browse the catalog in{' '}
              <Link href="/explore" style={{ color: '#c9922a', textDecoration: 'underline', fontWeight: 600 }}>
                Explore Hub
              </Link>
              .
            </p>
          </div>
        </div>
      </section>

      {/* UNIFIED FAQ ACCORDION CONTAINER */}
      <div
        className="legal-article"
        style={{
          background: 'rgba(10, 15, 28, 0.85)',
          border: '1px solid rgba(255, 255, 255, 0.08)',
          borderRadius: '20px',
          display: 'flex',
          flexDirection: 'column',
          gap: '14px',
        }}
      >
        <div style={{ fontSize: '0.82rem', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.06em', color: '#f26422', marginBottom: '4px' }}>
          Frequently Asked Questions
        </div>

        {FAQ_ITEMS.map((faq, index) => {
          const isOpen = openIndex === index;
          const numStr = String(index + 1).padStart(2, '0');
          return (
            <div
              key={index}
              id={`faq-${index}`}
              style={{
                background: isOpen ? 'rgba(255, 255, 255, 0.05)' : 'rgba(255, 255, 255, 0.025)',
                borderRadius: '14px',
                border: isOpen ? '1px solid rgba(242, 100, 34, 0.35)' : '1px solid rgba(255, 255, 255, 0.08)',
                overflow: 'hidden',
                transition: 'border-color 0.2s ease, background 0.2s ease',
              }}
            >
              <button
                type="button"
                aria-expanded={isOpen}
                onClick={() => toggleAccordion(index)}
                style={{
                  width: '100%',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  padding: '18px 20px',
                  background: 'transparent',
                  border: 'none',
                  color: '#fff',
                  fontSize: 'clamp(0.98rem, 1.8vw, 1.1rem)',
                  fontWeight: 600,
                  lineHeight: 1.45,
                  cursor: 'pointer',
                  textAlign: 'left',
                  gap: '14px',
                }}
              >
                <span style={{ display: 'flex', alignItems: 'baseline', gap: '12px', minWidth: 0 }}>
                  <span style={{ color: '#f26422', fontWeight: 800, fontSize: '0.88rem', fontVariantNumeric: 'tabular-nums', flexShrink: 0 }}>
                    {numStr}
                  </span>
                  <span>{faq.question}</span>
                </span>
                <span
                  aria-hidden="true"
                  style={{
                    fontSize: '1.4rem',
                    lineHeight: 1,
                    color: isOpen ? '#f26422' : '#94a3b8',
                    transition: 'transform 0.25s ease, color 0.25s ease',
                    transform: isOpen ? 'rotate(45deg)' : 'rotate(0)',
                    flexShrink: 0,
                  }}
                >
                  +
                </span>
              </button>

              <div
                style={{
                  maxHeight: isOpen ? '1000px' : '0',
                  transition: 'max-height 0.3s ease-in-out',
                  overflow: 'hidden',
                }}
              >
                <div style={{ padding: '0 20px 20px 48px', color: '#cbd5e1', lineHeight: 1.7, fontSize: '0.96rem' }}>
                  <p style={{ margin: 0 }}>{faq.answer}</p>
                  {faq.question.toLowerCase().includes('refund') && (
                    <p style={{ marginTop: '12px', marginBottom: 0 }}>
                      <Link
                        href="/shipping-and-cancellation-and-refund-policy"
                        style={{ color: '#4ade80', fontWeight: 700, textDecoration: 'underline' }}
                      >
                        Read full Shipping, Cancellation &amp; Refund Policy →
                      </Link>
                    </p>
                  )}
                  {faq.image && (
                    <div
                      style={{
                        marginTop: '18px',
                        borderRadius: '10px',
                        overflow: 'hidden',
                        border: '1px solid rgba(255,255,255,0.1)',
                      }}
                    >
                      <img
                        src={faq.image}
                        alt={faq.question}
                        style={{ width: '100%', height: 'auto', display: 'block' }}
                      />
                    </div>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
