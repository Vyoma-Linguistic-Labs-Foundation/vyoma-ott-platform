"use client";

/**
 * The last /api/auth/status answer, kept in memory for this browser tab.
 *
 * Every page renders its own NavBar, so moving between pages (e.g. Profile -> Home) mounts a new
 * one. Without this, each new NavBar starts as "logged out" and shows Login / Register until the
 * status request returns. The NavBar shows the remembered answer straight away and still asks
 * the server again. Cleared on logout and register, whose next page is reached without a reload
 * (login reloads the page, which starts with an empty cache anyway).
 */
import { clearMatchScores } from '@/app/components/MatchBadge';

let cached: any = null;

export function getCachedAuthStatus(): any {
  return cached;
}

export function setCachedAuthStatus(data: any): void {
  cached = data;
}

let inflight: Promise<any> | null = null;

/** The remembered status, or one shared /api/auth/status request when nothing is remembered yet. */
export function loadAuthStatus(): Promise<any> {
  if (cached) return Promise.resolve(cached);
  if (!inflight) {
    inflight = fetch('/api/auth/status', { cache: 'no-store' })
      .then(r => r.json())
      .then(data => { cached = data; return data; })
      .catch(() => ({ isLoggedIn: false, user: null }))
      .finally(() => { inflight = null; });
  }
  return inflight;
}

export function clearAuthStatusCache(): void {
  cached = null;
  clearMatchScores(); // personal scores belong to the user who just left
}
