"use client";

import { useEffect, useState } from 'react';
import { getCachedAuthStatus, loadAuthStatus } from '@/lib/auth-status-cache';

export type ViewerKind = 'guest' | 'free' | 'paid';

function kindOf(status: any): ViewerKind {
  if (!status?.isLoggedIn) return 'guest';
  return status.user?.plan && status.user.plan !== 'FREE' ? 'paid' : 'free';
}

/** Who is looking at a cached (same-for-everyone) page: null until known, then guest / free / paid. */
export function useViewerKind(): ViewerKind | null {
  const [kind, setKind] = useState<ViewerKind | null>(null);
  useEffect(() => {
    const known = getCachedAuthStatus();
    if (known) { setKind(kindOf(known)); return; }
    let alive = true;
    loadAuthStatus().then(s => { if (alive) setKind(kindOf(s)); });
    return () => { alive = false; };
  }, []);
  return kind;
}
