"use client";

import { useSyncExternalStore } from 'react';

/**
 * Tracks whether the Profile page's own Logout button is on screen, so the NavBar can show
 * its Logout only after that button has scrolled out of view. Exactly one Logout is
 * visible at a time on /profile.
 *
 * Starts as `true` so the NavBar does not flash a second Logout before the profile button
 * has been measured.
 */
let inView = true;
const listeners = new Set<() => void>();

export function setProfileLogoutInView(value: boolean) {
  if (inView === value) return;
  inView = value;
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useProfileLogoutInView() {
  return useSyncExternalStore(subscribe, () => inView, () => true);
}
