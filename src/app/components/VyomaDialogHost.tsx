"use client";

import { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, Info, X, XCircle } from 'lucide-react';
import { subscribeVyomaDialog, type VyomaDialogVariant } from '@/lib/app-dialog';

interface ActiveDialog {
  id: number;
  title: string;
  message: string;
  variant: VyomaDialogVariant;
  confirmLabel: string;
}

export default function VyomaDialogHost() {
  const [queue, setQueue] = useState<ActiveDialog[]>([]);
  const current = queue[0] || null;

  useEffect(() => {
    return subscribeVyomaDialog((dialog) => {
      setQueue((prev) => [...prev, dialog]);
    });
  }, []);

  const dismiss = () => {
    setQueue((prev) => prev.slice(1));
  };

  useEffect(() => {
    if (!current) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === 'Enter') {
        e.preventDefault();
        dismiss();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [current]);

  if (!current) return null;

  const palette = {
    success: {
      accent: '#46d369',
      badgeBg: 'linear-gradient(135deg, rgba(70, 211, 105, 0.2), rgba(16, 185, 129, 0.18))',
      badgeBorder: 'rgba(70, 211, 105, 0.4)',
      badgeGlow: 'rgba(70, 211, 105, 0.2)',
      btnBg: 'linear-gradient(135deg, #f26422 0%, #ff8c53 100%)',
      btnShadow: '0 4px 14px rgba(242, 100, 34, 0.4)',
      Icon: CheckCircle2,
    },
    warning: {
      accent: '#f59e0b',
      badgeBg: 'linear-gradient(135deg, rgba(245, 158, 11, 0.22), rgba(242, 100, 34, 0.2))',
      badgeBorder: 'rgba(245, 158, 11, 0.4)',
      badgeGlow: 'rgba(245, 158, 11, 0.2)',
      btnBg: 'linear-gradient(135deg, #f26422 0%, #ff8c53 100%)',
      btnShadow: '0 4px 14px rgba(242, 100, 34, 0.4)',
      Icon: AlertTriangle,
    },
    error: {
      accent: '#ef4444',
      badgeBg: 'linear-gradient(135deg, rgba(239, 68, 68, 0.2), rgba(242, 100, 34, 0.22))',
      badgeBorder: 'rgba(239, 68, 68, 0.4)',
      badgeGlow: 'rgba(239, 68, 68, 0.22)',
      btnBg: 'linear-gradient(135deg, #ef4444 0%, #dc2626 100%)',
      btnShadow: '0 4px 14px rgba(239, 68, 68, 0.4)',
      Icon: XCircle,
    },
    info: {
      accent: '#38bdf8',
      badgeBg: 'linear-gradient(135deg, rgba(56, 189, 248, 0.2), rgba(242, 100, 34, 0.18))',
      badgeBorder: 'rgba(56, 189, 248, 0.4)',
      badgeGlow: 'rgba(56, 189, 248, 0.2)',
      btnBg: 'linear-gradient(135deg, #f26422 0%, #ff8c53 100%)',
      btnShadow: '0 4px 14px rgba(242, 100, 34, 0.4)',
      Icon: Info,
    },
  }[current.variant];

  const { Icon } = palette;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="vyoma-dialog-title"
      style={{
        position: 'fixed',
        top: 0,
        left: 0,
        width: '100vw',
        height: '100vh',
        background: 'rgba(2, 6, 14, 0.82)',
        backdropFilter: 'blur(12px)',
        WebkitBackdropFilter: 'blur(12px)',
        zIndex: 999999,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '20px',
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) dismiss();
      }}
    >
      <div
        style={{
          background: 'linear-gradient(180deg, #0f172a 0%, #090d16 100%)',
          border: '1px solid rgba(255, 255, 255, 0.12)',
          borderRadius: '24px',
          width: '100%',
          maxWidth: '440px',
          padding: '28px',
          boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.85), 0 0 30px rgba(242, 100, 34, 0.15)',
          position: 'relative',
          color: '#fff',
          fontFamily: "'Futura', 'Futura PT', 'Jost', 'Outfit', 'Inter', system-ui, sans-serif",
        }}
      >
        <button
          type="button"
          onClick={dismiss}
          title="Close modal"
          style={{
            position: 'absolute',
            top: '20px',
            right: '20px',
            background: '#f26422',
            border: '2px solid #ffffff',
            color: '#ffffff',
            width: '36px',
            height: '36px',
            borderRadius: '50%',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            boxShadow: '0 4px 12px rgba(242,100,34,0.5)',
            zIndex: 10,
          }}
        >
          <X size={18} strokeWidth={3} />
        </button>

        <div style={{ textAlign: 'center', marginBottom: '22px' }}>
          <div
            style={{
              width: '64px',
              height: '64px',
              margin: '0 auto 16px',
              borderRadius: '50%',
              background: palette.badgeBg,
              border: `1px solid ${palette.badgeBorder}`,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              boxShadow: `0 0 20px ${palette.badgeGlow}`,
            }}
          >
            <Icon size={30} color={palette.accent} />
          </div>

          <h3
            id="vyoma-dialog-title"
            style={{
              margin: '0 0 8px',
              fontSize: '1.35rem',
              fontWeight: 800,
              color: '#fff',
              letterSpacing: '-0.3px',
            }}
          >
            {current.title}
          </h3>
          <p
            style={{
              margin: 0,
              fontSize: '0.92rem',
              color: '#94a3b8',
              lineHeight: '1.55',
              wordBreak: 'break-word',
            }}
          >
            {current.message}
          </p>
        </div>

        <div style={{ display: 'flex', justifyContent: 'center', marginTop: '24px' }}>
          <button
            type="button"
            autoFocus
            onClick={dismiss}
            style={{
              minWidth: '150px',
              width: '100%',
              background: palette.btnBg,
              color: '#fff',
              border: 'none',
              padding: '12px 18px',
              borderRadius: '12px',
              fontWeight: 800,
              fontSize: '0.95rem',
              cursor: 'pointer',
              boxShadow: palette.btnShadow,
            }}
          >
            {current.confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
