import { Suspense } from 'react';
import prisma from '@/lib/prisma';
import { isProductionBuild } from '@/lib/build-phase';
import NavBar from '../components/NavBar';
import ExploreClient from './ExploreClient';

// Same for every visitor: cached and regenerated in the background every 60 s. (Was 1 hour, but
// the root layout made every page dynamic, so it never applied - 60 s keeps admin edits visible
// about as quickly as before.)
export const revalidate = 60;

async function loadCourses() {
  return prisma.course.findMany({
    select: {
      id: true,
      title: true,
      thumbnailUrl: true,
      accessLevel: true,
      category: true,
      contentType: true,
      createdAt: true,
      showRibbon: true,
      views: true,
      price: true,
    },
    orderBy: { createdAt: 'desc' }
  });
}

export default async function ExplorePage() {
  let allCourses: Awaited<ReturnType<typeof loadCourses>> = [];
  try {
    allCourses = await loadCourses();
  } catch (e) {
    // No database during `next build`: placeholder, regenerated before the container gets traffic.
    // At runtime, rethrow so the last good cached page keeps being served.
    if (!isProductionBuild()) throw e;
  }

  return (
    <main style={{ minHeight: '100vh', background: 'var(--background)' }}>
      <NavBar />
      {/* ExploreClient reads ?search= etc. (useSearchParams), which is only known in the browser
          for a cached page, so it renders client-side inside this boundary. */}
      <Suspense fallback={<div style={{ minHeight: '60vh' }} />}>
        <ExploreClient initialCourses={allCourses} />
      </Suspense>
    </main>
  );
}
