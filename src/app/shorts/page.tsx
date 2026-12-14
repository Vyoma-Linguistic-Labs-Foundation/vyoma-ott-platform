import type { Metadata } from 'next';
import prisma from '@/lib/prisma';
import NavBar from '../components/NavBar';
import ShortsFeedClient from './ShortsFeedClient';
import { getCurrentUser } from '@/lib/auth';
import { hasAccess } from '@/lib/access';
import { playableMediaUrl } from '@/lib/cloudfront-signing';
import { buildBreadcrumbSchema, buildPageMetadata, buildVideoObjectSchema, serializeJsonLd } from '@/lib/seo-schema';

// Rendered per request (as before): the root layout no longer forces dynamic rendering, and this
// page reads the database, which is not available at build time. Opt in to caching deliberately.
export const dynamic = 'force-dynamic';

export const metadata: Metadata = buildPageMetadata({
  title: 'Vyoma Micro Learning | Bite-Sized Sanskrit Videos',
  description:
    'Watch quick 60-second Digital Sanskrit micro-learning videos, shlokas, subhashitas, and bite-sized cultural wisdom from home.',
  path: '/shorts',
  keywords: [
    'Digital Sanskrit shorts',
    'Sanskrit micro learning',
    'quick Sanskrit shlokas',
    'Sanskrit From Home bite-sized videos',
  ],
});

export default async function ShortsPage() {
  // Fetch all courses marked as "SHORT" along with their first video episode
  const user = await getCurrentUser();
  const rawShorts = await prisma.course.findMany({
    where: { contentType: 'SHORT', isPrivate: false },
    orderBy: { createdAt: 'desc' },
    include: {
      episodes: {
        orderBy: { order: 'asc' },
        take: 1
      }
    }
  });

  // Same access rules as the watch page; media URLs are made playable (signed) like there too
  const shorts = rawShorts
    .filter(short => {
      const ep = short.episodes[0];
      return ep?.videoUrl && hasAccess(user, short.accessLevel, short.id) && hasAccess(user, ep.accessLevel, short.id);
    })
    .map(short => ({
      id: short.id,
      title: short.title,
      description: short.description,
      videoUrl: playableMediaUrl(short.episodes[0].id, short.episodes[0].videoUrl),
      thumbnailUrl: short.thumbnailUrl || ''
    }))
    .filter(s => s.videoUrl); // Only send shorts that actually have a video

  const breadcrumbSchema = buildBreadcrumbSchema([
    { name: 'Home', path: '/' },
    { name: 'Micro Learning', path: '/shorts' },
  ]);

  const videoSchemas = shorts.slice(0, 10).map((short) =>
    buildVideoObjectSchema({
      id: short.id,
      name: short.title,
      description: short.description,
      thumbnailUrl: short.thumbnailUrl,
      embedPath: `/shorts#${short.id}`,
      category: 'Micro Learning',
      keywords: 'Digital Sanskrit shorts, Sanskrit micro learning, Vyoma OTT',
    })
  );

  return (
    <main style={{ background: '#000', height: '100dvh', overflow: 'hidden' }}>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd([breadcrumbSchema, ...videoSchemas]) }}
      />
      <NavBar />
      <h1
        style={{
          position: 'absolute',
          width: '1px',
          height: '1px',
          padding: 0,
          margin: '-1px',
          overflow: 'hidden',
          clip: 'rect(0, 0, 0, 0)',
          whiteSpace: 'nowrap',
          border: 0,
        }}
      >
        Vyoma Micro Learning — Bite-Sized Digital Sanskrit Videos
      </h1>
      <div style={{ height: 'calc(100dvh - 135px)', marginTop: '135px', position: 'relative' }}>
        {shorts.length > 0 ? (
          <ShortsFeedClient shorts={shorts} />
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: '100%', color: '#666' }}>
            <span style={{ fontSize: '4rem', marginBottom: '20px' }}>📱</span>
            <h2>No Micro Learning Clips Available Yet</h2>
            <p>Check back later for bite-sized learning!</p>
          </div>
        )}
      </div>
    </main>
  );
}
