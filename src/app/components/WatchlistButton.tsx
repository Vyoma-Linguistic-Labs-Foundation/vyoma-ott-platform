"use client";

import { useState } from 'react';
import { Bookmark, BookmarkCheck } from 'lucide-react';
import { toggleWatchlist } from '@/app/actions/ott';
import { loginUrlForAction } from '@/lib/pending-action';
import ui from './watch-ui.module.css';

interface WatchlistButtonProps {
  courseId: string;
  initialStatus: boolean;
}

export default function WatchlistButton({ courseId, initialStatus }: WatchlistButtonProps) {
  const [isInWatchlist, setIsInWatchlist] = useState(initialStatus);
  const [isPending, setIsPending] = useState(false);

  // A save completed after sign-in refreshes the page with the new status
  const [lastInitial, setLastInitial] = useState(initialStatus);
  if (lastInitial !== initialStatus) {
    setLastInitial(initialStatus);
    setIsInWatchlist(initialStatus);
  }

  async function handleToggle() {
    if (isPending) return;
    setIsPending(true);
    
    // Optimistic UI Update
    setIsInWatchlist(prev => !prev);

    try {
      const res = await toggleWatchlist(courseId);
      if (res && !res.success && res.message === 'Authentication required') {
        // Signed out: sign in, come back here, and the save is finished automatically
        window.location.assign(loginUrlForAction(window.location.pathname + window.location.search, { type: 'save', courseId }));
        return;
      }
      if (res && res.success) {
        setIsInWatchlist(res.isAdded || false);
      } else {
        // Revert on fail
        setIsInWatchlist(prev => !prev);
      }
    } catch (e) {
      setIsInWatchlist(prev => !prev);
    } finally {
      setIsPending(false);
    }
  }

  return (
    <button
      type="button"
      onClick={handleToggle}
      disabled={isPending}
      aria-pressed={isInWatchlist}
      className={ui.btn}
      style={isInWatchlist ? { color: '#86efac', borderColor: 'rgba(34,197,94,0.5)', background: 'rgba(34,197,94,0.12)' } : undefined}
    >
      {isInWatchlist ? <BookmarkCheck size={18} aria-hidden="true" /> : <Bookmark size={18} aria-hidden="true" />}
      {isInWatchlist ? 'Saved' : 'Save'}
    </button>
  );
}
