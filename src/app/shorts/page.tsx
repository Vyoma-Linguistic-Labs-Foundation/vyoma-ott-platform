import type { Metadata } from 'next';
import prisma from '@/lib/prisma';
import NavBar from '../components/NavBar';
import { Clapperboard } from 'lucide-react';
import ShortsFeedClient from './ShortsFeedClient';
import { getCurrentUser } from '@/lib/auth';
import { hasAccess } from '@/lib/access';
import { playableMediaUrl } from '@/lib/cloudfront-signing';
import { RATING, countsAsLike, type Rating } from '@/lib/ratings';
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

  // Real likes and saves (the buttons used to show a message without storing anything)
  const ids = shorts.map(s => s.id);
  const [likeCounts, myRatings, mySaves] = ids.length
    ? await Promise.all([
        prisma.courseLike.groupBy({ by: ['courseId'], where: { courseId: { in: ids }, rating: { in: [RATING.LIKE, RATING.LOVE] } }, _count: { _all: true } }),
        user ? prisma.courseLike.findMany({ where: { userId: user.id, courseId: { in: ids } }, select: { courseId: true, rating: true } }) : Promise.resolve([]),
        user ? prisma.watchlistItem.findMany({ where: { userId: user.id, courseId: { in: ids } }, select: { courseId: true } }) : Promise.resolve([]),
      ]).catch(() => [[], [], []] as const)
    : [[], [], []] as const;
  const likeCountBy = new Map(likeCounts.map(r => [r.courseId, r._count._all]));
  const myRatingBy = new Map(myRatings.map(r => [r.courseId, r.rating]));
  const savedSet = new Set(mySaves.map(r => r.courseId));
  const feed = shorts.map(s => ({
    ...s,
    likes: likeCountBy.get(s.id) ?? 0,
    liked: countsAsLike(myRatingBy.get(s.id) as Rating | undefined),
    saved: savedSet.has(s.id),
  }));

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
      {/* Below the fixed header: 135px on desktop (two rows), 63px on phones */}
      <style>{`.shorts-stage{position:relative;height:calc(100dvh - 135px);margin-top:135px}@media (max-width:768px){.shorts-stage{height:calc(100dvh - 63px);margin-top:63px}}`}</style>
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
      <div className="shorts-stage">
        {shorts.length > 0 ? (
          <ShortsFeedClient shorts={feed} signedIn={Boolean(user)} />
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: '100%', color: '#666' }}>
            <Clapperboard size={56} strokeWidth={1.5} aria-hidden="true" style={{ marginBottom: 16, color: '#f26422' }} />
            <h2 style={{ color: '#e5e7eb', margin: '0 0 6px' }}>No clips yet</h2>
            <p style={{ margin: 0 }}>New short lessons are on the way. Check back soon.</p>
          </div>
        )}
      </div>
    </main>
  );
}
