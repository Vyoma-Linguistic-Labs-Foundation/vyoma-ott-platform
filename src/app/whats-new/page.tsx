import type { Metadata } from 'next';
import Link from 'next/link';
import { Sparkles, Tag, Megaphone } from 'lucide-react';
import prisma from '@/lib/prisma';
import NavBar from '@/app/components/NavBar';
import Footer from '@/app/components/Footer';
import BackToHomeButton from '@/app/components/BackToHomeButton';
import ComingSoonRow from '@/app/components/ComingSoonRow';
import LeadCaptureForm from '@/app/components/LeadCaptureForm';
import SeoImage from '@/app/components/SeoImage';
import { buildPageMetadata } from '@/lib/seo-schema';
import { getActiveUpcomingReleases, getAnnouncement } from '@/lib/growth';
import { isProductionBuild } from '@/lib/build-phase';
import { EXCLUDE_MICRO_LEARNING_WHERE } from '@/lib/micro-learning';

export const revalidate = 60;

export const metadata: Metadata = buildPageMetadata({
  title: "What's New on Vyoma — New Sanskrit Courses, Releases & Offers",
  description: 'Newly added Sanskrit courses, audiobooks and e-books, upcoming programmes and current offers on Vyoma Sanskrit OTT. Get notified when new content arrives.',
  path: '/whats-new',
  keywords: ['new Sanskrit courses', 'upcoming Sanskrit programmes', 'Vyoma offers', 'Digital Sanskrit new releases'],
});

async function loadNewlyAdded() {
  return prisma.course.findMany({
    where: { isPrivate: false, ...EXCLUDE_MICRO_LEARNING_WHERE },
    orderBy: { createdAt: 'desc' },
    take: 12,
    select: { id: true, title: true, thumbnailUrl: true, imageAlt: true, contentType: true, accessLevel: true, createdAt: true },
  });
}

/** New releases, upcoming programmes and the current offer in one place (linked from the footer and emails). */
export default async function WhatsNewPage() {
  let newlyAdded: Awaited<ReturnType<typeof loadNewlyAdded>> = [];
  try {
    newlyAdded = await loadNewlyAdded();
  } catch (e) {
    if (!isProductionBuild()) throw e;
  }
  const [upcoming, announcement] = await Promise.all([getActiveUpcomingReleases(24), getAnnouncement()]);
  const OfferIcon = announcement?.tone === 'news' ? Megaphone : Tag;

  return (
    <div style={{ minHeight: '100vh', background: '#030b17', color: '#fff' }}>
      <NavBar />
      <main style={{ maxWidth: '1280px', margin: '0 auto', padding: 'clamp(96px, 12vw, 160px) 20px 80px' }}>
        <BackToHomeButton />
        <h1 style={{ fontSize: 'clamp(1.75rem, 2.8vw, 2.5rem)', fontWeight: 700, margin: '0 0 10px', display: 'flex', alignItems: 'center', gap: 12 }}>
          <Sparkles size={30} color="#c9922a" aria-hidden="true" /> What&apos;s New
        </h1>
        <p style={{ color: '#cbd5e1', maxWidth: 720, lineHeight: 1.65, margin: '0 0 32px' }}>
          The latest Sanskrit courses, audiobooks and e-books, what is coming next, and current offers.
        </p>

        {announcement && (
          <section aria-label="Current offer" style={{ marginBottom: 36, padding: '20px 24px', borderRadius: 16, background: 'linear-gradient(120deg, rgba(242,100,34,0.18), rgba(56,189,248,0.08))', border: '1px solid rgba(242,100,34,0.3)', display: 'flex', flexWrap: 'wrap', gap: 14, alignItems: 'center', justifyContent: 'space-between' }}>
            <div style={{ display: 'flex', gap: 12, alignItems: 'center', minWidth: 0 }}>
              <OfferIcon size={22} color="#f26422" aria-hidden="true" style={{ flexShrink: 0 }} />
              <span style={{ fontSize: '1rem', lineHeight: 1.5 }}>{announcement.text}</span>
            </div>
            {announcement.linkUrl && (
              <Link href={announcement.linkUrl} style={{ padding: '10px 18px', borderRadius: 8, background: '#f26422', color: '#fff', fontWeight: 700, textDecoration: 'none' }}>
                {announcement.linkLabel}
              </Link>
            )}
          </section>
        )}

        <ComingSoonRow items={upcoming} showViewAll={false} title="Coming Soon" />

        {newlyAdded.length > 0 && (
          <section aria-labelledby="new-arrivals" style={{ marginBottom: 40 }}>
            <h2 id="new-arrivals" className="row-title" style={{ margin: '0 0 14px' }}>Newly added</h2>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 220px), 1fr))', gap: 16 }}>
              {newlyAdded.map(c => (
                <Link key={c.id} href={`/watch/${c.id}`} style={{ textDecoration: 'none', color: '#fff', background: 'rgba(15,22,36,0.85)', border: '1px solid rgba(255,255,255,0.08)', borderRadius: 12, overflow: 'hidden', display: 'block' }}>
                  <div style={{ position: 'relative', aspectRatio: '16 / 9', background: '#0b1220' }}>
                    {c.thumbnailUrl && <SeoImage src={c.thumbnailUrl} alt={c.imageAlt || c.title} fill sizes="(max-width: 600px) 100vw, 220px" style={{ objectFit: 'cover' }} />}
                  </div>
                  <div style={{ padding: '10px 12px' }}>
                    <div style={{ fontSize: '0.9rem', fontWeight: 600, lineHeight: 1.35 }}>{c.title.replace(/&amp;/g, '&')}</div>
                    <div style={{ fontSize: '0.74rem', color: '#94a3b8', marginTop: 4 }}>{c.contentType} · {c.accessLevel.replace(/_.*/, '')}</div>
                  </div>
                </Link>
              ))}
            </div>
          </section>
        )}

        <LeadCaptureForm source="whats-new" title="Never miss a release" subtitle="Get an email when new courses, programmes and offers arrive. Unsubscribe anytime." />
      </main>
      <Footer />
    </div>
  );
}
