import type { Metadata } from 'next';
import Link from 'next/link';
import { permanentRedirect } from 'next/navigation';
import prisma from '@/lib/prisma';
import { isProductionBuild } from '@/lib/build-phase';
import NavBar from '@/app/components/NavBar';
import TierBadge from '@/app/components/TierBadge';
import Footer from '@/app/components/Footer';
import CategoryCta from '@/app/components/CategoryCta';
import BackToHomeButton from '@/app/components/BackToHomeButton';
import CategoryFaqSection from '@/app/components/CategoryFaqSection';
import SeoImage from '@/app/components/SeoImage';
import { resolveCategoryLanding } from '@/lib/seo-categories';
import { mediaTypePathForSlug } from '@/lib/media-type-paths';
import { getCardDescriptionSnippet } from '@/lib/course-text';
import { canonicalCourseSlug, dedupeAliasCourses } from '@/lib/course-redirects';
import { EXCLUDE_MICRO_LEARNING_WHERE } from '@/lib/micro-learning';
import {
  buildBreadcrumbSchema,
  buildCollectionListSchema,
  buildFaqSchema,
  buildPageMetadata,
  normalizeImageAlt,
  serializeJsonLd,
} from '@/lib/seo-schema';

export const revalidate = 60;

function formatFallbackTitle(raw: string): string {
  return raw
    ? raw
        .replace(/-/g, ' ')
        .replace(/&amp;/g, '&')
        .replace(/\b\w/g, (l) => l.toUpperCase())
    : 'Category';
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const unwrapped = await params;
  const rawSlug = unwrapped?.slug || '';
  const { decoded, config } = resolveCategoryLanding(rawSlug);

  if (config) {
    return buildPageMetadata({
      title: config.metaTitle,
      description: config.metaDescription,
      path: `/genre/${config.slug}`,
      keywords: config.keywords,
    });
  }

  const fallbackTitle = formatFallbackTitle(decoded);
  const canonicalPath = `/genre/${encodeURIComponent(decoded)}`;
  return buildPageMetadata({
    title: fallbackTitle,
    description: `Explore ${fallbackTitle} videos, courses, e-books, and curated Sanskrit resources on Digital Sanskrit and Sanskrit From Home.`,
    path: canonicalPath,
    keywords: [fallbackTitle, 'Digital Sanskrit', 'Sanskrit From Home', 'Vyoma OTT'],
  });
}

