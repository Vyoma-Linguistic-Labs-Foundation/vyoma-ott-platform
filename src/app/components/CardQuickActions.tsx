"use client";

import { useEffect, useState } from 'react';
import { toggleWatchlist, rateCourse } from '@/app/actions/ott';
import { RATING } from '@/lib/ratings';
import { loginUrlForAction, type PendingAction } from '@/lib/pending-action';
import { loadMyLibrary, onLibraryChanged, setInLibrary } from './my-library-client';

/**
 * Save (+) and Like buttons on a course card. They act right here (the card itself still opens
 * the course), and send signed-out visitors to sign in, then finish the action on return.
 */
export default function CardQuickActions({ courseId, title }: { courseId: string; title: string }) {
  const [saved, setSaved] = useState(false);
  const [liked, setLiked] = useState(false);
  const [likeBlocked, setLikeBlocked] = useState(false); // course needs a plan this learner doesn't have
  const [busy, setBusy] = useState<'save' | 'like' | null>(null);

  useEffect(() => {
    let alive = true;
    const sync = () => loadMyLibrary().then(l => { if (alive) { setSaved(l.saved.has(courseId)); setLiked(l.liked.has(courseId)); } });
    sync();
    const off = onLibraryChanged(sync);
    return () => { alive = false; off(); };
  }, [courseId]);

  function stop(e: React.MouseEvent | React.KeyboardEvent) {
    e.preventDefault();
    e.stopPropagation();
  }
  function signIn(action: PendingAction) {
    window.location.assign(loginUrlForAction(window.location.pathname + window.location.search, action));
  }

  async function onSave(e: React.MouseEvent) {
    stop(e);
    if (busy) return;
    const lib = await loadMyLibrary();
    if (!lib.signedIn) return signIn({ type: 'save', courseId });
    setBusy('save');
    setSaved(s => !s);
    const res = await toggleWatchlist(courseId).catch(() => null);
    if (res && res.success) await setInLibrary('saved', courseId, Boolean(res.isAdded));
    else if (res && res.message === 'Authentication required') return signIn({ type: 'save', courseId });
    else setSaved(s => !s);
    setBusy(null);
  }

  async function onLike(e: React.MouseEvent) {
    stop(e);
    if (busy) return;
    const lib = await loadMyLibrary();
    if (!lib.signedIn) return signIn({ type: 'rate', courseId, rating: RATING.LIKE });
    setBusy('like');
    setLiked(l => !l);
    const res = await rateCourse(courseId, RATING.LIKE).catch(() => null);
    if (res && res.success && 'rating' in res) await setInLibrary('liked', courseId, res.rating === RATING.LIKE || res.rating === RATING.LOVE);
    else if (res && res.message === 'Authentication required') return signIn({ type: 'rate', courseId, rating: RATING.LIKE });
    else { setLiked(l => !l); if (res && res.message === 'Plan required') setLikeBlocked(true); }
    setBusy(null);
  }

  return (
    <>
      <button
        type="button"
        className={`action-pill circle-btn card-action${saved ? ' is-on' : ''}`}
        onClick={onSave}
        onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') e.stopPropagation(); }}
        aria-pressed={saved}
        aria-label={saved ? `Remove ${title} from My List` : `Save ${title} to My List`}
        title={saved ? 'Saved to My List' : 'Save to My List'}
        disabled={busy === 'save'}
      >
        <span aria-hidden="true">{saved ? '✓' : '+'}</span>
      </button>
      <button
        type="button"
        className={`action-pill circle-btn card-action${liked ? ' is-on' : ''}`}
        onClick={onLike}
        onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') e.stopPropagation(); }}
        aria-pressed={liked}
        aria-label={likeBlocked ? `Rating ${title} needs its plan` : liked ? `Unlike ${title}` : `Like ${title}`}
        title={likeBlocked ? 'Get the plan for this title to rate it' : liked ? 'Liked' : 'Like'}
        disabled={busy === 'like'}
      >
        <span aria-hidden="true">👍</span>
      </button>
    </>
  );
}
