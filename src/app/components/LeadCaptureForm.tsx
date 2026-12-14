"use client";

import { useState, useTransition } from 'react';
import Link from 'next/link';
import { Mail, CheckCircle2 } from 'lucide-react';
import { subscribeToUpdates } from '@/app/actions/leads';
import { useViewerKind } from './useAuthStatus';

const MESSAGES: Record<string, string> = {
  subscribed: 'Thank you! Please check your inbox for a confirmation email.',
  resubscribed: 'Welcome back! You are subscribed again.',
  already: 'You are already subscribed. Thank you!',
  member: 'This email already has an account. Manage your emails in Profile → Email preferences.',
};

/**
 * "Get updates" email sign-up for visitors. Logged-in users see a link to their email preferences
 * instead (their consent lives on their account).
 */
export default function LeadCaptureForm({
  source = 'footer',
  title = 'Get new courses and offers by email',
  subtitle = 'New Sanskrit courses, releases and special offers. No spam, unsubscribe anytime.',
  compact = false,
}: {
  source?: 'footer' | 'whats-new' | 'category';
  title?: string;
  subtitle?: string;
  compact?: boolean;
}) {
  const viewer = useViewerKind();
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [consent, setConsent] = useState(false);
  const [website, setWebsite] = useState(''); // honeypot
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setResult(null);
    start(async () => {
      const res = await subscribeToUpdates({ email, name, source, consent, website });
      if (res.ok) {
        setResult({ ok: true, text: MESSAGES[res.state] });
        setEmail(''); setName(''); setConsent(false);
      } else {
        setResult({ ok: false, text: res.error });
      }
    });
  }

  const wrap: React.CSSProperties = {
    background: 'linear-gradient(135deg, rgba(242,100,34,0.10), rgba(56,189,248,0.06))',
    border: '1px solid rgba(242,100,34,0.25)', borderRadius: 16, padding: compact ? '20px' : '28px clamp(16px, 4vw, 36px)',
    display: 'flex', flexWrap: 'wrap', gap: 20, alignItems: 'center', justifyContent: 'space-between',
  };
  const input: React.CSSProperties = {
    flex: '1 1 180px', minWidth: 0, background: 'rgba(2,6,14,0.7)', border: '1px solid rgba(255,255,255,0.14)', color: '#fff',
    padding: '12px 14px', borderRadius: 8, fontSize: '0.92rem', outline: 'none', fontFamily: 'inherit',
  };

  if (viewer === 'free' || viewer === 'paid') {
    return (
      <div style={wrap}>
        <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
          <Mail size={22} color="#f26422" />
          <div>
            <div style={{ color: '#fff', fontWeight: 600 }}>Choose which emails you get</div>
            <div style={{ fontSize: '0.85rem', color: '#94a3b8' }}>Turn news about new courses and offers on or off any time.</div>
          </div>
        </div>
        <Link href="/profile#email-preferences" style={{ padding: '10px 18px', borderRadius: 8, background: 'rgba(255,255,255,0.08)', color: '#fff', textDecoration: 'none', fontWeight: 600, fontSize: '0.9rem' }}>
          Email preferences
        </Link>
      </div>
    );
  }

  return (
    <form onSubmit={submit} style={wrap} aria-label="Subscribe to Vyoma updates">
      <div style={{ flex: '1 1 260px', minWidth: 0 }}>
        <div style={{ display: 'flex', gap: 10, alignItems: 'center', color: '#fff', fontWeight: 600, fontSize: '1.05rem' }}>
          <Mail size={20} color="#f26422" /> {title}
        </div>
        <p style={{ margin: '6px 0 0', fontSize: '0.86rem', color: '#94a3b8', lineHeight: 1.5 }}>{subtitle}</p>
      </div>
      <div style={{ flex: '2 1 360px', minWidth: 0, display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
          <input type="text" value={name} onChange={e => setName(e.target.value)} placeholder="Your name (optional)" aria-label="Your name" autoComplete="name" maxLength={80} style={input} />
          <input type="email" required value={email} onChange={e => setEmail(e.target.value)} placeholder="Email address" aria-label="Email address" autoComplete="email" maxLength={254} style={input} />
          <button type="submit" disabled={pending} style={{ flex: '0 0 auto', padding: '12px 22px', background: '#f26422', color: '#fff', border: 0, borderRadius: 8, fontWeight: 700, cursor: pending ? 'wait' : 'pointer', fontSize: '0.92rem' }}>
            {pending ? 'Subscribing…' : 'Subscribe'}
          </button>
        </div>
        {/* Honeypot: hidden from people, bots fill it in */}
        <input type="text" name="website" value={website} onChange={e => setWebsite(e.target.value)} tabIndex={-1} autoComplete="off" aria-hidden="true" style={{ position: 'absolute', left: '-10000px', width: 1, height: 1, opacity: 0 }} />
        <label style={{ display: 'flex', gap: 8, alignItems: 'flex-start', fontSize: '0.8rem', color: '#94a3b8', lineHeight: 1.45, cursor: 'pointer' }}>
          <input type="checkbox" required checked={consent} onChange={e => setConsent(e.target.checked)} style={{ marginTop: 3, accentColor: '#f26422' }} />
          <span>I agree to receive emails about new content, releases and offers from Vyoma. See our <Link href="/privacy-policy" style={{ color: '#cbd5e1' }}>privacy policy</Link>.</span>
        </label>
        {result && (
          <div role="status" style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: '0.86rem', color: result.ok ? '#46d369' : '#ff6b6b' }}>
            {result.ok && <CheckCircle2 size={16} />} {result.text}
          </div>
        )}
      </div>
    </form>
  );
}
