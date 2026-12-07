"use client";

import { useState, useTransition } from 'react';
import { setMarketingEmailsAction } from '@/app/actions/email-preferences';

/** Promotional email opt-in. Account emails (receipts, password resets, renewals) are always sent. */
export default function ProfileEmailPreferences({ initialSubscribed }: { initialSubscribed: boolean }) {
  const [subscribed, setSubscribed] = useState(initialSubscribed);
  const [message, setMessage] = useState('');
  const [isPending, startTransition] = useTransition();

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
    <div id="email-preferences" style={{ scrollMarginTop: '180px', background: '#111', border: '1px solid #222', borderRadius: '20px', padding: '25px' }}>
      <h4 style={{ margin: '0 0 8px 0', fontSize: '1rem', fontWeight: 800 }}>✉️ Email Preferences</h4>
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
