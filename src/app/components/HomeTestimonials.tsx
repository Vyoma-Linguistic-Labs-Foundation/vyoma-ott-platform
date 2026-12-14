import Link from 'next/link';
import { Quote, Star } from 'lucide-react';
import type { TestimonialItem } from '@/lib/growth';

/** Approved learner testimonials on the home page. Renders nothing until some are approved. */
export default function HomeTestimonials({ items }: { items: TestimonialItem[] }) {
  if (items.length === 0) return null;
  return (
    <section aria-labelledby="home-testimonials-heading" style={{ margin: '20px 0 40px' }}>
      <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', marginBottom: 14 }}>
        <h2 id="home-testimonials-heading" className="row-title" style={{ margin: 0 }}>What our learners say</h2>
        <div style={{ display: 'flex', gap: 16 }}>
          <Link href="/testimonials" style={{ color: '#f26422', fontSize: '0.88rem', fontWeight: 600, textDecoration: 'none' }}>Read all →</Link>
          <Link href="/submit-testimonial" style={{ color: '#cbd5e1', fontSize: '0.88rem', textDecoration: 'none' }}>Share your story</Link>
        </div>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 300px), 1fr))', gap: 16 }}>
        {items.map(t => (
          <figure key={t.id} style={{ margin: 0, background: 'rgba(15,22,36,0.85)', border: '1px solid rgba(255,255,255,0.08)', borderRadius: 14, padding: 20, display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <Quote size={22} color="#f26422" aria-hidden="true" />
              <span aria-label={`${t.rating} out of 5 stars`} style={{ display: 'flex', gap: 2 }}>
                {Array.from({ length: 5 }, (_, i) => <Star key={i} size={14} color="#fbbf24" fill={i < t.rating ? '#fbbf24' : 'none'} aria-hidden="true" />)}
              </span>
            </div>
            <blockquote style={{ margin: 0, color: '#e2e8f0', fontSize: '0.92rem', lineHeight: 1.6, display: '-webkit-box', WebkitLineClamp: 5, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
              {t.content}
            </blockquote>
            <figcaption style={{ marginTop: 'auto', display: 'flex', alignItems: 'center', gap: 10 }}>
              {t.avatarUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={t.avatarUrl} alt="" width={36} height={36} style={{ borderRadius: '50%', objectFit: 'cover' }} />
              ) : (
                <span aria-hidden="true" style={{ width: 36, height: 36, borderRadius: '50%', background: 'rgba(242,100,34,0.2)', color: '#f26422', display: 'grid', placeItems: 'center', fontWeight: 700 }}>
                  {t.name.charAt(0).toUpperCase()}
                </span>
              )}
              <span>
                <span style={{ display: 'block', color: '#fff', fontWeight: 600, fontSize: '0.88rem' }}>{t.name}</span>
                {t.role && <span style={{ display: 'block', color: '#94a3b8', fontSize: '0.78rem' }}>{t.role}</span>}
              </span>
            </figcaption>
          </figure>
        ))}
      </div>
    </section>
  );
}
