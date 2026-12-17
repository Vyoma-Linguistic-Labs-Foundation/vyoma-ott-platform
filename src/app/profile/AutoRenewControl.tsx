"use client";

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { cancelAutoRenew } from '@/app/actions/subscription';
import { CANCEL_REASONS } from '@/lib/subscription-cancel-rules';

function fmt(iso: string | null) {
  return iso ? new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' }) : '—';
}

/**
 * Auto-renew status on the Profile plan card, with "Cancel auto-renew". Cancelling stops future
 * charges; the plan stays until the end of the paid period.
 */
export default function AutoRenewControl({ autoRenew, expiresAt, giftExtended = false }: { autoRenew: boolean; expiresAt: string | null; giftExtended?: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const [doneUntil, setDoneUntil] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const row: React.CSSProperties = { display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, fontSize: '0.78rem', marginBottom: 10 };

  if (!autoRenew || doneUntil) {
    return (
      <div style={{ ...row, flexDirection: 'column', alignItems: 'stretch', gap: 4, background: 'rgba(201, 146, 42,0.08)', border: '1px solid rgba(201, 146, 42,0.25)', borderRadius: 10, padding: '10px 12px' }}>
        <span style={{ color: '#c9922a', fontWeight: 700 }}>Auto-renew: Off</span>
        <span style={{ color: '#cbd5e1' }}>You keep access until {fmt(doneUntil ?? expiresAt)}. You will not be charged again.</span>
      </div>
    );
  }

  function confirmCancel() {
    setError('');
    start(async () => {
      const res = await cancelAutoRenew(reason || undefined);
      if (res.success) { setDoneUntil(res.accessUntil); setOpen(false); router.refresh(); }
      else setError(res.error);
    });
  }

  return (
    <div style={{ marginBottom: 10 }}>
      <div style={row}>
        <span style={{ color: '#777', textTransform: 'uppercase', letterSpacing: '0.5px', fontSize: '0.68rem' }}>Auto-renew</span>
        <span style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
          <span style={{ color: '#46d369', fontWeight: 600 }}>
            {giftExtended ? 'On · gift days added' : `On · renews ${fmt(expiresAt)}`}
          </span>
          {!open && (
            <button type="button" onClick={() => setOpen(true)} style={{ background: 'none', border: 0, color: '#94a3b8', textDecoration: 'underline', cursor: 'pointer', fontSize: '0.75rem', padding: 0 }}>
              Cancel auto-renew
            </button>
          )}
        </span>
      </div>
      {giftExtended && (
        <div style={{ background: 'rgba(201, 146, 42,0.08)', border: '1px solid rgba(201, 146, 42,0.25)', borderRadius: 8, padding: '8px 10px', fontSize: '0.74rem', color: '#ecd29a', lineHeight: 1.45, marginBottom: 8 }}>
          Your access is extended via gift until <strong>{fmt(expiresAt)}</strong>. Your Razorpay auto-renew mandate remains scheduled on its original billing cycle unless cancelled here.
        </div>
      )}
      {open && (
        <div role="dialog" aria-label="Cancel auto-renew" style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 10, padding: 12, display: 'flex', flexDirection: 'column', gap: 10, fontSize: '0.8rem' }}>
          <div style={{ color: '#e5e7eb', lineHeight: 1.5 }}>
            Your plan will <strong>not renew</strong> and you will not be charged again. You keep full access until <strong>{fmt(expiresAt)}</strong>.
            To continue after that you can subscribe again.
          </div>
          <label style={{ display: 'flex', flexDirection: 'column', gap: 4, color: '#94a3b8' }}>
            Why are you cancelling? (optional)
            <select value={reason} onChange={e => setReason(e.target.value)} style={{ background: '#000', color: '#fff', border: '1px solid #333', borderRadius: 6, padding: '8px', fontSize: '0.8rem' }}>
              <option value="">Prefer not to say</option>
              {CANCEL_REASONS.map(r => <option key={r} value={r}>{r}</option>)}
            </select>
          </label>
          {error && <div role="alert" style={{ color: '#ff6b6b' }}>{error}</div>}
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" onClick={() => setOpen(false)} disabled={pending} style={{ flex: 1, padding: '9px', borderRadius: 8, border: '1px solid #333', background: 'transparent', color: '#fff', cursor: 'pointer', fontWeight: 600 }}>
              Keep auto-renew
            </button>
            <button type="button" onClick={confirmCancel} disabled={pending} style={{ flex: 1, padding: '9px', borderRadius: 8, border: 0, background: '#ff4d4f', color: '#fff', cursor: pending ? 'wait' : 'pointer', fontWeight: 700 }}>
              {pending ? 'Cancelling…' : 'Cancel auto-renew'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
