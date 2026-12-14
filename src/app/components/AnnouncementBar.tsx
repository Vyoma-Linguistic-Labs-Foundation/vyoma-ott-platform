"use client";

import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import Link from 'next/link';
import { Megaphone, Tag, X } from 'lucide-react';
import type { Announcement } from '@/lib/announcement';

const HIDDEN_ON = ['/admin', '/watch', '/checkout', '/login', '/register', '/unsubscribe'];

function dismissKey(a: Announcement) {
  let h = 0;
  for (const ch of a.text + a.linkUrl) h = (h * 31 + ch.charCodeAt(0)) | 0;
  return `vyoma_announcement_dismissed_${h}`;
}

/**
 * Site-wide promotional banner (Admin → Growth & Leads). On desktop it sits in the empty left
 * side of the top utility bar; on phones, and on pages without that bar, it is a strip at the
 * bottom. Dismissing hides this announcement for the visitor until the text changes.
 */
export default function AnnouncementBar({ announcement }: { announcement: Announcement | null }) {
  const pathname = usePathname() || '';
  const [state, setState] = useState<'hidden' | 'top' | 'bottom'>('hidden');

  useEffect(() => {
    if (!announcement || HIDDEN_ON.some(p => pathname.startsWith(p))) { setState('hidden'); return; }
    if (announcement.endsAt && Date.parse(announcement.endsAt) < Date.now()) { setState('hidden'); return; }
    try { if (localStorage.getItem(dismissKey(announcement))) { setState('hidden'); return; } } catch { /* storage blocked */ }
    const pick = () => {
      const bar = document.querySelector('.top-utility-bar');
      const barVisible = !!bar && getComputedStyle(bar).display !== 'none' && window.innerWidth >= 900;
      setState(barVisible ? 'top' : 'bottom');
    };
    pick();
    window.addEventListener('resize', pick);
    return () => window.removeEventListener('resize', pick);
  }, [announcement, pathname]);

  if (!announcement || state === 'hidden') return null;

  const dismiss = () => {
    try { localStorage.setItem(dismissKey(announcement), '1'); } catch { /* storage blocked */ }
    setState('hidden');
  };
  const Icon = announcement.tone === 'offer' ? Tag : Megaphone;
  const accent = announcement.tone === 'offer' ? '#f26422' : '#38bdf8';

  const content = (
    <>
      <Icon size={14} color={accent} aria-hidden="true" style={{ flexShrink: 0 }} />
      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', minWidth: 0 }}>{announcement.text}</span>
      {announcement.linkUrl && (
        <Link href={announcement.linkUrl} style={{ color: accent, fontWeight: 700, whiteSpace: 'nowrap', textDecoration: 'none' }}>
          {announcement.linkLabel} →
        </Link>
      )}
      <button type="button" onClick={dismiss} aria-label="Dismiss announcement" style={{ background: 'none', border: 0, color: '#94a3b8', cursor: 'pointer', padding: 4, display: 'inline-flex', flexShrink: 0 }}>
        <X size={14} />
      </button>
    </>
  );

  if (state === 'top') {
    return (
      <div role="region" aria-label="Announcement" style={{
        position: 'fixed', top: 0, left: 0, height: 40, maxWidth: '46vw', zIndex: 1002,
        display: 'flex', alignItems: 'center', gap: 10, padding: '0 clamp(12px, 3vw, 4%)', color: '#e2e8f0', fontSize: '0.8rem',
      }}>
        {content}
      </div>
    );
  }

  return (
    <div role="region" aria-label="Announcement" style={{
      position: 'fixed', left: 12, right: 12, bottom: 12, zIndex: 999, maxWidth: 640, margin: '0 auto',
      display: 'flex', alignItems: 'center', gap: 10, padding: '10px 12px 10px 16px', borderRadius: 12,
      background: 'rgba(10,14,23,0.96)', border: `1px solid ${accent}55`, boxShadow: '0 10px 30px rgba(0,0,0,0.5)',
      color: '#e2e8f0', fontSize: '0.84rem', backdropFilter: 'blur(12px)',
    }}>
      {content}
    </div>
  );
}
