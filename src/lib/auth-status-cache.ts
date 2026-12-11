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
let cached: any = null;

export function getCachedAuthStatus(): any {
  return cached;
}

export function setCachedAuthStatus(data: any): void {
  cached = data;
}

export function clearAuthStatusCache(): void {
  cached = null;
}
