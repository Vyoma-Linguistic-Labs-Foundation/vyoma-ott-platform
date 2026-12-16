"use client";

import { getMyLibraryState } from '@/app/actions/ott';

/**
 * The visitor's saved and liked courses, loaded once per page and shared by every Save/Like button
 * on cached pages (home rows, banner). Buttons call notifyLibraryChanged() after a change so the
 * other buttons for the same course update too.
 */
export type MyLibrary = { signedIn: boolean; saved: Set<string>; liked: Set<string> };

const EVENT = 'vyoma:mylist-changed';
let cache: Promise<MyLibrary> | null = null;

export function loadMyLibrary(): Promise<MyLibrary> {
  if (!cache) {
    cache = getMyLibraryState()
      .then(r => ({ signedIn: r.signedIn, saved: new Set(r.saved), liked: new Set(r.liked) }))
      .catch(() => ({ signedIn: false, saved: new Set<string>(), liked: new Set<string>() }));
  }
  return cache;
}

/** Update the shared copy and tell the other buttons. */
export async function setInLibrary(kind: 'saved' | 'liked', courseId: string, on: boolean) {
  const lib = await loadMyLibrary();
  if (on) lib[kind].add(courseId); else lib[kind].delete(courseId);
  window.dispatchEvent(new CustomEvent(EVENT, { detail: { kind, courseId, on } }));
}

/** Subscribe to changes (from other buttons, or a save finished after sign-in). Returns unsubscribe. */
export function onLibraryChanged(fn: () => void): () => void {
  const handler = (e: Event) => {
    // A change without details (e.g. after sign-in) means: reload from the server
    if (!(e as CustomEvent).detail) cache = null;
    fn();
  };
  window.addEventListener(EVENT, handler);
  return () => window.removeEventListener(EVENT, handler);
}
