import type { Metadata } from 'next';
import { Suspense } from 'react';
import prisma from '@/lib/prisma';
import { isProductionBuild } from '@/lib/build-phase';
import NavBar from '../components/NavBar';
import ExploreClient from './ExploreClient';
import { buildCollectionListSchema, buildPageMetadata, serializeJsonLd } from '@/lib/seo-schema';
import { dedupeAliasCourses } from '@/lib/course-redirects';
import { EXCLUDE_MICRO_LEARNING_WHERE } from '@/lib/micro-learning';

// Same for every visitor: cached and regenerated in the background every 60 s. (Was 1 hour, but
// the root layout made every page dynamic, so it never applied - 60 s keeps admin edits visible
// about as quickly as before.)
export const revalidate = 60;

export const metadata: Metadata = buildPageMetadata({
  title: 'Explore Catalogue — Stream Digital Sanskrit & Learn Sanskrit From Home',
  description:
    'Search and filter 100+ Digital Sanskrit videos, bhajans, Ramayana & Mahabharata series, e-books, audiobooks, and Sanskrit From Home structured courses.',
  path: '/explore',
  keywords: [
    'Explore Digital Sanskrit',
    'Sanskrit From Home course catalog',
    'Sanskrit videos e-books audiobooks',
    'Ramayana Mahabharata Bhajans',
  ],
});

async function loadCourses() {
  return prisma.course.findMany({
    where: { isPrivate: false, ...EXCLUDE_MICRO_LEARNING_WHERE },
    select: {
      id: true,
      title: true,
      description: true,
      seoKeywords: true,
      imageAlt: true,
      thumbnailUrl: true,
      accessLevel: true,
      category: true,
      contentType: true,
      createdAt: true,
      showRibbon: true,
      views: true,
      price: true,
      episodes: {
        select: { videoUrl: true },
        orderBy: { order: 'asc' },
        take: 2,
      },
    },
    orderBy: { createdAt: 'desc' }
  });
}

export default async function ExplorePage() {
  let allCourses: Awaited<ReturnType<typeof loadCourses>> = [];
  try {
    allCourses = dedupeAliasCourses(await loadCourses());
  } catch (e) {
    // No database during `next build`: placeholder, regenerated before the container gets traffic.
    // At runtime, rethrow so the last good cached page keeps being served.
    if (!isProductionBuild()) throw e;
  }

  const exploreSchema = buildCollectionListSchema({
    name: 'Vyoma Sanskrit OTT Catalogue',
    description: 'Complete library of structured Sanskrit courses, e-books, audiobooks, podcasts, and games.',
    path: '/explore',
    items: allCourses.map(c => ({ id: c.id, title: c.title })),
  });

  return (
    <main style={{ minHeight: '100vh', background: 'var(--background)' }}>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(exploreSchema) }}
      />
      <NavBar />
      {/* ExploreClient reads ?search= etc. (useSearchParams), which is only known in the browser
          for a cached page, so it renders client-side inside this boundary. */}
      <Suspense fallback={<div style={{ minHeight: '60vh' }} />}>
        <ExploreClient initialCourses={allCourses} />
      </Suspense>
    </main>
  );
}
