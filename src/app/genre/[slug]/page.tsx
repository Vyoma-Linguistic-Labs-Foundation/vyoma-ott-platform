import type { Metadata } from 'next';
import Link from 'next/link';
import { permanentRedirect } from 'next/navigation';
import prisma from '@/lib/prisma';
import { isProductionBuild } from '@/lib/build-phase';
import NavBar from '@/app/components/NavBar';
import Footer from '@/app/components/Footer';
import CategoryCta from '@/app/components/CategoryCta';
import BackToHomeButton from '@/app/components/BackToHomeButton';
import CategoryFaqSection from '@/app/components/CategoryFaqSection';
import SeoImage from '@/app/components/SeoImage';
import { CATEGORY_LANDINGS, resolveCategoryLanding } from '@/lib/seo-categories';
import { mediaTypePathForSlug } from '@/lib/media-type-paths';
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
    title: `${fallbackTitle} | Digital Sanskrit & Sanskrit From Home`,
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
  const contentTypesToSearch = new Set<string>([slugUpper, slugSingular]);
  for (const ct of config?.contentTypes || []) {
    contentTypesToSearch.add(ct.toUpperCase());
  }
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

  const categoriesToSearch = [
    categoryName,
    slug.replace(/-/g, ' '),
    slug.replace(/-/g, ' ').replace(/\s+and\s+/gi, ' & '),
    ...(config?.searchCategories || []),
  ];
  const uniqueCategoriesToSearch = [...new Set(categoriesToSearch.filter(Boolean))];
  const titleKeywords = config?.titleKeywords || [];

  const courses = isProductionBuild()
    ? []
    : await prisma.course
        .findMany({
          where: {
            OR: [
              {
                contentType: {
                  in: Array.from(contentTypesToSearch),
                },
              },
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

  const genrePath = config ? `/genre/${config.slug}` : `/genre/${encodeURIComponent(slug)}`;
  const description =
    config?.metaDescription ||
    `Explore ${categoryName} Sanskrit courses, videos, e-books, and structured learning tracks on Digital Sanskrit and Sanskrit From Home.`;

  const introHeading =
    config?.introHeading || `Explore ${categoryName} on Digital Sanskrit & Sanskrit From Home`;
  const introParagraphs =
    config?.introParagraphs || [
      `Browse curated ${categoryName} video series, readings, and guided learning materials on Digital Sanskrit by Vyoma OTT.`,
      `Whether you enjoy self-paced cultural streaming or structured Sanskrit From Home coursework and certification, every resource here brings authentic Sanskrit scholarship closer to daily life.`,
    ];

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

  const featuredThemeLinks = ['bhajans', 'ramayana', 'mahabharata', 'kids', 'culture']
    .filter((k) => k !== slug)
    .map((k) => CATEGORY_LANDINGS[k])
    .filter(Boolean);

  return (
    <div style={{ minHeight: '100vh', background: '#030b17', color: '#fff', fontFamily: "'Futura', 'Futura PT', 'Jost', 'Outfit', 'Inter', system-ui, sans-serif" }}>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(schemas) }}
      />
      <NavBar />

      <main style={{ maxWidth: '1280px', margin: '0 auto', padding: '160px 24px 80px 24px' }}>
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

        <CategoryCta categoryName={categoryName} />

        {/* PUBLICLY ACCESSIBLE INTRODUCTORY CONTENT */}
        <section
          aria-label={`Introduction to ${categoryName}`}
          style={{
            background: 'rgba(15, 23, 42, 0.52)',
            border: '1px solid rgba(255, 255, 255, 0.08)',
            borderRadius: '18px',
            padding: '24px 28px',
            marginBottom: '36px',
          }}
        >
          <h2 style={{ fontSize: '1.25rem', fontWeight: 700, color: '#f8fafc', margin: '0 0 12px 0' }}>
            {introHeading}
          </h2>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            {introParagraphs.map((para, idx) => (
              <p key={idx} style={{ color: '#cbd5e1', fontSize: '0.96rem', lineHeight: 1.7, margin: 0 }}>
                {para}
              </p>
            ))}
          </div>

          {featuredThemeLinks.length > 0 ? (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginTop: '18px', alignItems: 'center' }}>
              <span style={{ fontSize: '0.8rem', color: '#94a3b8', marginRight: '4px' }}>Explore Themes:</span>
              {featuredThemeLinks.map((theme) => (
                <Link
                  key={theme.slug}
                  href={`/genre/${theme.slug}`}
                  style={{
                    fontSize: '0.8rem',
                    fontWeight: 600,
                    color: '#e2e8f0',
                    background: 'rgba(255, 255, 255, 0.05)',
                    border: '1px solid rgba(255, 255, 255, 0.12)',
                    borderRadius: '999px',
                    padding: '5px 12px',
                    textDecoration: 'none',
                  }}
                >
                  {theme.canonicalTitle}
                </Link>
              ))}
            </div>
          ) : null}
        </section>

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
                        fontWeight: 600,
                        color: course.contentType === 'GAME' ? '#c084fc' : '#fbbf24',
                      }}
                    >
                      {course.contentType === 'GAME' ? '🎮 GAME' : `🛡️ ${course.accessLevel?.replace('_', ' ')}`}
                    </div>
                  </div>

                  {/* BODY CONTENT */}
                  <div style={{ padding: '20px', flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
                    <div>
                      <div style={{ fontSize: '0.7rem', color: '#38bdf8', fontWeight: 500, textTransform: 'uppercase', marginBottom: '8px', letterSpacing: '0.5px' }}>
                        {course.category || 'Uncategorized'}
                      </div>
                      <h3 style={{ fontSize: '1.05rem', fontWeight: 600, margin: '0 0 10px 0', color: '#fff', lineHeight: '1.4', height: '44px', overflow: 'hidden', textOverflow: 'ellipsis', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical' }}>
                        {course.title}
                      </h3>
                    </div>

                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '16px', fontSize: '0.78rem', color: '#94a3b8', borderTop: '1px solid rgba(255,255,255,0.06)', paddingTop: '14px' }}>
                      <span style={{ fontWeight: 300 }}>
                        {course._count?.episodes || 0} {course.contentType === 'GAME' ? 'Activities' : 'Units'}
                      </span>
                      <span style={{ color: course.contentType === 'GAME' ? '#c084fc' : 'var(--primary, #f26422)', fontWeight: 600 }}>
                        {course.contentType === 'GAME' ? 'PLAY NOW 🎮' : 'EXPLORE →'}
                      </span>
                    </div>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        )}

        <CategoryFaqSection
          title={`${categoryName} — Frequently Asked Questions`}
          items={faqs}
        />
      </main>

      <Footer />
    </div>
  );
}
