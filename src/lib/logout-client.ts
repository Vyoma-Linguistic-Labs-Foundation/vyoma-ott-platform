"use client";

import { clearAuthStatusCache } from '@/lib/auth-status-cache';

/**
 * Logs out and loads the next page fresh. The full page load (not a client-side navigation) also
 * picks up the latest build if a deploy happened while this tab was open.
 */
export async function performLogout(redirectTo = '/login'): Promise<void> {
  clearAuthStatusCache();
  try {
    await fetch('/api/auth/logout', { method: 'POST', credentials: 'same-origin', cache: 'no-store' });
  } catch {
    // Offline or network error: still leave the page; the session cookie is cleared server-side
    // on the next successful request to logout, and protected pages re-check the session.
  }
  window.location.assign(redirectTo);
}
