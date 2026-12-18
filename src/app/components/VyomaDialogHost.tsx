"use client";

import { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, Info, X, XCircle } from 'lucide-react';
import { subscribeVyomaDialog, type InternalDialogEvent } from '@/lib/app-dialog';

export default function VyomaDialogHost() {
  const [queue, setQueue] = useState<InternalDialogEvent[]>([]);
  const current = queue[0] || null;

  useEffect(() => {
    return subscribeVyomaDialog((dialog) => {
      setQueue((prev) => [...prev, dialog]);
    });
  }, []);

  const closeCurrent = useCallback((confirmed: boolean) => {
    if (!current) return;
    current.resolve?.(confirmed);
    setQueue((prev) => prev.slice(1));
  }, [current]);

  useEffect(() => {
    if (!current) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        closeCurrent(false);
      } else if (e.key === 'Enter' && current.mode === 'alert') {
        e.preventDefault();
        closeCurrent(true);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [current, closeCurrent]);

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
      accent: '#c9922a',
      badgeBg: 'linear-gradient(135deg, rgba(201, 146, 42, 0.22), rgba(242, 100, 34, 0.2))',
      badgeBorder: 'rgba(201, 146, 42, 0.4)',
      badgeGlow: 'rgba(201, 146, 42, 0.2)',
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

  const isCompact = Boolean(current.compact);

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
        if (e.target === e.currentTarget) closeCurrent(false);
      }}
    >
      <div
        style={{
          background: 'linear-gradient(180deg, #0f172a 0%, #090d16 100%)',
          border: '1px solid rgba(255, 255, 255, 0.12)',
          borderRadius: isCompact ? '18px' : '24px',
          width: '100%',
          maxWidth: isCompact ? '330px' : '440px',
          padding: isCompact ? '20px 22px' : '28px',
          boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.85), 0 0 30px rgba(242, 100, 34, 0.15)',
          position: 'relative',
          color: '#fff',
          fontFamily: "'Futura', 'Futura PT', 'Jost', 'Outfit', 'Inter', system-ui, sans-serif",
        }}
      >
        <button
          type="button"
          onClick={() => closeCurrent(false)}
          title="Close modal"
          style={{
            position: 'absolute',
            top: isCompact ? '14px' : '20px',
            right: isCompact ? '14px' : '20px',
            background: '#f26422',
            border: '2px solid #ffffff',
            color: '#ffffff',
            width: isCompact ? '28px' : '36px',
            height: isCompact ? '28px' : '36px',
            borderRadius: '50%',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            boxShadow: '0 4px 12px rgba(242,100,34,0.5)',
            zIndex: 10,
          }}
        >
          <X size={isCompact ? 14 : 18} strokeWidth={3} />
        </button>

        <div style={{ textAlign: 'center', marginBottom: isCompact ? '16px' : '22px' }}>
          <div
            style={{
              width: isCompact ? '46px' : '64px',
              height: isCompact ? '46px' : '64px',
              margin: isCompact ? '0 auto 12px' : '0 auto 16px',
              borderRadius: '50%',
              background: palette.badgeBg,
              border: `1px solid ${palette.badgeBorder}`,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              boxShadow: `0 0 20px ${palette.badgeGlow}`,
            }}
          >
            <Icon size={isCompact ? 22 : 30} color={palette.accent} />
          </div>

          <h3
            id="vyoma-dialog-title"
            style={{
              margin: '0 0 6px',
              fontSize: isCompact ? '1.1rem' : '1.35rem',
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
              fontSize: isCompact ? '0.86rem' : '0.92rem',
              color: '#94a3b8',
              lineHeight: '1.5',
              wordBreak: 'break-word',
              whiteSpace: 'pre-line',
            }}
          >
            {current.message}
          </p>
        </div>

        <div style={{ display: 'flex', justifyContent: 'center', gap: '12px', marginTop: isCompact ? '16px' : '24px' }}>
          {current.mode === 'confirm' && (
            <button
              type="button"
              autoFocus
              onClick={() => closeCurrent(false)}
              style={{
                flex: 1,
                background: 'rgba(255, 255, 255, 0.06)',
                color: '#cbd5e1',
                border: '1px solid rgba(255, 255, 255, 0.12)',
                padding: isCompact ? '10px 16px' : '12px 18px',
                borderRadius: '12px',
                fontWeight: 600,
                fontSize: isCompact ? '0.88rem' : '0.95rem',
                cursor: 'pointer',
              }}
            >
              {current.cancelLabel}
            </button>
          )}
          <button
            type="button"
            autoFocus={current.mode === 'alert'}
            onClick={() => closeCurrent(true)}
            style={{
              flex: 1,
              minWidth: '120px',
              width: '100%',
              background: 'linear-gradient(135deg, #f26422, #ea580c)',
              color: '#fff',
              border: 'none',
              padding: isCompact ? '10px 16px' : '12px 18px',
              borderRadius: '12px',
              fontWeight: 800,
              fontSize: isCompact ? '0.88rem' : '0.95rem',
              cursor: 'pointer',
              boxShadow: '0 6px 18px rgba(242, 100, 34, 0.35)',
            }}
          >
            {current.confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
