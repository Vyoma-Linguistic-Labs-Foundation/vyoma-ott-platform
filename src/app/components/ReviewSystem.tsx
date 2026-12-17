"use client";

import { useRef, useState } from 'react';
import ui from './watch-ui.module.css';

type Review = { comment: string; rating: number; createdAt: string | Date; user?: { name?: string | null } | null };

function Stars({ value, size = 14 }: { value: number; size?: number }) {
  return (
    <span className={ui.stars} aria-label={`${value} out of 5`}>
      {[1, 2, 3, 4, 5].map(i => (
        <span key={i} aria-hidden="true" style={{ color: i <= value ? '#c9922a' : '#4b5563', fontSize: size }}>{i <= value ? '★' : '☆'}</span>
      ))}
    </span>
  );
}

const signInHref = () =>
  typeof window === 'undefined' ? '/login' : `/login?redirect=${encodeURIComponent(window.location.pathname + window.location.search + '#reviews')}`;

/** Reviews for a course: write one (sent for approval; signed-in only) and read approved ones. */
export default function ReviewSystem({ courseId, reviews, signedIn = true }: { courseId: string; reviews: Review[]; signedIn?: boolean }) {
  const [comment, setComment] = useState('');
  const [rating, setRating] = useState(5);
  const [list, setList] = useState<Review[]>(reviews);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const boxRef = useRef<HTMLTextAreaElement>(null);

  async function submit() {
    setError(null);
    if (!comment.trim()) { setError('Write a few words about the course first.'); boxRef.current?.focus(); return; }
    setBusy(true);
    try {
      const res = await fetch('/api/reviews', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ courseId, comment: comment.trim(), rating }),
      });
      if (res.status === 401) {
        window.location.assign(`/login?redirect=${encodeURIComponent(window.location.pathname + window.location.search + '#reviews')}`);
        return;
      }
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.success) { setError(data?.error || 'Could not post your review. Please try again.'); return; }
      setList([{ comment: comment.trim(), rating, createdAt: new Date(), user: { name: 'You' } }, ...list]);
      setComment('');
      setSent(true);
    } catch {
      setError('Could not post your review. Check your connection and try again.');
    } finally {
      setBusy(false);
    }
  }

  const average = list.length ? list.reduce((s, r) => s + (r.rating || 0), 0) / list.length : 0;

  return (
    <section id="reviews" aria-labelledby="reviews-title" style={{ scrollMarginTop: 90 }}>
      <div className={ui.row} style={{ justifyContent: 'space-between', marginBottom: 14 }}>
        <h2 id="reviews-title" className={ui.panelTitle} style={{ fontSize: 'var(--fs-section)' }}>Reviews{list.length ? ` (${list.length})` : ''}</h2>
        {list.length > 0 && (
          <span className={ui.row} style={{ gap: 6, color: '#d1d5db', fontSize: '0.9rem' }}>
            <Stars value={Math.round(average)} /> {average.toFixed(1)}
          </span>
        )}
      </div>

      {signedIn ? (
      <div className={ui.panel} style={{ marginBottom: 18 }}>
        <div className={ui.row} style={{ justifyContent: 'space-between', marginBottom: 8 }}>
          <span style={{ fontWeight: 600, color: '#e5e7eb', fontSize: '0.92rem' }}>Your rating</span>
          <span className={ui.stars} role="radiogroup" aria-label="Your rating">
            {[1, 2, 3, 4, 5].map(i => (
              <button
                key={i}
                type="button"
                role="radio"
                aria-checked={rating === i}
                aria-label={`${i} star${i > 1 ? 's' : ''}`}
                className={`${ui.star} ${i <= rating ? ui.starOn : ''}`}
                onClick={() => setRating(i)}
              >
                <span aria-hidden="true" style={{ fontSize: '1.4rem', opacity: i <= rating ? 1 : 0.3 }}>⭐</span>
              </button>
            ))}
          </span>
        </div>
        <textarea
          ref={boxRef}
          className={ui.textarea}
          style={{ minHeight: 90 }}
          value={comment}
          onChange={e => { setComment(e.target.value); setError(null); setSent(false); }}
          placeholder="What did you like? What could be better?"
          aria-label="Your review"
          aria-invalid={Boolean(error)}
        />
        {error && <p className={`${ui.hint} ${ui.statusErr}`} role="alert" style={{ marginTop: 8 }}>{error}</p>}
        <div className={ui.row} style={{ justifyContent: 'space-between', marginTop: 10 }}>
          <span className={`${ui.status} ${sent ? ui.statusOk : ''}`}>
            {sent ? '✓ Thanks! Your review will appear once approved.' : 'Reviews are checked before they appear.'}
          </span>
          <button type="button" className={`${ui.btn} ${ui.btnPrimary}`} onClick={submit} disabled={busy}>
            {busy ? 'Posting…' : 'Post review'}
          </button>
        </div>
      </div>
      ) : (
        <div className={ui.panel} style={{ marginBottom: 18, textAlign: 'center' }}>
          <p style={{ margin: '0 0 12px', color: '#d1d5db' }}>Sign in to rate this course and write a review.</p>
          <a className={`${ui.btn} ${ui.btnPrimary}`} href={signInHref()}>Sign in to write a review</a>
        </div>
      )}

      {list.length === 0 ? (
        <p className={ui.empty}>No reviews yet. Be the first to review this course.</p>
      ) : (
        <div>
          {list.map((r, i) => (
            <article key={i} className={ui.review}>
              <div className={ui.reviewHead}>
                <strong style={{ color: '#f3f4f6', fontSize: '0.92rem' }}>{r.user?.name || 'Learner'}</strong>
                <Stars value={r.rating} />
              </div>
              <p style={{ margin: 0, color: '#d1d5db', fontSize: 'var(--fs-body)', lineHeight: 1.6 }}>{r.comment}</p>
              <time style={{ display: 'block', marginTop: 6, fontSize: '0.75rem', color: '#6b7280' }} dateTime={new Date(r.createdAt).toISOString()}>
                {new Date(r.createdAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
              </time>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
