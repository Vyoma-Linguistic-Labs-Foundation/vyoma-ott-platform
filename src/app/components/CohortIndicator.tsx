"use client";

import { useEffect, useState } from 'react';
import { Users } from 'lucide-react';

interface ActiveUser {
  name: string;
  avatarUrl: string;
}

const COLORS = ['#f26422', '#d97706', '#16a34a', '#0891b2', '#7c3aed', '#db2777'];
const colorFor = (name: string) => COLORS[Math.abs([...name].reduce((h, c) => c.charCodeAt(0) + ((h << 5) - h), 0)) % COLORS.length];

/**
 * "N others are watching this now": shown only when other learners really are on this lesson
 * (the count includes you, so it appears from 2). Polls every 15 s.
 */
export default function CohortIndicator({ episodeId }: { episodeId: string }) {
  const [count, setCount] = useState(1);
  const [users, setUsers] = useState<ActiveUser[]>([]);

  useEffect(() => {
    if (!episodeId) return;
    let alive = true;
    const load = async () => {
      try {
        const res = await fetch(`/api/cohort?episodeId=${encodeURIComponent(episodeId)}`);
        if (!res.ok) return;
        const data = await res.json();
        if (alive && data.success) { setCount(data.count); setUsers(data.users || []); }
      } catch { /* offline */ }
    };
    load();
    const id = setInterval(load, 15000);
    return () => { alive = false; clearInterval(id); };
  }, [episodeId]);

  const others = count - 1;
  if (others < 1) return null;

  return (
    <div
      role="status"
      style={{
        display: 'flex', alignItems: 'center', gap: 10, padding: '10px 14px', marginBottom: 14,
        borderRadius: 12, background: 'rgba(22,163,74,0.08)', border: '1px solid rgba(22,163,74,0.25)',
        color: '#d1fae5', fontSize: '0.86rem',
      }}
    >
      <div style={{ display: 'flex' }} aria-hidden="true">
        {users.slice(0, 3).map((u, i) => (
          <span
            key={`${u.name}-${i}`}
            style={{
              width: 26, height: 26, borderRadius: '50%', marginLeft: i ? -8 : 0, border: '2px solid #0b1120',
              background: u.avatarUrl ? `center/cover url('${u.avatarUrl}')` : colorFor(u.name),
              color: '#fff', fontSize: '0.72rem', fontWeight: 700, display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
            }}
          >
            {u.avatarUrl ? '' : u.name.slice(0, 1).toUpperCase()}
          </span>
        ))}
        {users.length === 0 && <Users size={18} color="#86efac" />}
      </div>
      <span>
        <strong style={{ color: '#86efac' }}>{others}</strong> {others === 1 ? 'other person is' : 'others are'} watching this now
      </span>
    </div>
  );
}
