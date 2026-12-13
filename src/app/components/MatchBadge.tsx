"use client";

import { useEffect, useState } from 'react';
import { MATCH_DISPLAY_MIN } from '@/lib/match-score-shared';

// One request per tab for every badge on the page, refreshed after a few minutes
const TTL_MS = 5 * 60 * 1000;
let request: Promise<Record<string, number>> | null = null;
let fetchedAt = 0;

function loadScores(): Promise<Record<string, number>> {
  if (!request || Date.now() - fetchedAt > TTL_MS) {
    fetchedAt = Date.now();
    request = fetch('/api/match-scores', { cache: 'no-store' })
      .then(r => (r.ok ? r.json() : { scores: {} }))
      .then(d => d?.scores || {})
      .catch(() => ({}));
  }
  return request;
}

/** Forget the scores (on logout), so the next user never sees them. */
export function clearMatchScores() {
  request = null;
  fetchedAt = 0;
}

/**
 * The user's real match with a course ("87% Match"), or nothing for guests, users without
 * history and weak matches.
 */
export default function MatchBadge({ courseId, style }: { courseId: string; style?: React.CSSProperties }) {
  const [pct, setPct] = useState<number | null>(null);

  useEffect(() => {
    let alive = true;
    loadScores().then(scores => {
      if (alive) setPct(typeof scores[courseId] === 'number' ? scores[courseId] : null);
    });
    return () => { alive = false; };
  }, [courseId]);

  if (pct === null || pct < MATCH_DISPLAY_MIN) return null;
  return (
    <span title="Based on what you have watched, liked and saved" style={{ color: '#46d369', fontWeight: 600, ...style }}>
      {pct}% Match
    </span>
  );
}
