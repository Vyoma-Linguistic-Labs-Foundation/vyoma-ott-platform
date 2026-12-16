"use client";

import { useEffect, useState } from 'react';
import { Bookmark, BookmarkCheck } from 'lucide-react';
import { getMyWatchlistIds, toggleWatchlist } from '@/app/actions/ott';
import { loginUrlForAction } from '@/lib/pending-action';

/**
 * Save / Saved on banners (the home page is cached for everyone, so the visitor's saved list is
 * loaded in the browser, once per page). Signed out: sign in, return, and the save completes.
 */
let myList: Promise<{ signedIn: boolean; ids: Set<string> }> | null = null;
function loadMyList() {
  if (!myList) {
    myList = getMyWatchlistIds()
      .then(r => ({ signedIn: r.signedIn, ids: new Set(r.ids) }))
      .catch(() => ({ signedIn: false, ids: new Set<string>() }));
  }
  return myList;
}

export default function BannerSaveButton({ courseId, compact = false }: { courseId: string; compact?: boolean }) {
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let alive = true;
    const sync = () => loadMyList().then(l => { if (alive) setSaved(l.ids.has(courseId)); });
    sync();
    const onChange = () => { myList = null; sync(); };
    window.addEventListener('vyoma:mylist-changed', onChange);
    return () => { alive = false; window.removeEventListener('vyoma:mylist-changed', onChange); };
  }, [courseId]);

  async function onClick(e: React.MouseEvent) {
    e.preventDefault();
    e.stopPropagation();
    if (busy) return;
    const list = await loadMyList();
    if (!list.signedIn) {
      window.location.assign(loginUrlForAction(window.location.pathname + window.location.search, { type: 'save', courseId }));
      return;
    }
    setBusy(true);
    setSaved(s => !s);
    const res = await toggleWatchlist(courseId).catch(() => null);
    if (res && res.success) {
      const isAdded = Boolean(res.isAdded);
      setSaved(isAdded);
      if (isAdded) list.ids.add(courseId); else list.ids.delete(courseId);
    } else if (res && res.message === 'Authentication required') {
      window.location.assign(loginUrlForAction(window.location.pathname + window.location.search, { type: 'save', courseId }));
      return;
    } else {
      setSaved(s => !s);
    }
    setBusy(false);
  }

  const size = compact ? 16 : 20;
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={busy}
      aria-pressed={saved}
      aria-label={saved ? 'Saved to My List. Remove' : 'Save to My List'}
      title={saved ? 'Saved to My List' : 'Save to My List'}
      className="banner-save-btn"
      style={{
        display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 8,
        minHeight: compact ? 40 : 48, padding: compact ? '0 14px' : '0 22px',
        borderRadius: 6, cursor: busy ? 'progress' : 'pointer',
        background: saved ? 'rgba(34,197,94,0.18)' : 'rgba(109,109,110,0.7)',
        border: saved ? '1px solid rgba(34,197,94,0.6)' : '1px solid transparent',
        color: saved ? '#86efac' : '#fff',
        fontWeight: 600, fontSize: compact ? '0.9rem' : '1.05rem', fontFamily: 'inherit',
        backdropFilter: 'blur(6px)', transition: 'background 0.2s, border-color 0.2s',
      }}
    >
      {saved ? <BookmarkCheck size={size} aria-hidden="true" /> : <Bookmark size={size} aria-hidden="true" />}
      {saved ? 'Saved' : 'Save'}
    </button>
  );
}
