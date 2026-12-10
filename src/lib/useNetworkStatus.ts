"use client";

import { useCallback, useEffect, useRef, useState } from 'react';

export type NetworkStatus = 'checking' | 'online' | 'offline';

const PROBE_TIMEOUT_MS = 4000;

/**
 * Whether the site's server can actually be reached.
 *
 * navigator.onLine is not enough: browsers report "online" whenever any network interface is up,
 * e.g. a Docker or VPN bridge on a laptop whose Wi-Fi is off, or Wi-Fi joined without internet.
 * So "online" is only trusted after a request to /api/health gets an answer (any HTTP status:
 * even a 503 means the server was reached). The service worker never intercepts /api/, so a
 * cached response cannot fake it. Re-checked every `intervalMs`, when the browser reports a
 * change, and when the tab comes back into view.
 */
export function useNetworkStatus(intervalMs = 15000): { status: NetworkStatus; recheck: () => Promise<NetworkStatus> } {
  const [status, setStatus] = useState<NetworkStatus>('checking');
  const inFlight = useRef<Promise<NetworkStatus> | null>(null);

  const recheck = useCallback((): Promise<NetworkStatus> => {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      setStatus('offline');
      return Promise.resolve('offline');
    }
    if (inFlight.current) return inFlight.current;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), PROBE_TIMEOUT_MS);
    inFlight.current = fetch(`/api/health?probe=${Date.now()}`, { cache: 'no-store', signal: controller.signal })
      .then((): NetworkStatus => 'online')
      .catch((): NetworkStatus => 'offline')
      .then(result => {
        clearTimeout(timer);
        inFlight.current = null;
        setStatus(result);
        return result;
      });
    return inFlight.current;
  }, []);

  useEffect(() => {
    recheck();
    const onOffline = () => setStatus('offline');
    const onOnline = () => { recheck(); };
    const onVisible = () => { if (document.visibilityState === 'visible') recheck(); };
    window.addEventListener('offline', onOffline);
    window.addEventListener('online', onOnline);
    document.addEventListener('visibilitychange', onVisible);
    const timer = setInterval(recheck, intervalMs);
    return () => {
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('online', onOnline);
      document.removeEventListener('visibilitychange', onVisible);
      clearInterval(timer);
    };
  }, [recheck, intervalMs]);

  return { status, recheck };
}
