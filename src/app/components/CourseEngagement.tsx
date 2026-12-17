"use client";

import { useEffect, useRef, useState } from 'react';
import ui from './watch-ui.module.css';
import BrandIcon, { type BrandName } from './BrandIcon';
import { Share2 } from 'lucide-react';

/**
 * The row of actions under a course (Save, rating, Download are passed in as children) plus Share.
 * Share opens a short menu: the phone's own share sheet when available, the usual apps, and Copy link.
 */
export default function CourseEngagement({ courseId, title, children }: { courseId: string; title?: string; initialNote?: string; children?: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [canNativeShare, setCanNativeShare] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setCanNativeShare(typeof navigator !== 'undefined' && typeof navigator.share === 'function');
  }, []);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => { if (!wrapRef.current?.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', onDown); document.removeEventListener('keydown', onKey); };
  }, [open]);

  // Share the course page itself (without one-off parameters like ?play=1)
  function shareUrl() {
    if (typeof window === 'undefined') return '';
    const u = new URL(window.location.href);
    ['play', 'after', 'preview', 'room'].forEach(k => u.searchParams.delete(k));
    return u.toString();
  }
  const text = title ? `${title.replace(/&amp;/g, '&')} on Vyoma` : 'Watch this on Vyoma';

  async function nativeShare() {
    try { await navigator.share({ title: text, url: shareUrl() }); } catch { /* closed */ }
    setOpen(false);
  }
  async function copy() {
    try {
      await navigator.clipboard.writeText(shareUrl());
      setCopied(true);
      setTimeout(() => { setCopied(false); setOpen(false); }, 1200);
    } catch {
      window.prompt('Copy this link', shareUrl());
    }
  }
  const enc = (s: string) => encodeURIComponent(s);
  const apps = [
    { name: 'WhatsApp', color: '#25D366', brand: 'whatsapp' as BrandName, href: () => `https://wa.me/?text=${enc(`${text} ${shareUrl()}`)}` },
    { name: 'Telegram', color: '#229ED9', brand: 'telegram' as BrandName, href: () => `https://t.me/share/url?url=${enc(shareUrl())}&text=${enc(text)}` },
    { name: 'Facebook', color: '#1877F2', brand: 'facebook' as BrandName, href: () => `https://www.facebook.com/sharer/sharer.php?u=${enc(shareUrl())}` },
    { name: 'X', color: '#000', brand: 'x' as BrandName, href: () => `https://x.com/intent/post?text=${enc(text)}&url=${enc(shareUrl())}` },
    { name: 'LinkedIn', color: '#0A66C2', brand: 'linkedin' as BrandName, href: () => `https://www.linkedin.com/sharing/share-offsite/?url=${enc(shareUrl())}` },
  ];

  return (
    <div className={ui.actions} data-course={courseId}>
      {children}
      <div ref={wrapRef} className={ui.menuWrap}>
        <button type="button" className={ui.btn} aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(o => !o)}>
          <Share2 size={16} aria-hidden="true" /> Share <span aria-hidden="true" style={{ fontSize: '0.7rem', display: 'inline-block', transform: open ? 'rotate(180deg)' : 'none', transition: 'transform 0.15s' }}>▼</span>
        </button>
        {open && (
          <div className={ui.menu} role="menu" aria-label="Share">
            {canNativeShare && (
              <>
                <button type="button" role="menuitem" className={ui.menuItem} onClick={nativeShare}>
                  <span className={ui.menuIcon} style={{ background: 'rgba(255,255,255,0.1)' }} aria-hidden="true">⚡</span>
                  Share via…
                </button>
                <div className={ui.menuDivider} />
              </>
            )}
            {apps.map(a => (
              <a key={a.name} role="menuitem" className={ui.menuItem} href={a.href()} target="_blank" rel="noopener noreferrer" onClick={() => setOpen(false)}>
                <span className={ui.menuIcon} style={{ background: a.color, border: a.name === 'X' ? '1px solid rgba(255,255,255,0.25)' : undefined }} aria-hidden="true"><BrandIcon name={a.brand} size={15} /></span>
                {a.name}
              </a>
            ))}
            <div className={ui.menuDivider} />
            <button type="button" role="menuitem" className={ui.menuItem} onClick={copy}>
              <span className={ui.menuIcon} style={{ background: copied ? '#16a34a' : 'rgba(255,255,255,0.1)' }} aria-hidden="true">
                {copied ? '✓' : '📎'}
              </span>
              {copied ? 'Link copied' : 'Copy link'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
