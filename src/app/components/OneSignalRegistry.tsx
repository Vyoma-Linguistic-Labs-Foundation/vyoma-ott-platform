"use client";

import { useEffect } from 'react';
import { usePathname } from 'next/navigation';

/**
 * Loads the OneSignal Web SDK (v16) and keeps the browser linked to the signed-in OTT user.
 *
 * - OneSignal's own service worker lives at /push/onesignal/ with its own scope, so it never
 *   touches /sw.js (offline downloads and the app shell).
 * - On every navigation the current session is read from /api/auth/status: a signed-in user is
 *   linked with OneSignal.login(user.id) (the external_id the server targets) and tagged with
 *   plan and promotions; after logout the browser is unlinked with OneSignal.logout().
 * - The permission prompt is OneSignal's slidedown, shown after a few page views; users can also
 *   turn notifications on or off in Profile → Notifications.
 */

type OneSignalSdk = any;
type Deferred = Array<(os: OneSignalSdk) => void | Promise<void>>;

declare global {
  interface Window {
    OneSignalDeferred?: Deferred;
    __vyomaOneSignalLoaded?: boolean;
  }
}

const LINKED_KEY = 'vyoma-onesignal-linked-user';
const TAGS_KEY = 'vyoma-onesignal-tags';

/** Runs fn with the SDK once it has initialised (queued until then). */
export function withOneSignal(fn: (os: OneSignalSdk) => void | Promise<void>) {
  if (typeof window === 'undefined') return;
  window.OneSignalDeferred = window.OneSignalDeferred || [];
  window.OneSignalDeferred.push(fn);
}

function readLinked() {
  try { return localStorage.getItem(LINKED_KEY); } catch { return null; }
}
function writeLinked(id: string | null) {
  try { if (id) localStorage.setItem(LINKED_KEY, id); else localStorage.removeItem(LINKED_KEY); } catch {}
}

/** Sends tags only when they changed, so navigation does not call OneSignal every time. */
function setTags(OneSignal: OneSignalSdk, tags: Record<string, string>) {
  const next = JSON.stringify(tags);
  try { if (localStorage.getItem(TAGS_KEY) === next) return; } catch {}
  OneSignal.User.addTags(tags);
  try { localStorage.setItem(TAGS_KEY, next); } catch {}
}

async function syncIdentity() {
  let status: any = null;
  try {
    const res = await fetch('/api/auth/status', { cache: 'no-store' });
    status = await res.json();
  } catch {
    return; // offline or transient: try again on the next navigation
  }
  withOneSignal(async (OneSignal) => {
    try {
      const user = status?.isLoggedIn ? status.user : null;
      const linked = readLinked();
      if (user?.id) {
        if (linked !== user.id) {
          await OneSignal.login(user.id);
          writeLinked(user.id);
          try { localStorage.removeItem(TAGS_KEY); } catch {}
        }
        setTags(OneSignal, {
          plan: user.plan || 'FREE',
          promotions: user.pushOffers === false ? 'off' : 'on',
        });
      } else {
        if (linked) {
          await OneSignal.logout();
          writeLinked(null);
          try { localStorage.removeItem(TAGS_KEY); } catch {}
        }
        // Anonymous subscribers get offers; they can turn notifications off in the browser
        setTags(OneSignal, { promotions: 'on' });
      }
    } catch (e) {
      console.warn('[OneSignal] identity sync failed', e);
    }
  });
}

export default function OneSignalRegistry({ appId }: { appId: string }) {
  const pathname = usePathname();

  useEffect(() => {
    if (!appId || window.__vyomaOneSignalLoaded) return;
    window.__vyomaOneSignalLoaded = true;

    withOneSignal(async (OneSignal) => {
      await OneSignal.init({
        appId,
        serviceWorkerPath: 'push/onesignal/OneSignalSDKWorker.js',
        serviceWorkerParam: { scope: '/push/onesignal/' },
        notifyButton: { enable: false },
        promptOptions: {
          slidedown: {
            prompts: [{
              type: 'push',
              autoPrompt: true,
              delay: { pageViews: 3, timeDelay: 20 },
              text: {
                actionMessage: 'Get notified when new videos, e-books and audiobooks arrive on Vyoma, and before your plan renews.',
                acceptButton: 'Allow',
                cancelButton: 'Not now',
              },
            }],
          },
        },
      });
    });

    const script = document.createElement('script');
    script.src = 'https://cdn.onesignal.com/sdks/web/v16/OneSignalSDK.page.js';
    script.defer = true;
    document.head.appendChild(script);
  }, [appId]);

  // Re-check who is signed in on every navigation (login and logout both navigate)
  useEffect(() => {
    if (!appId) return;
    syncIdentity();
  }, [appId, pathname]);

  return null;
}
