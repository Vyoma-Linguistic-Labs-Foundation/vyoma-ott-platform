import type { Metadata } from 'next';
import Link from 'next/link';
import prisma from '@/lib/prisma';
import { isProductionBuild } from '@/lib/build-phase';
import NavBar from '@/app/components/NavBar';
import TierBadge from '@/app/components/TierBadge';
import Footer from '@/app/components/Footer';
import BackToHomeButton from '@/app/components/BackToHomeButton';
import SeoImage from '@/app/components/SeoImage';
import { Flame, Eye } from 'lucide-react';
import { buildBreadcrumbSchema, buildCollectionListSchema, buildPageMetadata, normalizeImageAlt, serializeJsonLd } from '@/lib/seo-schema';
import { EXCLUDE_MICRO_LEARNING_WHERE } from '@/lib/micro-learning';

export const revalidate = 60;

export const metadata: Metadata = buildPageMetadata({
  title: 'Trending Now',
  description:
    'Discover the most-watched Digital Sanskrit epics, bhajans, e-books, and popular Sanskrit From Home courses trending worldwide.',
  path: '/trending',
  keywords: [
    'trending Digital Sanskrit',
    'popular Sanskrit From Home courses',
    'top Sanskrit videos streaming',
  ],
});

async function loadTrendingCourses() {
  const viewedCount = await prisma.course.count({
    where: { isPrivate: false, ...EXCLUDE_MICRO_LEARNING_WHERE, views: { gt: 0 } }
  });

  return prisma.course.findMany({
    where: viewedCount >= 4 ? { isPrivate: false, ...EXCLUDE_MICRO_LEARNING_WHERE, views: { gt: 0 } } : { isPrivate: false, ...EXCLUDE_MICRO_LEARNING_WHERE },
    orderBy: [
      { views: 'desc' },
      { createdAt: 'desc' }
    ],
    take: 24,
    select: {
      id: true,
      title: true,
      category: true,
      accessLevel: true,
      contentType: true,
      thumbnailUrl: true,
      imageAlt: true,
      views: true,
      _count: { select: { episodes: true } },
    },
  });
}

