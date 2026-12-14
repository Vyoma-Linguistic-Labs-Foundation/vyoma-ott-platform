import Link from 'next/link';
import prisma from '@/lib/prisma';
import { isProductionBuild } from '@/lib/build-phase';
import NavBar from '@/app/components/NavBar';
import Footer from '@/app/components/Footer';
import CategoryCta from '@/app/components/CategoryCta';
import BackToHomeButton from '@/app/components/BackToHomeButton';
import CategoryFaqSection from '@/app/components/CategoryFaqSection';
import SeoImage from '@/app/components/SeoImage';
import { MEDIA_HUB_CONFIGS } from '@/lib/seo-categories';
import {
  buildBreadcrumbSchema,
  buildCollectionListSchema,
  buildFaqSchema,
  normalizeImageAlt,
  serializeJsonLd,
} from '@/lib/seo-schema';

interface GenreShowcaseProps {
  contentType: string;
  title: string;
  description: string;
}

export default async function GenreShowcase({ contentType, title, description }: GenreShowcaseProps) {
  const upperType = contentType.toUpperCase() as keyof typeof MEDIA_HUB_CONFIGS;
  const hubConfig = MEDIA_HUB_CONFIGS[upperType];

  // Construct flexible category search terms
  const searchCategories: string[] = [contentType];
  if (upperType === 'EBOOK') {
    searchCategories.push('E-book', 'Ebooks', 'Ebook');
  } else if (upperType === 'PODCAST' || upperType === 'AUDIOBOOK') {
    searchCategories.push('Podcast', 'Audiobook', 'Audio', 'Podcasts');
  } else if (upperType === 'GAME') {
    searchCategories.push('Game', 'Games', 'Games & Activities');
  }

  const contentTypesToSearch =
    upperType === 'PODCAST' || upperType === 'AUDIOBOOK' ? ['PODCAST', 'AUDIOBOOK'] : [upperType];

  const courses = isProductionBuild()
    ? []
    : await prisma.course
        .findMany({
          where: {
            OR: [
              { contentType: { in: contentTypesToSearch } },
              ...searchCategories.map((cat) => ({
                category: { contains: cat, mode: 'insensitive' as const },
              })),
            ],
          },
          orderBy: { createdAt: 'desc' },
          select: {
            id: true,
            title: true,
            category: true,
            accessLevel: true,
            contentType: true,
            thumbnailUrl: true,
            imageAlt: true,
            _count: { select: { episodes: true } },
          },
        })
        .catch(() => []);

  const hubPath = hubConfig?.path || `/${contentType.toLowerCase()}`;
  const cleanHeading = hubConfig?.heading || title;

  const schemas: unknown[] = [
    buildCollectionListSchema({
      name: cleanHeading,
      description: hubConfig?.metaDescription || description,
      path: hubPath,
      items: courses.map((c) => ({ id: c.id, title: c.title })),
    }),
    buildBreadcrumbSchema([
      { name: 'Home', path: '/' },
      { name: cleanHeading, path: hubPath },
    ]),
  ];

  if (hubConfig?.faqs?.length) {
    schemas.push(buildFaqSchema(hubConfig.faqs, hubPath));
  }

  return (
    <div style={{ minHeight: '100vh', background: '#030b17', color: '#fff', fontFamily: "'Futura', 'Futura PT', 'Jost', 'Outfit', 'Inter', system-ui, sans-serif" }}>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(schemas) }}
      />
      <NavBar />

      <main style={{ maxWidth: '1280px', margin: '0 auto', padding: '160px 24px 80px 24px' }}>
        {/* HEADER BLOCK */}
        <div style={{ marginBottom: '32px' }}>
          <BackToHomeButton label="← BACK TO HOME" />
          <h1 style={{ fontSize: '2.5rem', fontWeight: 900, margin: '0 0 12px 0', color: '#fff', letterSpacing: '-0.5px' }}>
            {title}
          </h1>
          <p style={{ color: '#cbd5e1', fontSize: '1.05rem', maxWidth: '760px', lineHeight: '1.65', margin: 0 }}>
            {description}
          </p>
          <div style={{ height: '3px', background: 'linear-gradient(90deg, #f26422 0%, rgba(242,100,34,0) 100%)', width: '120px', marginTop: '20px', borderRadius: '2px' }} />
        </div>

        <CategoryCta categoryName={cleanHeading} />

        {/* INTRODUCTORY EDITORIAL CONTENT */}
        {hubConfig?.introParagraphs?.length ? (
          <section
            aria-label={`About ${cleanHeading}`}
            style={{
              background: 'rgba(15, 23, 42, 0.5)',
              border: '1px solid rgba(255, 255, 255, 0.08)',
              borderRadius: '18px',
              padding: '24px 28px',
              marginBottom: '36px',
            }}
          >
            <h2 style={{ fontSize: '1.25rem', fontWeight: 700, color: '#f8fafc', margin: '0 0 12px 0' }}>
              About {cleanHeading} on Digital Sanskrit &amp; Sanskrit From Home
            </h2>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              {hubConfig.introParagraphs.map((para, idx) => (
                <p key={idx} style={{ color: '#94a3b8', fontSize: '0.96rem', lineHeight: 1.7, margin: 0 }}>
                  {para}
                </p>
              ))}
            </div>
          </section>
        ) : null}

        {/* GRID LISTING */}
        <div>
          <h2 style={{ fontSize: '1.35rem', fontWeight: 700, color: '#fff', margin: '0 0 20px 0' }}>
            Browse {cleanHeading} ({courses.length})
          </h2>

          {courses.length === 0 ? (
            <div style={{ padding: '80px 20px', background: 'rgba(15, 23, 42, 0.4)', border: '1px dashed rgba(255,255,255,0.1)', borderRadius: '20px', textAlign: 'center' }}>
              <div style={{ fontSize: '3rem', marginBottom: '16px' }}>📂</div>
              <h3 style={{ fontSize: '1.2rem', color: '#cbd5e1', marginBottom: '8px' }}>No active items in this category yet.</h3>
              <p style={{ color: '#64748b', fontSize: '0.9rem', margin: 0 }}>New course additions for &apos;{title}&apos; will appear here automatically.</p>
            </div>
          ) : (
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))',
                gap: '24px',
              }}
            >
              {courses.map((course) => (
                <Link href={`/watch/${course.id}`} key={course.id} style={{ textDecoration: 'none', color: 'inherit', display: 'block' }}>
                  <div
                    style={{
                      background: 'rgba(15, 23, 42, 0.6)',
                      border: '1px solid rgba(255, 255, 255, 0.08)',
                      borderRadius: '16px',
                      overflow: 'hidden',
                      transition: 'all 0.3s cubic-bezier(0.16, 1, 0.3, 1)',
                      boxShadow: '0 10px 25px -5px rgba(0, 0, 0, 0.3)',
                      height: '100%',
                      display: 'flex',
                      flexDirection: 'column',
                    }}
                  >
                    {/* BANNER THUMBNAIL */}
                    <div style={{ position: 'relative', paddingTop: '56.25%', background: '#090d16' }}>
                      <SeoImage
                        src={course.thumbnailUrl || '/assets/Ayodhyakanda.jpg'}
                        alt={normalizeImageAlt((course as any).imageAlt, course.title, course.category)}
                        fill
                        sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 310px"
                        style={{ objectFit: 'cover' }}
                      />
                      <div
                        style={{
                          position: 'absolute',
                          top: '10px',
                          right: '10px',
                          background: 'rgba(2, 6, 14, 0.85)',
                          backdropFilter: 'blur(6px)',
                          border: '1px solid rgba(255,255,255,0.15)',
                          padding: '4px 10px',
                          borderRadius: '8px',
                          fontSize: '0.65rem',
                          fontWeight: 800,
                          color: '#fbbf24',
                        }}
                      >
                        🛡️ {course.accessLevel?.replace('_', ' ')}
                      </div>
                    </div>

                    {/* BODY CONTENT */}
                    <div style={{ padding: '20px', flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
                      <div>
                        <div style={{ fontSize: '0.7rem', color: '#38bdf8', fontWeight: 800, textTransform: 'uppercase', marginBottom: '8px', letterSpacing: '0.5px' }}>
                          {course.category || 'Uncategorized'}
                        </div>
                        <h3 style={{ fontSize: '1.05rem', fontWeight: 700, margin: '0 0 10px 0', color: '#fff', lineHeight: '1.4', height: '44px', overflow: 'hidden', textOverflow: 'ellipsis', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical' }}>
                          {course.title}
                        </h3>
                      </div>

                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '16px', fontSize: '0.78rem', color: '#94a3b8', borderTop: '1px solid rgba(255,255,255,0.06)', paddingTop: '14px' }}>
                        <span>{course._count?.episodes ?? 0} {(course._count?.episodes ?? 0) === 1 ? 'Unit' : 'Units'}</span>
                        <span style={{ color: 'var(--primary, #f26422)', fontWeight: 800 }}>EXPLORE →</span>
                      </div>
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>

        {/* CONTEXTUAL FAQ SECTION */}
        {hubConfig?.faqs?.length ? (
          <CategoryFaqSection
            title={`${cleanHeading} — Frequently Asked Questions`}
            items={hubConfig.faqs}
          />
        ) : null}
      </main>

      <Footer />
    </div>
  );
}
