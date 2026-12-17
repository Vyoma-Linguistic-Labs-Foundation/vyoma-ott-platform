"use client";

import { useEffect, useState, useTransition } from 'react';
import { Bell, BellOff, Loader } from 'lucide-react';
import { withOneSignal } from '@/app/components/OneSignalRegistry';
import { setPushOffersAction } from '@/app/actions/push-preferences';

type DeviceState = 'loading' | 'unavailable' | 'error' | 'unsupported' | 'blocked' | 'on' | 'off';

/**
 * Push notifications on this device (OneSignal) plus the account-wide "offers" preference.
 * Account notices (renewal, certificates) are sent whenever this device is on.
 */
export default function ProfileNotifications({ available, initialOffers }: { available: boolean; initialOffers: boolean }) {
  const [device, setDevice] = useState<DeviceState>(available ? 'loading' : 'unavailable');
  const [offers, setOffers] = useState(initialOffers);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [isPending, startTransition] = useTransition();

  useEffect(() => {
    if (!available) return;
    let cancelled = false;
    const timeout = setTimeout(() => { if (!cancelled) setDevice(d => (d === 'loading' ? 'error' : d)); }, 15000);
    withOneSignal((OneSignal) => {
      const read = () => {
        if (cancelled) return;
        if (!OneSignal.Notifications.isPushSupported()) return setDevice('unsupported');
        if (typeof Notification !== 'undefined' && Notification.permission === 'denied') return setDevice('blocked');
        setDevice(OneSignal.Notifications.permission && OneSignal.User.PushSubscription.optedIn ? 'on' : 'off');
      };
      read();
      OneSignal.User.PushSubscription.addEventListener('change', read);
      OneSignal.Notifications.addEventListener('permissionChange', read);
    });
    return () => { cancelled = true; clearTimeout(timeout); };
  }, [available]);

  const toggleDevice = () => {
    setMessage('');
    setBusy(true);
    let settled = false;
    const guardTimer = setTimeout(() => {
      if (!settled) {
        settled = true;
        setBusy(false);
        setMessage('Notification request timed out. Please try again.');
      }
    }, 6000);

    const withTimeout = <T,>(promise: Promise<T>) =>
      Promise.race([
        promise,
        new Promise<never>((_, reject) => setTimeout(() => reject(new Error('timeout')), 5500)),
      ]);

    withOneSignal(async (OneSignal) => {
      try {
        if (device === 'on') {
          await withTimeout(OneSignal.User.PushSubscription.optOut());
          if (!settled) {
            setDevice('off');
            setMessage('Notifications are off on this device.');
          }
        } else {
          if (!OneSignal.Notifications.permission) {
            await withTimeout(OneSignal.Notifications.requestPermission());
          }
          if (!OneSignal.Notifications.permission) {
            if (!settled) {
              setDevice(typeof Notification !== 'undefined' && Notification.permission === 'denied' ? 'blocked' : 'off');
              setMessage('Permission was not granted.');
            }
          } else {
            await withTimeout(OneSignal.User.PushSubscription.optIn());
            if (!settled) {
              setDevice('on');
              setMessage('Notifications are on for this device.');
            }
          }
        }
      } catch {
        if (!settled) {
          setMessage('Could not change notifications. Please try again.');
        }
      } finally {
        settled = true;
        clearTimeout(guardTimer);
        setBusy(false);
      }
    });
  };

  const toggleOffers = () => {
    const next = !offers;
    setOffers(next);
    setMessage('');
    startTransition(async () => {
      try {
        const res = await setPushOffersAction(next);
        if (!res.success) throw new Error(res.error);
        withOneSignal(OneSignal => {
          OneSignal.User.addTag('promotions', next ? 'on' : 'off');
          try { localStorage.removeItem('vyoma-onesignal-tags'); } catch {}
        });
      } catch {
        setOffers(!next);
        setMessage('Could not save. Please try again.');
      }
    });
  };

  const deviceText: Record<DeviceState, string> = {
    loading: 'Checking this device…',
    unavailable: 'Push notifications are not available yet.',
    error: 'Notifications could not load. Check your connection or ad blocker, then refresh.',
    unsupported: 'This browser does not support push notifications. On iPhone, add the site to your Home Screen first.',
    blocked: 'Blocked in your browser. Allow notifications for this site in the browser settings, then try again.',
    on: 'On for this device.',
    off: 'Off for this device.',
  };
  const canToggle = device === 'on' || device === 'off';

  return (
    <div id="notifications" style={{ scrollMarginTop: '180px', background: '#111', border: '1px solid #222', borderRadius: '16px', padding: '20px' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '15px' }}>
        <div>
          <div style={{ fontSize: '0.95rem', fontWeight: 800, color: '#fff', display: 'flex', alignItems: 'center', gap: '8px' }}>
            {device === 'on' ? <Bell size={16} /> : <BellOff size={16} />} Push notifications
          </div>
          <div style={{ fontSize: '0.75rem', color: '#888', marginTop: '4px', lineHeight: 1.4 }}>{deviceText[device]}</div>
        </div>
        {canToggle && (
          <button
            type="button" onClick={toggleDevice} disabled={busy}
            style={{ flexShrink: 0, padding: '9px 16px', borderRadius: '8px', border: 'none', fontWeight: 800, fontSize: '0.8rem', cursor: busy ? 'wait' : 'pointer', background: device === 'on' ? '#333' : 'var(--primary, #f26422)', color: '#fff' }}
          >
            {busy ? <Loader size={14} /> : device === 'on' ? 'Turn off' : 'Turn on'}
          </button>
        )}
      </div>

      {available && (
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '15px', marginTop: '16px', paddingTop: '14px', borderTop: '1px solid #222' }}>
          <div>
            <div style={{ fontSize: '0.85rem', fontWeight: 700, color: '#fff' }}>Offers &amp; new courses</div>
            <div style={{ fontSize: '0.72rem', color: '#888', marginTop: '3px' }}>Renewal and certificate alerts are always sent.</div>
          </div>
          <button
            type="button" role="switch" aria-checked={offers} aria-label="Push offers and new courses"
            onClick={toggleOffers} disabled={isPending}
            style={{ flexShrink: 0, width: '50px', height: '28px', borderRadius: '14px', border: 'none', padding: '3px', background: offers ? 'var(--primary, #f26422)' : '#333', cursor: isPending ? 'wait' : 'pointer', display: 'flex', justifyContent: offers ? 'flex-end' : 'flex-start' }}
          >
            <span style={{ width: '22px', height: '22px', borderRadius: '50%', background: '#fff', display: 'block' }} />
          </button>
        </div>
      )}
      {message && <p role="status" style={{ margin: '10px 0 0 0', fontSize: '0.75rem', color: '#aaa' }}>{message}</p>}
    </div>
  );
}
