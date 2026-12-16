"use client";

import { ArrowLeft } from 'lucide-react';

/** Back to the previous page on this site, or home when the page was opened directly. */
export default function BackButton({ fallback = '/' }: { fallback?: string }) {
  function onClick(e: React.MouseEvent<HTMLAnchorElement>) {
    try {
      const ref = document.referrer ? new URL(document.referrer) : null;
      if (ref && ref.origin === window.location.origin && window.history.length > 1) {
        e.preventDefault();
        window.history.back();
      }
    } catch { /* follow the link */ }
  }
  return (
    <a
      href={fallback}
      onClick={onClick}
      aria-label="Back"
      className="watch-back-btn"
      style={{
        display: 'inline-flex', alignItems: 'center', gap: 8, minHeight: 40, padding: '0 16px 0 12px',
        borderRadius: 999, background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.12)',
        color: '#f3f4f6', fontWeight: 600, fontSize: '0.9rem', textDecoration: 'none', flexShrink: 0,
      }}
    >
      <ArrowLeft size={18} aria-hidden="true" /> Back
    </a>
  );
}
