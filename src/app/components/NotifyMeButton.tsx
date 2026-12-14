"use client";

import { useState, useTransition } from 'react';
import { Bell, BellRing } from 'lucide-react';
import { subscribeToUpdates } from '@/app/actions/leads';
import { useViewerKind } from './useAuthStatus';

/**
 * "Notify me" on an upcoming release. Logged-in users are registered with one click; visitors
 * enter an email and tick the consent box.
 */
export default function NotifyMeButton({ upcomingId, title }: { upcomingId: string; title: string }) {
  const viewer = useViewerKind();
  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState('');
  const [consent, setConsent] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState('');
  const [pending, start] = useTransition();

  function send(withEmail: boolean) {
    setError('');
    start(async () => {
      const res = await subscribeToUpdates(withEmail
        ? { email, consent, source: 'upcoming', upcomingId }
        : { source: 'upcoming', upcomingId });
      if (res.ok) { setDone(true); setOpen(false); } else setError(res.error);
    });
  }

  const btn: React.CSSProperties = {
    display: 'inline-flex', alignItems: 'center', gap: 6, padding: '8px 14px', borderRadius: 999,
    background: done ? 'rgba(70,211,105,0.15)' : 'rgba(242,100,34,0.15)', color: done ? '#46d369' : '#f26422',
    border: `1px solid ${done ? 'rgba(70,211,105,0.4)' : 'rgba(242,100,34,0.4)'}`, fontWeight: 700, fontSize: '0.8rem',
    cursor: pending ? 'wait' : done ? 'default' : 'pointer',
  };

  if (done) return <span style={btn} role="status"><BellRing size={14} /> We will notify you</span>;

  return (
    <div>
      <button
        type="button"
        style={btn}
        disabled={pending}
        aria-expanded={viewer === 'guest' ? open : undefined}
        aria-label={`Notify me when ${title} is released`}
        onClick={() => (viewer === 'guest' || viewer === null ? setOpen(o => !o) : send(false))}
      >
        <Bell size={14} /> {pending ? 'Saving…' : 'Notify me'}
      </button>
      {open && (
        <form onSubmit={e => { e.preventDefault(); send(true); }} style={{ marginTop: 10, display: 'flex', flexDirection: 'column', gap: 8 }}>
          <input type="email" required value={email} onChange={e => setEmail(e.target.value)} placeholder="Email address" aria-label="Email address" autoComplete="email"
            style={{ background: 'rgba(2,6,14,0.8)', border: '1px solid rgba(255,255,255,0.15)', color: '#fff', padding: '9px 12px', borderRadius: 8, fontSize: '0.85rem', fontFamily: 'inherit' }} />
          <label style={{ display: 'flex', gap: 6, fontSize: '0.72rem', color: '#94a3b8', lineHeight: 1.4 }}>
            <input type="checkbox" required checked={consent} onChange={e => setConsent(e.target.checked)} style={{ accentColor: '#f26422' }} />
            Email me about this release and other Vyoma news
          </label>
          <button type="submit" disabled={pending} style={{ padding: '9px 12px', borderRadius: 8, border: 0, background: '#f26422', color: '#fff', fontWeight: 700, fontSize: '0.82rem', cursor: 'pointer' }}>
            {pending ? 'Saving…' : 'Notify me'}
          </button>
        </form>
      )}
      {error && <div role="alert" style={{ marginTop: 6, color: '#ff6b6b', fontSize: '0.75rem' }}>{error}</div>}
    </div>
  );
}
