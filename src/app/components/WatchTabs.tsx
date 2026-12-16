"use client";

import { useEffect, useRef, useState } from 'react';
import ui from './watch-ui.module.css';

export interface WatchTab { id: string; label: string; content: React.ReactNode }

/**
 * Episodes / About / Reviews under the player. Opens the tab named in the address (#reviews,
 * #episodes, #about) so links like "More Info" and review sign-in returns land in the right place.
 */
export default function WatchTabs({ tabs, defaultTab }: { tabs: WatchTab[]; defaultTab?: string }) {
  const visible = tabs.filter(t => t.content);
  const [active, setActive] = useState(defaultTab && visible.some(t => t.id === defaultTab) ? defaultTab : visible[0]?.id);
  const listRef = useRef<HTMLDivElement>(null);
  const ids = visible.map(t => t.id).join(',');

  useEffect(() => {
    const known = ids.split(',');
    const fromHash = () => {
      const id = window.location.hash.slice(1);
      if (known.includes(id)) setActive(id);
    };
    fromHash();
    window.addEventListener('hashchange', fromHash);
    return () => window.removeEventListener('hashchange', fromHash);
  }, [ids]);

  if (visible.length === 0) return null;

  function onKey(e: React.KeyboardEvent) {
    const i = visible.findIndex(t => t.id === active);
    const next = e.key === 'ArrowRight' ? (i + 1) % visible.length : e.key === 'ArrowLeft' ? (i - 1 + visible.length) % visible.length : -1;
    if (next < 0) return;
    e.preventDefault();
    setActive(visible[next].id);
    (listRef.current?.children[next] as HTMLElement | undefined)?.focus();
  }

  return (
    <div style={{ marginTop: 28 }}>
      <div ref={listRef} className={ui.tabs} role="tablist" aria-label="Course sections" onKeyDown={onKey} style={{ maxWidth: 480 }}>
        {visible.map(t => (
          <button
            key={t.id}
            id={`tab-${t.id}`}
            type="button"
            role="tab"
            className={ui.tab}
            aria-selected={active === t.id}
            aria-controls={`panel-${t.id}`}
            tabIndex={active === t.id ? 0 : -1}
            onClick={() => { setActive(t.id); history.replaceState(null, '', `#${t.id}`); }}
          >
            {t.label}
          </button>
        ))}
      </div>
      {visible.map(t => (
        <div
          key={t.id}
          id={`panel-${t.id}`}
          role="tabpanel"
          aria-labelledby={`tab-${t.id}`}
          hidden={active !== t.id}
          style={{ paddingTop: 22 }}
        >
          {t.content}
        </div>
      ))}
    </div>
  );
}
