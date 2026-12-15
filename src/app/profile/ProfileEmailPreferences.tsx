"use client";

import { useEffect, useRef, useState, useTransition } from 'react';
import { setMarketingEmailsAction } from '@/app/actions/email-preferences';
import { Mail } from 'lucide-react';

/** Promotional email opt-in. Account emails (receipts, password resets, renewals) are always sent. */
export default function ProfileEmailPreferences({ initialSubscribed }: { initialSubscribed: boolean }) {
  const [subscribed, setSubscribed] = useState(initialSubscribed);
  const [message, setMessage] = useState('');
  const [highlighted, setHighlighted] = useState(false);
  const [isPending, startTransition] = useTransition();
  const cardRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let timer: number | undefined;
    const checkHash = () => {
      if (window.location.hash === '#email-preferences') {
        setHighlighted(true);
        cardRef.current?.scrollIntoView({ behavior: 'auto', block: 'center' });
        window.clearTimeout(timer);
        timer = window.setTimeout(() => setHighlighted(false), 3500);
      }
    };
    checkHash();
    window.addEventListener('hashchange', checkHash);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('hashchange', checkHash);
    };
  }, []);

  const toggle = () => {
    const next = !subscribed;
    setSubscribed(next);
    setMessage('');
    startTransition(async () => {
      try {
        const res = await setMarketingEmailsAction(next);
        if (!res.success) {
          setSubscribed(!next);
          setMessage(res.error || 'Could not save. Please try again.');
        } else {
          setMessage(next ? 'You will receive offers and new-course news.' : 'You will no longer receive promotional emails.');
        }
      } catch {
        setSubscribed(!next);
        setMessage('Could not save. Please try again.');
      }
    });
  };

  return (
    <div
      ref={cardRef}
      id="email-preferences"
      style={{
        scrollMarginTop: '190px',
        background: '#111',
        border: highlighted ? '1px solid #f26422' : '1px solid #222',
        boxShadow: highlighted ? '0 0 0 2px rgba(242,100,34,0.35), 0 12px 32px rgba(242,100,34,0.2)' : 'none',
        borderRadius: '20px',
        padding: '25px',
        transition: 'border-color 0.3s ease, box-shadow 0.3s ease',
      }}
    >
      <h4 style={{ margin: '0 0 8px 0', fontSize: '1rem', fontWeight: 800, display: 'flex', alignItems: 'center', gap: '8px' }}><Mail size={17} aria-hidden="true" /> Email Preferences</h4>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '15px' }}>
        <div>
          <div style={{ fontSize: '0.9rem', fontWeight: 700, color: '#fff' }}>Offers &amp; new courses</div>
          <div style={{ fontSize: '0.75rem', color: '#888', marginTop: '3px', lineHeight: 1.4 }}>
            Account emails such as receipts and password resets are always sent.
          </div>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={subscribed}
          aria-label="Promotional emails"
          onClick={toggle}
          disabled={isPending}
          style={{
            flexShrink: 0, width: '50px', height: '28px', borderRadius: '14px', border: 'none', padding: '3px',
            background: subscribed ? 'var(--primary, #f26422)' : '#333', cursor: isPending ? 'wait' : 'pointer',
            transition: 'background 0.2s', display: 'flex', justifyContent: subscribed ? 'flex-end' : 'flex-start',
          }}
        >
          <span style={{ width: '22px', height: '22px', borderRadius: '50%', background: '#fff', display: 'block' }} />
        </button>
      </div>
      {message && <p role="status" style={{ margin: '10px 0 0 0', fontSize: '0.75rem', color: '#aaa' }}>{message}</p>}
    </div>
  );
}