export default async function GenrePage({ params }: { params: Promise<{ slug: string }> }) {
  const unwrappedParams = await params;
  const rawSlug = unwrappedParams?.slug || '';

  // Media types (Video, E-books, Audiobook, Podcast, Game, Program) have their own pages
  const mediaPath = mediaTypePathForSlug(rawSlug);
  if (mediaPath) permanentRedirect(mediaPath);

  const { decoded, config } = resolveCategoryLanding(rawSlug);

  if (config && rawSlug !== config.slug) {
    permanentRedirect(`/genre/${config.slug}`);
  }

  const slug = config ? config.slug : decoded;
  const slugUpper = slug.toUpperCase();
  const categoryName = config ? config.canonicalTitle : formatFallbackTitle(decoded);

  const slugSingular = slug.replace(/s$/, '').toUpperCase();
  const contentTypesToSearch = new Set<string>(
    config ? (config.contentTypes || []).map((ct) => ct.toUpperCase()) : [slugUpper, slugSingular]
  );
  if (!config) {
    if (slugUpper.includes('AUDIOBOOK') || slugUpper.includes('PODCAST')) {
      contentTypesToSearch.add('PODCAST');
      contentTypesToSearch.add('AUDIOBOOK');
    }
    if (slugUpper.includes('LEARNING-PROGRAM') || slugUpper.includes('PROGRAM')) {
      contentTypesToSearch.add('PROGRAM');
    }
    if (slugUpper.includes('E-BOOK') || slugUpper.includes('EBOOK')) {
      contentTypesToSearch.add('EBOOK');
    }
    if (slugUpper.includes('GAME')) {
      contentTypesToSearch.add('GAME');
    }
  }

  const categoriesToSearch = [
    categoryName,
    slug.replace(/-/g, ' '),
    slug.replace(/-/g, ' ').replace(/\s+and\s+/gi, ' & '),
    ...(config?.searchCategories || []),
  ];
  const uniqueCategoriesToSearch = [...new Set(categoriesToSearch.filter(Boolean))];
  const titleKeywords = config?.titleKeywords || [];

  const orClauses = [
    ...(contentTypesToSearch.size > 0
      ? [{ contentType: { in: Array.from(contentTypesToSearch) } }]
      : []),
    ...uniqueCategoriesToSearch.map((cat) => ({
      category: {
        contains: cat,
        mode: 'insensitive' as const,
      },
    })),
    ...titleKeywords.map((kw) => ({
      title: {
        contains: kw,
        mode: 'insensitive' as const,
      },
    })),
  ];

  const rawMatchedCourses = isProductionBuild()
    ? []
    : await prisma.course
        .findMany({
          where: {
            isPrivate: false,
            ...EXCLUDE_MICRO_LEARNING_WHERE,
            OR: orClauses,
          },
          orderBy: { createdAt: 'desc' },
          select: {
            id: true,
            title: true,
            description: true,
            category: true,
            accessLevel: true,
            contentType: true,
            thumbnailUrl: true,
            imageAlt: true,
            _count: { select: { episodes: true } },
          },
        })
        .catch(() => []);
  const courses = dedupeAliasCourses(rawMatchedCourses);

  const genrePath = config ? `/genre/${config.slug}` : `/genre/${encodeURIComponent(slug)}`;
  const description =
    config?.metaDescription ||
    `Explore ${categoryName} Sanskrit courses, videos, e-books, and structured learning tracks on Digital Sanskrit and Sanskrit From Home.`;

  const faqs =
    config?.faqs || [
      {
        question: `What is included in the ${categoryName} collection?`,
        answer: `This collection brings together videos, audio resources, e-books, and guided Sanskrit courses tagged under ${categoryName} on Vyoma OTT.`,
      },
      {
        question: 'Can I watch and study on both mobile and desktop devices?',
        answer:
          'Yes, all streams and course lessons adapt smoothly to desktop, tablet, and smartphone browsers with synchronized study progress.',
      },
    ];

  const schemas: unknown[] = [
    buildCollectionListSchema({
      name: categoryName,
      description,
      path: genrePath,
      items: courses.map((c) => ({ id: c.id, title: c.title })),
    }),
    buildBreadcrumbSchema([
      { name: 'Home', path: '/' },
      { name: categoryName, path: genrePath },
    ]),
    buildFaqSchema(faqs, genrePath),
  ];

  return (
    <div style={{ minHeight: '100vh', background: '#030b17', color: '#fff', fontFamily: "'Futura', 'Futura PT', 'Jost', 'Outfit', 'Inter', system-ui, sans-serif" }}>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(schemas) }}
      />
      <NavBar />

      <main style={{ maxWidth: '1280px', margin: '0 auto', padding: 'clamp(96px, 12vw, 160px) 20px 80px 20px' }}>
        <BackToHomeButton />

        <div style={{ marginBottom: '28px' }}>
          {config?.badge ? (
            <div
              style={{
                display: 'inline-block',
                fontSize: '0.72rem',
                fontWeight: 700,
                letterSpacing: '0.8px',
                textTransform: 'uppercase',
                color: '#f26422',
                background: 'rgba(242, 100, 34, 0.12)',
                border: '1px solid rgba(242, 100, 34, 0.3)',
                padding: '5px 12px',
                borderRadius: '999px',
                marginBottom: '14px',
              }}
            >
              {config.badge}
            </div>
          ) : null}

          <h1 style={{ fontSize: 'clamp(1.75rem, 2.8vw, 2.5rem)', fontWeight: 700, margin: '0 0 12px 0', letterSpacing: '-0.5px' }}>
            {categoryName}
          </h1>
        </div>

        <h2 style={{ fontSize: '1.35rem', fontWeight: 700, color: '#fff', margin: '0 0 20px 0' }}>
          Browse {categoryName} Titles ({courses.length})
        </h2>

        {courses.length === 0 ? (
          <div style={{ padding: '80px 20px', background: 'rgba(15, 23, 42, 0.4)', border: '1px dashed rgba(255,255,255,0.1)', borderRadius: '20px', textAlign: 'center' }}>
            <div style={{ fontSize: '3rem', marginBottom: '16px' }}>📂</div>
            <h3 style={{ fontSize: '1.2rem', color: '#cbd5e1', marginBottom: '8px', fontWeight: 600 }}>No courses found in &quot;{categoryName}&quot;.</h3>
            <p style={{ color: '#64748b', fontSize: '0.9rem', margin: 0, fontWeight: 300 }}>New course additions for this genre will appear here automatically.</p>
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
              <Link href={`/watch/${canonicalCourseSlug(course.id)}`} key={course.id} style={{ textDecoration: 'none', color: 'inherit', display: 'block' }}>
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
                    {course.contentType === 'GAME' ? (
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
                          fontWeight: 600,
                          color: 'var(--primary, #f26422)',
                        }}
                      >
                        🎮 GAME
                      </div>
                    ) : course.accessLevel ? (
                      <TierBadge level={course.accessLevel} style={{ position: 'absolute', top: '10px', right: '10px' }} />
                    ) : null}
                  </div>

                  {/* BODY CONTENT */}
                  <div style={{ padding: '20px', flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
                    <div>
                      <div style={{ fontSize: '0.7rem', color: '#fff', fontWeight: 500, textTransform: 'uppercase', marginBottom: '8px', letterSpacing: '0.5px' }}>
                        {course.category || 'Uncategorized'}
                      </div>
                      <h3 style={{ fontSize: '1.05rem', fontWeight: 600, margin: '0 0 8px 0', color: '#fff', lineHeight: '1.4', minHeight: '44px', overflow: 'hidden', textOverflow: 'ellipsis', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical' }}>
                        {course.title}
                      </h3>
                      {getCardDescriptionSnippet(course.description, 115) && (
                        <p
                          style={{
                            fontSize: '0.82rem',
                            color: '#94a3b8',
                            lineHeight: '1.45',
                            margin: 0,
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            display: '-webkit-box',
                            WebkitLineClamp: 2,
                            WebkitBoxOrient: 'vertical',
                          }}
                        >
                          {getCardDescriptionSnippet(course.description, 115)}
                        </p>
                      )}
                    </div>

                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '16px', fontSize: '0.78rem', color: '#94a3b8', borderTop: '1px solid rgba(255,255,255,0.06)', paddingTop: '14px' }}>
                      <span style={{ fontWeight: 300 }}>
                        {course._count?.episodes || 0} {course.contentType === 'GAME' ? ((course._count?.episodes || 0) === 1 ? 'Activity' : 'Activities') : ((course._count?.episodes || 0) === 1 ? 'Episode' : 'Episodes')}
                      </span>
                      <span style={{ color: 'var(--primary, #f26422)', fontWeight: 600 }}>
                        {course.contentType === 'GAME' ? 'PLAY NOW 🎮' : 'EXPLORE →'}
                      </span>
                    </div>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        )}

        <CategoryCta categoryName={categoryName} />

        <CategoryFaqSection
          title={`${categoryName} — Frequently Asked Questions`}
          items={faqs}
        />
      </main>

      <Footer />
    </div>
  );
}
