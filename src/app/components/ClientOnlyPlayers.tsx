"use client";

import dynamic from 'next/dynamic';

// Browser-only: these components only work in the browser, so the server sends the loading
// placeholder instead of rendering them on every request. (`ssr: false` requires a client file.)
export const CinematicPlayer = dynamic(() => import('./CinematicPlayer'), {
  ssr: false,
  loading: () => <div style={{ height: '600px', width: '100%', background: '#0a0a0a', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>Loading Cinema Engine...</div>,
});

export const WatchNotesManager = dynamic(() => import('./WatchNotesManager'), { ssr: false });
