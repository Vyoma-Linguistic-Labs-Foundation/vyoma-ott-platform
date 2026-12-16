"use client";

import dynamic from 'next/dynamic';

// Browser-only: these components only work in the browser, so the server sends the loading
// placeholder instead of rendering them on every request. (`ssr: false` requires a client file.)
export const CinematicPlayer = dynamic(() => import('./CinematicPlayer'), {
  ssr: false,
  loading: () => <div role="status" style={{ aspectRatio: '16 / 9', width: '100%', borderRadius: '12px', background: '#0a0a0a', color: '#9ca3af', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>Loading…</div>,
});

export const WatchNotesManager = dynamic(() => import('./WatchNotesManager'), { ssr: false });
