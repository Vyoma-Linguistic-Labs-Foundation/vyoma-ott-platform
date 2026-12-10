'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { ChevronDown, ShoppingBag } from 'lucide-react';
import { FINANCE_MENU_ITEMS } from './finance-nav';

export default function FinanceQuickMenu() {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onOutsideClick = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onOutsideClick);
    window.addEventListener('keydown', onEscape);
    return () => {
      document.removeEventListener('mousedown', onOutsideClick);
      window.removeEventListener('keydown', onEscape);
    };
  }, [open]);

  return (
    <div ref={containerRef} style={{ position: 'relative', display: 'inline-block' }}>
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: '8px',
          background: 'rgba(242,100,34,0.12)',
          border: '1px solid rgba(242,100,34,0.35)',
          color: '#f26422',
          padding: '10px 16px',
          borderRadius: '8px',
          fontWeight: 'bold',
          fontSize: '0.9rem',
          cursor: 'pointer',
          transition: 'all 0.2s',
        }}
      >
        <span
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            width: '24px',
            height: '24px',
            borderRadius: '6px',
            background: 'linear-gradient(135deg, #f97316 0%, #ea580c 100%)',
            boxShadow: '0 2px 6px rgba(249,115,22,0.4)',
            color: '#fff',
          }}
        >
          <ShoppingBag size={13} strokeWidth={2.4} />
        </span>
        <span>Finance</span>
        <ChevronDown
          size={15}
          style={{
            transform: open ? 'rotate(180deg)' : 'rotate(0deg)',
            transition: 'transform 0.2s ease',
          }}
        />
      </button>

      {open && (
        <div
          style={{
            position: 'absolute',
            top: 'calc(100% + 8px)',
            left: 0,
            width: 'min(340px, calc(100vw - 32px))',
            background: 'linear-gradient(160deg, #0f172a 0%, #070b15 100%)',
            border: '1px solid rgba(242, 100, 34, 0.3)',
            borderRadius: '14px',
            boxShadow: '0 22px 50px rgba(0, 0, 0, 0.72)',
            padding: '8px',
            zIndex: 80,
            display: 'flex',
            flexDirection: 'column',
            gap: '4px',
          }}
        >
          <div
            style={{
              fontSize: '0.68rem',
              fontWeight: 800,
              color: '#94a3b8',
              textTransform: 'uppercase',
              letterSpacing: '0.8px',
              padding: '6px 10px 4px',
            }}
          >
            Finance Reports &amp; Billing
          </div>
          {FINANCE_MENU_ITEMS.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => setOpen(false)}
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: '2px',
                padding: '9px 12px',
                borderRadius: '8px',
                textDecoration: 'none',
                background: 'rgba(255,255,255,0.02)',
                border: '1px solid rgba(255,255,255,0.04)',
              }}
            >
              <span style={{ fontSize: '0.84rem', fontWeight: 700, color: '#fff' }}>
                {item.label}
              </span>
              <span style={{ fontSize: '0.72rem', color: '#94a3b8' }}>
                {item.description}
              </span>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
