import type { CSSProperties } from 'react';

/** Shared look for the admin Email and Campaigns pages (plain style objects, usable on server and client). */

export const ui = {
  page: { maxWidth: '1100px', margin: '0 auto', padding: '20px' } as CSSProperties,
  h1: { fontSize: '1.8rem', fontWeight: 900, color: '#fff', margin: 0 } as CSSProperties,
  intro: { color: '#888', marginTop: '6px', fontSize: '0.9rem', lineHeight: 1.5, maxWidth: '760px' } as CSSProperties,
  h2: { fontSize: '1.2rem', fontWeight: 800, color: '#fff', margin: '0 0 4px 0' } as CSSProperties,
  sectionIntro: { fontSize: '0.82rem', color: '#777', margin: '0 0 18px 0', lineHeight: 1.5 } as CSSProperties,
  section: { marginTop: '36px' } as CSSProperties,
  card: { background: '#0a0a0c', border: '1px solid #1c1c24', padding: '24px', borderRadius: '16px' } as CSSProperties,
  label: { display: 'flex', flexDirection: 'column', gap: '6px', fontSize: '0.78rem', color: '#aaa', fontWeight: 700 } as CSSProperties,
  hint: { fontSize: '0.72rem', color: '#666', fontWeight: 400, lineHeight: 1.4 } as CSSProperties,
  input: { width: '100%', background: '#000', border: '1px solid #2a2a33', color: '#fff', padding: '11px 14px', borderRadius: '8px', outline: 'none', fontSize: '0.9rem', fontFamily: 'inherit' } as CSSProperties,
  primaryBtn: { padding: '12px 20px', background: 'var(--primary, #f26422)', color: '#fff', border: 'none', borderRadius: '8px', fontWeight: 800, cursor: 'pointer', fontSize: '0.88rem' } as CSSProperties,
  secondaryBtn: { padding: '12px 20px', background: 'rgba(255,255,255,0.05)', color: '#ddd', border: '1px solid rgba(255,255,255,0.12)', borderRadius: '8px', fontWeight: 700, cursor: 'pointer', fontSize: '0.85rem' } as CSSProperties,
  details: { background: '#0a0a0c', border: '1px solid #1c1c24', borderRadius: '16px', marginTop: '14px' } as CSSProperties,
  summary: { cursor: 'pointer', padding: '18px 24px', fontWeight: 800, color: '#fff', fontSize: '0.95rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px' } as CSSProperties,
  detailsBody: { padding: '0 24px 24px 24px' } as CSSProperties,
};

export type Tone = 'ok' | 'warn' | 'off';

const TONES: Record<Tone, { color: string; bg: string; border: string }> = {
  ok: { color: '#46d369', bg: 'rgba(70,211,105,0.08)', border: 'rgba(70,211,105,0.3)' },
  warn: { color: '#ff6b6b', bg: 'rgba(255,107,107,0.08)', border: 'rgba(255,107,107,0.3)' },
  off: { color: '#aaa', bg: 'rgba(255,255,255,0.04)', border: 'rgba(255,255,255,0.12)' },
};

export function pill(tone: Tone): CSSProperties {
  const t = TONES[tone];
  return { display: 'inline-block', padding: '3px 10px', borderRadius: '999px', fontSize: '0.72rem', fontWeight: 800, color: t.color, background: t.bg, border: `1px solid ${t.border}`, whiteSpace: 'nowrap' };
}

export function message(ok: boolean): CSSProperties {
  const t = TONES[ok ? 'ok' : 'warn'];
  return { padding: '10px 14px', borderRadius: '8px', fontSize: '0.85rem', fontWeight: 600, color: t.color, background: t.bg, border: `1px solid ${t.border}` };
}
