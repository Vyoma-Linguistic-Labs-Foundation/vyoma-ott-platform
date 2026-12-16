"use client";

import { useEffect, useRef, useState } from 'react';
import { Share2, Link2, Check, MessageCircle, Send, ChevronDown, Smartphone } from 'lucide-react';
import ui from './watch-ui.module.css';

/** Small monochrome brand marks (lucide has no brand icons). */
const BrandX = () => (
  <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M18.9 2H22l-6.8 7.8L23 22h-6.2l-4.9-6.4L6.3 22H3.2l7.3-8.3L1 2h6.3l4.4 5.8L18.9 2Zm-1.1 18h1.7L6.3 3.9H4.5L17.8 20Z" /></svg>
);
const BrandFacebook = () => (
  <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M13.5 22v-8.2h2.8l.4-3.2h-3.2V8.6c0-.9.3-1.6 1.6-1.6h1.7V4.1c-.3 0-1.3-.1-2.5-.1-2.5 0-4.2 1.5-4.2 4.3v2.3H7.3v3.2h2.8V22h3.4Z" /></svg>
);
const BrandLinkedIn = () => (
  <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M6.9 8.8H3.5V20h3.4V8.8ZM5.2 3.5a2 2 0 1 0 0 4 2 2 0 0 0 0-4ZM20.5 13.6c0-3-1.6-5-4.4-5-1.5 0-2.6.8-3 1.6V8.8H9.7V20h3.4v-5.6c0-1.5.3-2.9 2.1-2.9s1.9 1.7 1.9 3V20h3.4v-6.4Z" /></svg>
);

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
    { name: 'WhatsApp', color: '#25D366', icon: <MessageCircle size={16} aria-hidden="true" />, href: () => `https://wa.me/?text=${enc(`${text} ${shareUrl()}`)}` },
    { name: 'Telegram', color: '#229ED9', icon: <Send size={15} aria-hidden="true" />, href: () => `https://t.me/share/url?url=${enc(shareUrl())}&text=${enc(text)}` },
    { name: 'Facebook', color: '#1877F2', icon: <BrandFacebook />, href: () => `https://www.facebook.com/sharer/sharer.php?u=${enc(shareUrl())}` },
    { name: 'X', color: '#000', icon: <BrandX />, href: () => `https://x.com/intent/post?text=${enc(text)}&url=${enc(shareUrl())}` },
    { name: 'LinkedIn', color: '#0A66C2', icon: <BrandLinkedIn />, href: () => `https://www.linkedin.com/sharing/share-offsite/?url=${enc(shareUrl())}` },
  ];

  return (
    <div className={ui.actions} data-course={courseId}>
      {children}
      <div ref={wrapRef} className={ui.menuWrap}>
        <button type="button" className={ui.btn} aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(o => !o)}>
          <Share2 size={17} aria-hidden="true" /> Share <ChevronDown size={15} aria-hidden="true" style={{ transform: open ? 'rotate(180deg)' : 'none', transition: 'transform 0.15s' }} />
        </button>
        {open && (
          <div className={ui.menu} role="menu" aria-label="Share">
            {canNativeShare && (
              <>
                <button type="button" role="menuitem" className={ui.menuItem} onClick={nativeShare}>
                  <span className={ui.menuIcon} style={{ background: 'rgba(255,255,255,0.1)' }}><Smartphone size={16} aria-hidden="true" /></span>
                  Share via…
                </button>
                <div className={ui.menuDivider} />
              </>
            )}
            {apps.map(a => (
              <a key={a.name} role="menuitem" className={ui.menuItem} href={a.href()} target="_blank" rel="noopener noreferrer" onClick={() => setOpen(false)}>
                <span className={ui.menuIcon} style={{ background: a.color }}>{a.icon}</span>
                {a.name}
              </a>
            ))}
            <div className={ui.menuDivider} />
            <button type="button" role="menuitem" className={ui.menuItem} onClick={copy}>
              <span className={ui.menuIcon} style={{ background: copied ? '#16a34a' : 'rgba(255,255,255,0.1)' }}>
                {copied ? <Check size={16} aria-hidden="true" /> : <Link2 size={16} aria-hidden="true" />}
              </span>
              {copied ? 'Link copied' : 'Copy link'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
