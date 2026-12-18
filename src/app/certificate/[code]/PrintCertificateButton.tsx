'use client';

import { useState } from 'react';
import { Share2, Check, Copy } from 'lucide-react';

/**
 * Print / Save PDF & Social Share toolbar for the certificate page.
 * A client component (not an inline <script>) so handlers are attached even when the
 * page is reached via client-side <Link> navigation, where injected scripts never run.
 */
export default function PrintCertificateButton() {
  const [copied, setCopied] = useState(false);

  const handlePrint = () => {
    if (typeof window !== 'undefined') {
      window.print();
    }
  };

  const getShareUrl = () => (typeof window !== 'undefined' ? window.location.href : '');
  const shareText = 'I earned a Sanskrit learning certificate from Vyoma Linguistic Labs Foundation!';

  const handleCopy = async () => {
    const url = getShareUrl();
    if (!url || typeof navigator === 'undefined' || !navigator.clipboard) return;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {}
  };

  const openShare = (platform: 'linkedin' | 'whatsapp' | 'facebook' | 'x') => {
    const url = encodeURIComponent(getShareUrl());
    const text = encodeURIComponent(shareText);
    const targets: Record<typeof platform, string> = {
      linkedin: `https://www.linkedin.com/sharing/share-offsite/?url=${url}`,
      whatsapp: `https://wa.me/?text=${text}%20${url}`,
      facebook: `https://www.facebook.com/sharer/sharer.php?u=${url}`,
      x: `https://twitter.com/intent/tweet?text=${text}&url=${url}`,
    };
    window.open(targets[platform], '_blank', 'noopener,noreferrer');
  };

  const pillBtnStyle: React.CSSProperties = {
    padding: '8px 14px',
    borderRadius: '30px',
    border: '1px solid rgba(255,255,255,0.16)',
    background: 'rgba(255,255,255,0.08)',
    color: '#fff',
    fontWeight: 700,
    fontSize: '0.8rem',
    cursor: 'pointer',
    display: 'inline-flex',
    alignItems: 'center',
    gap: '6px',
  };

  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', justifyContent: 'center' }}>
      <button
        type="button"
        id="print-btn-top"
        onClick={handlePrint}
        style={{ padding: '10px 22px', background: 'linear-gradient(135deg, #f26422 0%, #ff8c53 100%)', color: '#fff', border: 'none', borderRadius: '30px', fontWeight: 800, cursor: 'pointer', boxShadow: '0 4px 15px rgba(242,100,34,0.4)', fontSize: '0.88rem' }}
      >
        🖨️ Print / Save PDF
      </button>

      <button type="button" onClick={() => openShare('linkedin')} style={{ ...pillBtnStyle, background: 'rgba(10, 102, 194, 0.25)', borderColor: 'rgba(10, 102, 194, 0.5)' }} title="Share on LinkedIn">
        <Share2 size={13} /> LinkedIn
      </button>
      <button type="button" onClick={() => openShare('whatsapp')} style={{ ...pillBtnStyle, background: 'rgba(37, 211, 102, 0.2)', borderColor: 'rgba(37, 211, 102, 0.45)' }} title="Share on WhatsApp">
        <Share2 size={13} /> WhatsApp
      </button>
      <button type="button" onClick={() => openShare('facebook')} style={{ ...pillBtnStyle, background: 'rgba(24, 119, 242, 0.22)', borderColor: 'rgba(24, 119, 242, 0.45)' }} title="Share on Facebook">
        <Share2 size={13} /> Facebook
      </button>
      <button type="button" onClick={() => openShare('x')} style={pillBtnStyle} title="Share on X">
        <Share2 size={13} /> X
      </button>
      <button type="button" onClick={handleCopy} style={pillBtnStyle} title="Copy certificate link">
        {copied ? <Check size={13} color="#4ade80" /> : <Copy size={13} />}
        {copied ? 'Copied!' : 'Copy Link'}
      </button>
    </div>
  );
}
