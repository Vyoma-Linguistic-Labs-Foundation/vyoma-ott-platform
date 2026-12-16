"use client";

import { useEffect, useRef, useState } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { CheckCircle2, X } from 'lucide-react';
import { PENDING_PARAM, parsePendingAction, withoutPendingParam } from '@/lib/pending-action';
import { addToWatchlist, applyPendingRating } from '@/app/actions/ott';

/**
 * Finishes a Save / rating the visitor tapped before signing in (see lib/pending-action.ts),
 * then removes ?after=… from the address bar and shows a short confirmation.
 */
export default function PendingActionRunner() {
  const params = useSearchParams();
  const pathname = usePathname();
  const router = useRouter();
  const ran = useRef<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    const raw = params.get(PENDING_PARAM);
    if (!raw || ran.current === raw) return;
    ran.current = raw;
    const action = parsePendingAction(raw);
    const clean = withoutPendingParam(`${pathname}?${params.toString()}${window.location.hash}`);

    (async () => {
      if (action) {
        const res = action.type === 'save'
          ? await addToWatchlist(action.courseId).catch(() => null)
          : await applyPendingRating(action.courseId, action.rating).catch(() => null);
        if (res?.success) {
          setToast(action.type === 'save' ? 'Saved to My List' : 'Thanks, your rating is saved');
          window.dispatchEvent(new CustomEvent('vyoma:mylist-changed'));
        }
      }
      router.replace(clean, { scroll: false });
      router.refresh();
    })();
  }, [params, pathname, router]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3500);
    return () => clearTimeout(t);
  }, [toast]);

  if (!toast) return null;
  return (
    <div
      role="status"
      style={{
        position: 'fixed', left: '50%', bottom: 'calc(24px + env(safe-area-inset-bottom))', transform: 'translateX(-50%)',
        zIndex: 10000, display: 'flex', alignItems: 'center', gap: 10, padding: '12px 14px 12px 16px',
        background: '#111827', color: '#fff', border: '1px solid rgba(34,197,94,0.45)', borderRadius: 12,
        boxShadow: '0 10px 30px rgba(0,0,0,0.45)', fontSize: '0.92rem', maxWidth: 'calc(100vw - 32px)',
      }}
    >
      <CheckCircle2 size={18} color="#22c55e" aria-hidden="true" />
      <span>{toast}</span>
      <button
        type="button"
        onClick={() => setToast(null)}
        aria-label="Dismiss"
        style={{ background: 'none', border: 'none', color: '#9ca3af', cursor: 'pointer', display: 'flex', padding: 4 }}
      >
        <X size={16} aria-hidden="true" />
      </button>
    </div>
  );
}
