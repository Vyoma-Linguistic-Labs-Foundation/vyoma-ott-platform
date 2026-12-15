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
    <div style={{ maxWidth: '800px', margin: '0 auto', width: '100%' }}>
      {/* MIGRATION & QUICK START GUIDE TARGET */}
      <div
        id="migration-guide"
        style={{
          scrollMarginTop: '110px',
          marginBottom: '28px',
          padding: '24px',
          borderRadius: '14px',
          background: 'linear-gradient(135deg, rgba(242,100,34,0.12) 0%, rgba(255,215,0,0.06) 100%)',
          border: '1px solid rgba(255,215,0,0.28)',
        }}
      >
        <h2 style={{ fontSize: '1.35rem', fontWeight: 800, color: '#ffd700', margin: '0 0 12px 0' }}>
          Migrating from the Old Portal? Quick Start Guide
        </h2>
        <ol style={{ margin: 0, paddingLeft: '20px', color: '#e2e8f0', lineHeight: '1.75', fontSize: '0.96rem' }}>
          <li>
            <strong>Sign in with your migrated email:</strong> Click{' '}
            <Link href="/login" style={{ color: '#ffd700', textDecoration: 'underline', fontWeight: 600 }}>
              Login
            </Link>{' '}
            and enter the email address from your previous portal account.
          </li>
          <li>
            <strong>Password not working?</strong> Use{' '}
            <Link href="/forgot-password" style={{ color: '#ffd700', textDecoration: 'underline', fontWeight: 600 }}>
              Forgot Password
            </Link>{' '}
            to set a new OTT 2.0 password in seconds—your courses &amp; history remain linked to your email.
          </li>
          <li>
            <strong>Find your courses &amp; e-books:</strong> Open your{' '}
            <Link href="/profile" style={{ color: '#ffd700', textDecoration: 'underline', fontWeight: 600 }}>
              Profile Dashboard
            </Link>{' '}
            or browse the catalog in{' '}
            <Link href="/explore" style={{ color: '#ffd700', textDecoration: 'underline', fontWeight: 600 }}>
              Explore Hub
            </Link>
            .
          </li>
        </ol>
      </div>

      {FAQ_ITEMS.map((faq, index) => (
        <div
          key={index}
          id={`faq-${index}`}
          style={{
            marginBottom: '20px',
            background: 'rgba(255, 255, 255, 0.05)',
            borderRadius: '12px',
            border: '1px solid rgba(255, 255, 255, 0.1)',
            overflow: 'hidden',
          }}
        >
          <button
            type="button"
            onClick={() => toggleAccordion(index)}
            style={{
              width: '100%',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              padding: '20px',
              background: 'transparent',
              border: 'none',
              color: 'white',
              fontSize: 'clamp(1rem, 2.2vw, 1.2rem)',
              fontWeight: '600',
              cursor: 'pointer',
              textAlign: 'left',
              gap: '12px',
            }}
          >
            <span>{faq.question}</span>
            <span
              style={{
                fontSize: '1.5rem',
                transition: 'transform 0.3s',
                transform: openIndex === index ? 'rotate(45deg)' : 'rotate(0)',
                flexShrink: 0,
              }}
            >
              +
            </span>
          </button>

          <div
            style={{
              maxHeight: openIndex === index ? '1000px' : '0',
              transition: 'max-height 0.3s ease-in-out',
              overflow: 'hidden',
            }}
          >
            <div style={{ padding: '0 20px 20px', color: '#ccc', lineHeight: '1.6' }}>
              <p>{faq.answer}</p>
              {faq.question.toLowerCase().includes('refund') && (
                <p style={{ marginTop: '10px', marginBottom: 0 }}>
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
                    marginTop: '20px',
                    borderRadius: '8px',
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
      ))}
    </div>
  );
}