export default async function TrendingPage() {
  let courses: Awaited<ReturnType<typeof loadTrendingCourses>> = [];
  try {
    courses = await loadTrendingCourses();
  } catch (e) {
    if (!isProductionBuild()) throw e;
  }

  const collectionJsonLd = buildCollectionListSchema({
    name: 'Trending Now on Vyoma Sanskrit OTT',
    description: 'Most-watched Sanskrit courses, chants, e-books, and spiritual series on Vyoma Sanskrit OTT.',
    path: '/trending',
    items: courses.map(c => ({ id: c.id, title: c.title })),
  });
  const breadcrumbJsonLd = buildBreadcrumbSchema([
    { name: 'Home', path: '/' },
    { name: 'Trending Now', path: '/trending' },
  ]);

  return (
    <div style={{ minHeight: '100vh', background: '#030b17', color: '#fff', fontFamily: "'Futura', 'Futura PT', 'Jost', 'Outfit', 'Inter', system-ui, sans-serif" }}>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd([collectionJsonLd, breadcrumbJsonLd]) }}
      />
      <NavBar />

      <main style={{ maxWidth: '1280px', margin: '0 auto', padding: 'clamp(96px, 12vw, 160px) 20px 80px 20px' }}>
        {/* HEADER BLOCK */}
        <div style={{ marginBottom: '40px' }}>
          <BackToHomeButton label="← BACK TO HOME" />
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '10px' }}>
            <span style={{
              width: '44px',
              height: '44px',
              borderRadius: '14px',
              background: 'rgba(242, 100, 34, 0.15)',
              border: '1px solid rgba(242, 100, 34, 0.35)',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: 'var(--primary, #f26422)'
            }}>
              <Flame size={24} />
            </span>
            <h1 style={{ fontSize: '2.5rem', fontWeight: 700, margin: 0, color: '#fff', letterSpacing: '-0.5px' }}>
              Trending Now
            </h1>
          </div>
          <p style={{ color: '#94a3b8', fontSize: '1.05rem', maxWidth: '680px', lineHeight: '1.6', margin: 0, fontWeight: 300 }}>
            Discover the most-watched Sanskrit courses, chants, e-books, and spiritual series learners are streaming right now across Vyoma.
          </p>
          <div style={{ height: '3px', background: 'linear-gradient(90deg, #f26422 0%, rgba(242,100,34,0) 100%)', width: '120px', marginTop: '20px', borderRadius: '2px' }} />
        </div>

        {/* TRENDING COURSES GRID */}
        {courses.length === 0 ? (
          <div style={{ padding: '80px 20px', background: 'rgba(15, 23, 42, 0.4)', border: '1px dashed rgba(255,255,255,0.1)', borderRadius: '20px', textAlign: 'center' }}>
            <div style={{ fontSize: '3rem', marginBottom: '16px' }}>🔥</div>
            <h3 style={{ fontSize: '1.2rem', color: '#cbd5e1', marginBottom: '8px', fontWeight: 600 }}>No trending titles recorded yet.</h3>
            <p style={{ color: '#64748b', fontSize: '0.9rem', margin: 0, fontWeight: 300 }}>Popular courses will appear here automatically as learners watch.</p>
          </div>
        ) : (
          <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))',
            gap: '24px'
          }}>
            {courses.map((course, index) => {
              const rank = index + 1;
              const isTop3 = rank <= 3;

              return (
                <Link href={`/watch/${course.id}`} key={course.id} style={{ textDecoration: 'none', color: 'inherit', display: 'block' }}>
                  <div style={{
                    background: 'rgba(15, 23, 42, 0.6)',
                    border: isTop3 ? '1px solid rgba(242, 100, 34, 0.35)' : '1px solid rgba(255, 255, 255, 0.08)',
                    borderRadius: '16px',
                    overflow: 'hidden',
                    transition: 'all 0.3s cubic-bezier(0.16, 1, 0.3, 1)',
                    boxShadow: isTop3 ? '0 12px 28px -5px rgba(242, 100, 34, 0.15)' : '0 10px 25px -5px rgba(0, 0, 0, 0.3)',
                    height: '100%',
                    display: 'flex',
                    flexDirection: 'column'
                  }}>
                    {/* BANNER THUMBNAIL */}
                    <div style={{ position: 'relative', paddingTop: '56.25%', background: '#090d16' }}>
                      <SeoImage
                        src={course.thumbnailUrl || '/assets/Ayodhyakanda.jpg'}
                        alt={normalizeImageAlt(course.imageAlt, course.title, course.category)}
                        fill
                        sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 310px"
                        style={{ objectFit: 'cover' }}
                      />

                      {/* RANK BADGE */}
                      <div style={{
                        position: 'absolute',
                        top: '10px',
                        left: '10px',
                        background: isTop3 ? 'linear-gradient(135deg, #f26422, #ea580c)' : 'rgba(2, 6, 14, 0.85)',
                        backdropFilter: 'blur(6px)',
                        border: isTop3 ? '1px solid rgba(255,255,255,0.25)' : '1px solid rgba(255,255,255,0.15)',
                        padding: '4px 10px',
                        borderRadius: '8px',
                        fontSize: '0.7rem',
                        fontWeight: 800,
                        color: '#fff',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '4px',
                        boxShadow: isTop3 ? '0 4px 12px rgba(242, 100, 34, 0.45)' : 'none'
                      }}>
                        <Flame size={12} /> #{rank} Trending
                      </div>

                      {/* TIER BADGE */}
                      {course.contentType === 'GAME' ? (
                        <div style={{
                          position: 'absolute',
                          top: '10px',
                          right: '10px',
                          background: 'rgba(2, 6, 14, 0.85)',
                          backdropFilter: 'blur(6px)',
                          border: '1px solid rgba(255,255,255,0.15)',
                          padding: '4px 10px',
                          borderRadius: '8px',
                          fontSize: '0.65rem',
                          fontWeight: 700,
                          color: 'var(--primary, #f26422)'
                        }}>
                          🎮 GAME
                        </div>
                      ) : course.accessLevel ? (
                        <TierBadge level={course.accessLevel} style={{ position: 'absolute', top: '10px', right: '10px' }} />
                      ) : null}
                    </div>

                    {/* BODY CONTENT */}
                    <div style={{ padding: '20px', flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
                      <div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px', gap: '8px' }}>
                          <span style={{ fontSize: '0.7rem', color: '#fff', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.5px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {course.category || 'Uncategorized'}
                          </span>
                          {course.views > 0 && (
                            <span style={{ fontSize: '0.7rem', color: '#94a3b8', display: 'inline-flex', alignItems: 'center', gap: '4px', flexShrink: 0 }}>
                              <Eye size={12} /> {course.views.toLocaleString()}
                            </span>
                          )}
                        </div>
                        <h3 style={{ fontSize: '1.05rem', fontWeight: 600, margin: '0 0 10px 0', color: '#fff', lineHeight: '1.4', height: '44px', overflow: 'hidden', textOverflow: 'ellipsis', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical' }}>
                          {course.title}
                        </h3>
                      </div>

                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '16px', fontSize: '0.78rem', color: '#94a3b8', borderTop: '1px solid rgba(255,255,255,0.06)', paddingTop: '14px' }}>
                        <span style={{ fontWeight: 300 }}>{course._count?.episodes || 0} {course.contentType === 'GAME' ? ((course._count?.episodes || 0) === 1 ? 'Activity' : 'Activities') : ((course._count?.episodes || 0) === 1 ? 'Episode' : 'Episodes')}</span>
                        <span style={{ color: 'var(--primary, #f26422)', fontWeight: 600 }}>
                          {course.contentType === 'GAME' ? 'PLAY NOW 🎮' : 'WATCH NOW →'}
                        </span>
                      </div>
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </main>

      <Footer />
    </div>
  );
}
