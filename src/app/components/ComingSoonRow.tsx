import Link from 'next/link';
import { CalendarClock } from 'lucide-react';
import type { UpcomingItem } from '@/lib/growth';
import NotifyMeButton from './NotifyMeButton';

/** "Coming soon" programmes with a Notify me button. Renders nothing when there are none. */
export default function ComingSoonRow({ items, title = 'Coming Soon', showViewAll = true }: { items: UpcomingItem[]; title?: string; showViewAll?: boolean }) {
  if (items.length === 0) return null;
  return (
    <section aria-labelledby="coming-soon-heading" style={{ margin: '10px 0 40px' }}>
      <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 12, marginBottom: 14 }}>
        <h2 id="coming-soon-heading" className="row-title" style={{ display: 'flex', alignItems: 'center', gap: 10, margin: 0 }}>
          <CalendarClock size={22} color="#f26422" /> {title}
        </h2>
        {showViewAll && <Link href="/whats-new" style={{ color: '#f26422', fontSize: '0.88rem', fontWeight: 600, textDecoration: 'none' }}>See all →</Link>}
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 260px), 1fr))', gap: 16 }}>
        {items.map(item => (
          <article key={item.id} style={{ background: 'rgba(15,22,36,0.85)', border: '1px solid rgba(255,255,255,0.08)', borderRadius: 14, overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
            {item.imageUrl && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={item.imageUrl} alt="" loading="lazy" style={{ width: '100%', aspectRatio: '16 / 9', objectFit: 'cover', display: 'block' }} />
            )}
            <div style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 8, flex: 1 }}>
              {item.releaseLabel && (
                <span style={{ alignSelf: 'flex-start', fontSize: '0.7rem', fontWeight: 700, letterSpacing: '0.6px', textTransform: 'uppercase', color: '#38bdf8', background: 'rgba(56,189,248,0.12)', border: '1px solid rgba(56,189,248,0.3)', padding: '3px 10px', borderRadius: 999 }}>
                  {item.releaseLabel}
                </span>
              )}
              <h3 style={{ margin: 0, color: '#fff', fontSize: '1.02rem', fontWeight: 600 }}>{item.title}</h3>
              {item.description && <p style={{ margin: 0, color: '#94a3b8', fontSize: '0.85rem', lineHeight: 1.5 }}>{item.description}</p>}
              <div style={{ marginTop: 'auto', paddingTop: 8, display: 'flex', gap: 12, alignItems: 'flex-start', flexWrap: 'wrap' }}>
                <NotifyMeButton upcomingId={item.id} title={item.title} />
                {item.linkUrl && <Link href={item.linkUrl} style={{ color: '#cbd5e1', fontSize: '0.8rem', padding: '8px 0' }}>Learn more</Link>}
              </div>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
