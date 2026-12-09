import React from 'react';
import Link from 'next/link';
import type { FAQItem } from '@/lib/faq-data';

interface CategoryFaqSectionProps {
  title?: string;
  subtitle?: string;
  items: FAQItem[];
}

export default function CategoryFaqSection({
  title = 'Frequently Asked Questions',
  subtitle = 'Common questions about streaming, learning from home, and access tiers.',
  items,
}: CategoryFaqSectionProps) {
  if (!items || items.length === 0) return null;

  return (
    <section
      aria-label={title}
      style={{
        marginTop: '64px',
        padding: '32px',
        borderRadius: '20px',
        background: 'rgba(15, 23, 42, 0.55)',
        border: '1px solid rgba(255, 255, 255, 0.08)',
      }}
    >
      <div style={{ marginBottom: '24px' }}>
        <h2
          style={{
            fontSize: 'clamp(1.35rem, 2.2vw, 1.75rem)',
            fontWeight: 700,
            color: '#fff',
            margin: '0 0 8px 0',
          }}
        >
          {title}
        </h2>
        <p style={{ color: '#94a3b8', fontSize: '0.95rem', margin: 0 }}>{subtitle}</p>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
        {items.map((item, idx) => (
          <details
            key={idx}
            open={idx === 0}
            style={{
              background: 'rgba(255, 255, 255, 0.03)',
              border: '1px solid rgba(255, 255, 255, 0.08)',
              borderRadius: '12px',
              padding: '16px 20px',
            }}
          >
            <summary
              style={{
                cursor: 'pointer',
                fontWeight: 600,
                fontSize: '1rem',
                color: '#f8fafc',
                listStyle: 'none',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: '12px',
              }}
            >
              <span>{item.question}</span>
              <span style={{ color: '#f26422', fontSize: '0.85rem', flexShrink: 0 }}>▼</span>
            </summary>
            <p
              style={{
                color: '#cbd5e1',
                fontSize: '0.94rem',
                lineHeight: 1.65,
                margin: '12px 0 0 0',
              }}
            >
              {item.answer}
            </p>
          </details>
        ))}
      </div>

      <div style={{ marginTop: '20px', fontSize: '0.88rem', color: '#94a3b8' }}>
        Have more questions?{' '}
        <Link href="/faq" style={{ color: '#f26422', fontWeight: 600, textDecoration: 'underline' }}>
          Read the full FAQ &amp; User Guide →
        </Link>
      </div>
    </section>
  );
}
