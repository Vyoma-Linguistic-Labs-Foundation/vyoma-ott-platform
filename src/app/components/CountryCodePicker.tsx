"use client";

import { useEffect, useId, useRef, useState } from 'react';
import { COUNTRY_DIAL_CODES } from '@/lib/country-codes';
import { COUNTRY_FLAGS } from '@/lib/country-flags';
import styles from './CountryCodePicker.module.css';

function Flag({ iso }: { iso: string }) {
  const F = COUNTRY_FLAGS[iso];
  return F ? <F className={styles.flag} aria-hidden="true" /> : <span className={styles.flag} aria-hidden="true" />;
}

/**
 * Country calling-code picker: closed it shows "[flag] +91", open it lists "[flag] +91 - India".
 * Keyboard: Enter/Space/↓ opens, ↑/↓ move, Home/End, type a letter to jump, Enter selects, Esc closes.
 */
export default function CountryCodePicker({
  value,
  onChange,
  invalid,
  buttonStyle,
}: {
  value: string; // ISO code, e.g. "IN"
  onChange: (iso: string) => void;
  invalid?: boolean;
  /** Match the surrounding form's inputs (height, background, border) */
  buttonStyle?: React.CSSProperties;
}) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const wrapRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const typed = useRef({ text: '', at: 0 });
  const listId = useId();

  const selected = COUNTRY_DIAL_CODES.find(c => c.iso === value) || COUNTRY_DIAL_CODES[0];
  const selectedIndex = Math.max(0, COUNTRY_DIAL_CODES.findIndex(c => c.iso === selected.iso));

  // Close on outside click
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => { if (!wrapRef.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [open]);

  // Keep the highlighted option in view
  useEffect(() => {
    if (!open) return;
    listRef.current?.querySelector<HTMLElement>(`[data-index="${active}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [open, active]);

  function openList() {
    setActive(selectedIndex);
    setOpen(true);
    requestAnimationFrame(() => listRef.current?.focus());
  }
  function choose(i: number) {
    onChange(COUNTRY_DIAL_CODES[i].iso);
    setOpen(false);
    buttonRef.current?.focus();
  }
  function jumpTo(letter: string) {
    const now = Date.now();
    typed.current = { text: now - typed.current.at < 700 ? typed.current.text + letter : letter, at: now };
    const q = typed.current.text.toLowerCase();
    const i = COUNTRY_DIAL_CODES.findIndex(c => c.name.toLowerCase().startsWith(q));
    if (i >= 0) setActive(i);
  }

  function onListKey(e: React.KeyboardEvent) {
    const last = COUNTRY_DIAL_CODES.length - 1;
    if (e.key === 'ArrowDown') { e.preventDefault(); setActive(a => Math.min(a + 1, last)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive(a => Math.max(a - 1, 0)); }
    else if (e.key === 'Home') { e.preventDefault(); setActive(0); }
    else if (e.key === 'End') { e.preventDefault(); setActive(last); }
    else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); choose(active); }
    else if (e.key === 'Escape' || e.key === 'Tab') { setOpen(false); if (e.key === 'Escape') buttonRef.current?.focus(); }
    else if (e.key.length === 1 && /[a-z]/i.test(e.key)) jumpTo(e.key);
  }

  return (
    <div ref={wrapRef} className={styles.wrap}>
      <button
        ref={buttonRef}
        type="button"
        className={`${styles.button} ${invalid ? styles.invalid : ''}`}
        style={buttonStyle}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        aria-label={`Country code: ${selected.name} ${selected.dial}`}
        onClick={() => (open ? setOpen(false) : openList())}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); openList(); }
        }}
      >
        <Flag iso={selected.iso} />
        <span className={styles.dial}>{selected.dial}</span>
        <svg className={`${styles.chevron} ${open ? styles.chevronOpen : ''}`} width="12" height="8" viewBox="0 0 12 8" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M1 1.5 6 6.5 11 1.5" /></svg>
      </button>

      {open && (
        <ul
          ref={listRef}
          id={listId}
          role="listbox"
          tabIndex={-1}
          aria-label="Country code"
          aria-activedescendant={`${listId}-opt-${active}`}
          className={styles.list}
          onKeyDown={onListKey}
        >
          {COUNTRY_DIAL_CODES.map((c, i) => (
            <li
              key={c.iso}
              id={`${listId}-opt-${i}`}
              data-index={i}
              role="option"
              aria-selected={c.iso === selected.iso}
              className={`${styles.option} ${i === active ? styles.active : ''} ${c.iso === selected.iso ? styles.selected : ''}`}
              onMouseEnter={() => setActive(i)}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => choose(i)}
            >
              <Flag iso={c.iso} />
              <span className={styles.optionText}>{c.dial} - {c.name}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
