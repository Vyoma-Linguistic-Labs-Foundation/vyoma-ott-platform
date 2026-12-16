"use client";

import { useState } from 'react';
import { ThumbsUp, ThumbsDown, Heart } from 'lucide-react';
import { rateCourse } from '@/app/actions/ott';
import { RATING, nextRating, countsAsLike, type Rating } from '@/lib/ratings';
import { loginUrlForAction } from '@/lib/pending-action';

interface CourseRatingProps {
  courseId: string;
  initialRating: Rating | null; // 0 = not for me, 1 = like, 2 = love (Favorite)
  initialLikesCount: number;
}

/**
 * One rating per course: 👍 like, ❤️ love (adds it to Favorites) or 👎 not for me.
 * Clicking the selected one again clears it.
 */
export default function CourseRating({ courseId, initialRating, initialLikesCount }: CourseRatingProps) {
  const [rating, setRating] = useState<Rating | null>(initialRating);
  const [likesCount, setLikesCount] = useState(initialLikesCount);
  const [isPending, setIsPending] = useState(false);

  async function handleRate(clicked: Rating) {
    if (isPending) return;
    setIsPending(true);
    const prevRating = rating;
    const prevCount = likesCount;

    // Optimistic update
    const next = nextRating(prevRating, clicked);
    setRating(next);
    setLikesCount(c => c + (countsAsLike(next) ? 1 : 0) - (countsAsLike(prevRating) ? 1 : 0));

    try {
      const res = await rateCourse(courseId, clicked);
      if (res?.success && 'rating' in res) {
        setRating(res.rating as Rating | null);
        if (typeof res.likesCount === 'number') setLikesCount(res.likesCount);
      } else {
        setRating(prevRating);
        setLikesCount(prevCount);
        if (res?.message === 'Authentication required') window.location.assign(loginUrlForAction(window.location.pathname + window.location.search, { type: 'rate', courseId, rating: clicked }));
      }
    } catch {
      setRating(prevRating);
      setLikesCount(prevCount);
    } finally {
      setIsPending(false);
    }
  }

  const base: React.CSSProperties = {
    height: '44px',
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: '6px',
    cursor: isPending ? 'wait' : 'pointer',
    transition: 'background 0.15s, border-color 0.15s',
    fontFamily: 'inherit',
    color: '#fff',
    background: 'rgba(255, 255, 255, 0.06)',
    border: '1px solid rgba(255, 255, 255, 0.12)',
  };
  const on = (color: string, bg: string): React.CSSProperties => ({ background: bg, border: `1px solid ${color}`, color });
  const hover = {};

  const liked = rating === RATING.LIKE;
  const loved = rating === RATING.LOVE;
  const disliked = rating === RATING.DISLIKE;

  return (
    <div role="group" aria-label="Rate this course" style={{ display: 'inline-flex', gap: '8px', alignItems: 'center' }}>
      <button
        onClick={() => handleRate(RATING.LIKE)}
        disabled={isPending}
        aria-pressed={liked}
        title="I like this"
        aria-label={`Like (${likesCount} ${likesCount === 1 ? 'like' : 'likes'})`}
        style={{ ...base, padding: '0 16px', borderRadius: '20px', ...(liked ? on('#46d369', 'rgba(70, 211, 105, 0.2)') : {}) }}
        {...hover}
      >
        <ThumbsUp size={17} fill={liked ? 'currentColor' : 'none'} aria-hidden="true" />
        <span style={{ fontSize: '0.85rem', fontWeight: 600, color: liked || loved ? '#46d369' : '#d1d5db' }}>{likesCount}</span>
      </button>

      <button
        onClick={() => handleRate(RATING.LOVE)}
        disabled={isPending}
        aria-pressed={loved}
        title={loved ? 'In your Favorites (click to remove)' : 'Love it: add to Favorites'}
        style={{ ...base, padding: '0 16px', borderRadius: '20px', ...(loved ? on('#ff4d6d', 'rgba(255, 77, 109, 0.18)') : {}) }}
        {...hover}
      >
        <Heart size={17} fill={loved ? 'currentColor' : 'none'} aria-hidden="true" />
        <span style={{ fontSize: '0.9rem', fontWeight: 600 }}>{loved ? 'Favorited' : 'Favorite'}</span>
      </button>

      <button
        onClick={() => handleRate(RATING.DISLIKE)}
        disabled={isPending}
        aria-pressed={disliked}
        title="Not for me"
        aria-label="Not for me"
        style={{ ...base, width: '44px', borderRadius: '50%', ...(disliked ? on('#ff4d4f', 'rgba(255, 77, 79, 0.2)') : {}) }}
        {...hover}
      >
        <ThumbsDown size={17} fill={disliked ? 'currentColor' : 'none'} aria-hidden="true" />
      </button>
    </div>
  );
}
