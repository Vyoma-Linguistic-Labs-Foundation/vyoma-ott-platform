"use client";

import { useState } from 'react';
import { Bookmark, BookmarkCheck } from 'lucide-react';
import { toggleWatchlist } from '@/app/actions/ott';
import { loginUrlForAction } from '@/lib/pending-action';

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
      onClick={handleToggle}
      disabled={isPending}
      aria-pressed={isInWatchlist}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: '10px',
        padding: '12px 25px',
        background: isInWatchlist ? 'rgba(70, 211, 105, 0.15)' : 'rgba(255, 255, 255, 0.08)',
        border: `1px solid ${isInWatchlist ? 'rgba(70, 211, 105, 0.5)' : 'rgba(255, 255, 255, 0.15)'}`,
        borderRadius: '30px',
        color: isInWatchlist ? '#46d369' : '#fff',
        fontWeight: 800,
        fontSize: '0.95rem',
        cursor: 'pointer',
        transition: 'all 0.25s cubic-bezier(0.4, 0, 0.2, 1)',
        backdropFilter: 'blur(10px)',
        boxShadow: '0 4px 15px rgba(0,0,0,0.2)'
      }}
      onMouseEnter={(e) => {
        if (!isPending) {
          e.currentTarget.style.transform = 'translateY(-2px)';
          e.currentTarget.style.background = isInWatchlist ? 'rgba(70, 211, 105, 0.25)' : 'rgba(255, 255, 255, 0.15)';
        }
      }}
      onMouseLeave={(e) => {
        e.currentTarget.style.transform = 'translateY(0)';
        e.currentTarget.style.background = isInWatchlist ? 'rgba(70, 211, 105, 0.15)' : 'rgba(255, 255, 255, 0.08)';
      }}
    >
      {isInWatchlist ? <BookmarkCheck size={18} aria-hidden="true" /> : <Bookmark size={18} aria-hidden="true" />}
      {isInWatchlist ? 'Saved' : 'Save'}
    </button>
  );
}
