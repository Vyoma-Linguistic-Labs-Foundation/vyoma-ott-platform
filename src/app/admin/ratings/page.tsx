import Link from 'next/link';
import prisma from '@/lib/prisma';
import { requireStaff } from '@/lib/auth';
import { RATING } from '@/lib/ratings';
import { ui, pill } from '../components/adminUi';
import EmojiIcon from '@/app/components/EmojiIcon';

export const dynamic = 'force-dynamic';

type Row = { id: string; title: string; contentType: string | null; loves: number; likes: number; dislikes: number };

/** How learners rate each course (❤️ / 👍 / 👎), for the content team. */
export default async function RatingsReportPage() {
  await requireStaff('content');

  const [grouped, courses] = await Promise.all([
    prisma.courseLike.groupBy({ by: ['courseId', 'rating'], _count: { _all: true } }),
    prisma.course.findMany({ select: { id: true, title: true, contentType: true } }),
  ]);
  const byId = new Map<string, Row>(courses.map(c => [c.id, { ...c, loves: 0, likes: 0, dislikes: 0 }]));
  for (const g of grouped) {
    const row = byId.get(g.courseId);
    if (!row) continue;
    if (g.rating === RATING.LOVE) row.loves += g._count._all;
    else if (g.rating === RATING.LIKE) row.likes += g._count._all;
    else if (g.rating === RATING.DISLIKE) row.dislikes += g._count._all;
  }
  const rated = [...byId.values()].filter(r => r.loves + r.likes + r.dislikes > 0);
  const totals = rated.reduce((t, r) => ({ loves: t.loves + r.loves, likes: t.likes + r.likes, dislikes: t.dislikes + r.dislikes }), { loves: 0, likes: 0, dislikes: 0 });

  const mostLoved = [...rated].sort((a, b) => b.loves - a.loves || b.likes - a.likes).slice(0, 25);
  const mostDisliked = rated.filter(r => r.dislikes > 0)
    .sort((a, b) => b.dislikes / (b.loves + b.likes + b.dislikes) - a.dislikes / (a.loves + a.likes + a.dislikes) || b.dislikes - a.dislikes)
    .slice(0, 25);

  const th: React.CSSProperties = { textAlign: 'left', padding: '10px 12px', color: '#888', fontSize: '0.75rem', fontWeight: 800, borderBottom: '1px solid #1c1c24' };
  const td: React.CSSProperties = { padding: '10px 12px', borderBottom: '1px solid #15151b', fontSize: '0.86rem', color: '#ddd' };
  const table = (rows: Row[], empty: string) => rows.length === 0 ? (
    <p style={ui.hint}>{empty}</p>
  ) : (
    <div style={{ width: '100%', overflowX: 'auto' }}>
    <table style={{ width: '100%', minWidth: '540px', borderCollapse: 'collapse' }}>
      <thead>
        <tr><th style={th}>Course</th><th style={th}>Type</th><th style={th}><EmojiIcon char="❤" /> Love</th><th style={th}><EmojiIcon char="👍" /> Like</th><th style={th}><EmojiIcon char="👎" /> Not for me</th></tr>
      </thead>
      <tbody>
        {rows.map(r => (
          <tr key={r.id}>
            <td style={td}><Link href={`/watch/${r.id}`} style={{ color: '#fff' }}>{r.title.replace(/&amp;/g, '&')}</Link></td>
            <td style={td}>{r.contentType || '-'}</td>
            <td style={td}>{r.loves}</td>
            <td style={td}>{r.likes}</td>
            <td style={td}>{r.dislikes}</td>
          </tr>
        ))}
      </tbody>
    </table>
    </div>
  );

  return (
    <div style={ui.page}>
      <h1 style={ui.h1}>Learner Ratings</h1>
      <p style={ui.intro}>
        How learners rate courses on the course page: <EmojiIcon char="❤" /> Love (adds it to their Favorites), <EmojiIcon char="👍" /> Like or <EmojiIcon char="👎" /> Not for me.
        Use it to see which content works and which needs attention.
      </p>

      <div style={{ display: 'flex', gap: '10px', marginTop: '18px', flexWrap: 'wrap' }}>
        <span style={pill('ok')}><EmojiIcon char="❤" /> {totals.loves} loves</span>
        <span style={pill('off')}><EmojiIcon char="👍" /> {totals.likes} likes</span>
        <span style={pill('warn')}><EmojiIcon char="👎" /> {totals.dislikes} not for me</span>
        <span style={pill('off')}>{rated.length} courses rated</span>
      </div>

      <section style={ui.section}>
        <h2 style={ui.h2}>Most loved</h2>
        <p style={ui.sectionIntro}>Courses with the most <EmojiIcon char="❤" />, then <EmojiIcon char="👍" />.</p>
        <div style={ui.card}>{table(mostLoved, 'No ratings yet.')}</div>
      </section>

      <section style={ui.section}>
        <h2 style={ui.h2}>Most often &quot;not for me&quot;</h2>
        <p style={ui.sectionIntro}>Courses where the largest share of ratings is <EmojiIcon char="👎" />.</p>
        <div style={ui.card}>{table(mostDisliked, 'No "not for me" ratings yet.')}</div>
      </section>
    </div>
  );
}
