import { cache } from 'react';
import Link from 'next/link';
import { notFound, permanentRedirect, redirect } from 'next/navigation';
import {
  COURSE_ID_REDIRECTS,
  canonicalCourseSlug,
  getCourseIdLookupCandidates,
} from '@/lib/course-redirects';
import type { Metadata } from 'next';
import prisma from '@/lib/prisma';
import { Sparkles, ArrowRight } from 'lucide-react';
import { incrementView } from '@/app/actions/analytics';
import { recordDailyMaterialAccess } from '@/app/actions/gamification';
import DownloadButton from '@/app/components/DownloadButton';
import CourseEngagement from '@/app/components/CourseEngagement';
import ReviewSystem from '@/app/components/ReviewSystem';
import AssessmentGate from '@/app/components/AssessmentGate';
import CohortIndicator from '@/app/components/CohortIndicator';
import EpisodeListExpander from '@/app/components/EpisodeListExpander';
import TrailerPlayer from '@/app/components/TrailerPlayer';
import { isInteractiveGame } from '@/lib/mediaTypes';

// Player and notes panel are loaded and rendered in the browser only (see ClientOnlyPlayers):
// rendering them on the server for every request was about half of this page's server CPU.
import { CinematicPlayer, WatchNotesManager } from '@/app/components/ClientOnlyPlayers';
import WatchlistButton from '@/app/components/WatchlistButton';
import MatchBadge from '@/app/components/MatchBadge';
import { realDescription } from '@/lib/course-text';
import CourseRating from '@/app/components/CourseRating';
import SanskritScriptSwitcher from '@/app/components/SanskritScriptSwitcher';
import AiPronunciationAssistant from '@/app/components/AiPronunciationAssistant';
import SanskritStreakWidget from '@/app/components/SanskritStreakWidget';
import InteractiveTimestampText from '@/app/components/InteractiveTimestampText';
import VideoChaptersList from '@/app/components/VideoChaptersList';
import { extractChaptersFromText, parseTimestamp, formatTimestamp } from '@/lib/timestamps';
import { getWatchlistStatus, getCourseRating, getCourseLikesCount } from '@/app/actions/ott';
import { getCurrentUser } from '@/lib/auth';
import { getSystemSettingsMap } from '@/lib/settings';
import { buildWatchAuthHref, hasAccess, hasEpisodeAccess, resolveWatchGateState } from '@/lib/access';
import { playableMediaUrl } from '@/lib/cloudfront-signing';
import {
  buildBreadcrumbSchema,
  buildCourseSchema,
  buildFaqSchema,
  buildPageMetadata,
  buildVideoObjectSchema,
  deriveCourseSeoDefaults,
  normalizeImageAlt,
  serializeJsonLd,
  stripHtml,
} from '@/lib/seo-schema';
import { buildCourseWatchFaqs, resolveCategoryLanding } from '@/lib/seo-categories';
import CategoryFaqSection from '@/app/components/CategoryFaqSection';
import SeoImage from '@/app/components/SeoImage';
import { isSpeechCoachActiveForWatchPage } from '@/lib/sanskrit-config';
import {
  canViewCourse,
  isCourseAdminRole,
  shouldBypassLockForPrivatePreview,
} from '@/lib/course-visibility';
import { verifyCoursePreviewToken } from '@/lib/course-preview-token';
import {
  getWatchHeaderBadge,
  resolveWatchMediaKind,
  supportsMediaTimestamps,
} from '@/lib/watch-media';

// Rendered per request (as before): the root layout no longer forces dynamic rendering, and this
// page reads the database, which is not available at build time. Opt in to caching deliberately.
export const dynamic = 'force-dynamic';

const getCourseWithDetails = cache(async (rawCourseId: string) => {
  const include = {
    episodes: { orderBy: { order: 'asc' as const } },
    reviews: {
      where: { approved: true },
      include: {
        user: {
          select: {
            name: true,
            avatarUrl: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' as const },
    },
  };

  let course = null;
  for (const candidateId of getCourseIdLookupCandidates(rawCourseId)) {
    course = await prisma.course.findUnique({ where: { id: candidateId }, include });
    if (!course && candidateId.includes('%')) {
      try {
        course = await prisma.course.findUnique({
          where: { id: decodeURIComponent(candidateId) },
          include,
        });
      } catch {
        // ignore malformed URI sequence
      }
    }
    if (course) break;
  }
  return course;
});

export async function generateMetadata(props: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const params = await props.params;
  const courseId = params.id;

  let course = null;
  try {
    course = await getCourseWithDetails(courseId);
  } catch (e) {}

  if (!course) {
    return {
      title: 'Course Not Found',
      description: 'The requested Sanskrit course or stream could not be found on Vyoma Sanskrit OTT.',
    };
  }

  if ((course as any).isPrivate) {
    return {
      title: 'Private Course Preview',
      description: 'Private testing preview on Vyoma Sanskrit OTT.',
      robots: { index: false, follow: false },
    };
  }

  const defaults = deriveCourseSeoDefaults(course);
  const title = (course as any).metaTitle?.trim() || defaults.metaTitle;
  const description =
    stripHtml((course as any).metaDescription) ||
    defaults.metaDescription;
  const rawKeywords = (course as any).seoKeywords?.trim() || defaults.seoKeywords;
  const keywords = rawKeywords
    ? rawKeywords.split(',').map((k: string) => k.trim()).filter(Boolean)
    : undefined;
  const canonicalUrl = `/watch/${canonicalCourseSlug(course.id)}`;
  const ogImage = course.thumbnailUrl || '/assets/Balakanda.jpg';
  const alt = normalizeImageAlt((course as any).imageAlt, course.title, course.category);
  const firstEpisode = course.episodes?.[0];
  const metadataMediaKind = resolveWatchMediaKind({
    videoUrl: firstEpisode?.videoUrl,
    audioUrl: firstEpisode?.audioUrl,
    contentType: course.contentType,
    category: course.category,
    title: course.title,
  });

  return buildPageMetadata({
    title,
    description,
    path: canonicalUrl,
    keywords,
    image: ogImage,
    imageAlt: alt,
    type: metadataMediaKind === 'VIDEO' ? 'video.other' : 'website',
  });
}

export default async function WatchPage(props: { params: Promise<{ id: string }>, searchParams: Promise<{ ep?: string; t?: string; room?: string; play?: string; preview?: string }> }) {
  const params = await props.params;
  const searchParams = await props.searchParams;
  
  const courseId = params.id;
  const currentEpId = searchParams.ep;
  const room = (searchParams as any).room || null;
  const tParam = searchParams.t;
  const previewToken = typeof searchParams.preview === 'string' ? searchParams.preview : null;

  // Run all primary lookups & cached settings in parallel instead of awaiting user sequentially first
  const [user, course, isBookmarked, myRating, likesCount, featureMap] = await Promise.all([
    getCurrentUser(),
    getCourseWithDetails(courseId),
    getWatchlistStatus(courseId),
    getCourseRating(courseId),
    getCourseLikesCount(courseId),
    getSystemSettingsMap(),
  ]);

  if (user) {
    recordDailyMaterialAccess(courseId, 'COURSE_VIEW').catch(() => {});
  }

  const featureObj = Object.fromEntries(featureMap.entries());
  const isScriptSwitcherEnabled = featureMap.get('FEATURE_SCRIPT_SWITCHER') === 'true';
  const isAiPronunciationEnabled = isSpeechCoachActiveForWatchPage(featureObj);
  const isStreaksEnabled = featureMap.has('FEATURE_GAMIFICATION_STREAKS')
    ? featureMap.get('FEATURE_GAMIFICATION_STREAKS') === 'true'
    : true;

  // Immediately redirect any legacy renamed URL (even on staging DBs where the physical ID hasn't been renamed yet)
  const renamedTo = COURSE_ID_REDIRECTS[courseId];
  if (renamedTo) {
    const query = new URLSearchParams(
      Object.entries(searchParams).filter(([, v]) => typeof v === 'string') as [string, string][]
    ).toString();
    permanentRedirect(`/watch/${renamedTo}${query ? `?${query}` : ''}`);
  }

  // Return proper HTTP 404 when course ID is missing (eliminates soft-404s)
  if (!course) {
    notFound();
  }

  const isCoursePrivate = Boolean((course as any).isPrivate);
  const canView = canViewCourse({
    courseId: course.id,
    isPrivate: isCoursePrivate,
    userRole: user?.role,
    previewToken,
    verifyPreviewToken: verifyCoursePreviewToken,
  });

  if (!canView) {
    notFound();
  }

  if (!isCoursePrivate) {
    incrementView(courseId).catch(() => {});
  }

  const recSelect = {
    id: true,
    title: true,
    thumbnailUrl: true,
    imageAlt: true,
    accessLevel: true,
    category: true,
    contentType: true,
    _count: { select: { episodes: true } },
  } as const;

  const fetchRecommendedCourses = async () => {
    let list: any[] = [];
    try {
      const courseCategory = course.category?.trim();
      const courseContentType = course.contentType;

      list = await prisma.course.findMany({
        where: {
          isPrivate: false,
          id: { not: course.id },
          ...(courseCategory ? { category: { equals: courseCategory, mode: 'insensitive' } } : {}),
          ...(courseContentType ? { contentType: courseContentType } : {}),
        },
        take: 4,
        orderBy: { views: 'desc' },
        select: recSelect,
      });

      if (list.length < 4) {
        const excludeIds = [course.id, ...list.map((c: any) => c.id)];
        const orConditions: any[] = [];
        if (courseCategory) {
          orConditions.push({ category: { equals: courseCategory, mode: 'insensitive' } });
        }
        if (courseContentType) {
          orConditions.push({ contentType: courseContentType });
        }
        if (orConditions.length > 0) {
          const secondary = await prisma.course.findMany({
            where: { isPrivate: false, id: { notIn: excludeIds }, OR: orConditions },
            take: 4 - list.length,
            orderBy: { views: 'desc' },
            select: recSelect,
          });
          list = [...list, ...secondary];
        }
      }

      if (list.length < 4) {
        const excludeIds = [course.id, ...list.map((c: any) => c.id)];
        const fallback = await prisma.course.findMany({
          where: { isPrivate: false, id: { notIn: excludeIds } },
          take: 4 - list.length,
          orderBy: { views: 'desc' },
          select: recSelect,
        });
        list = [...list, ...fallback];
      }
    } catch (err) {
      console.error('Error fetching recommended courses:', err);
    }
    return list;
  };

  // Run recommended courses + userNote + active episode/progress resolution concurrently
  const knownActiveEp =
    course.episodes.length > 0 && currentEpId
      ? course.episodes.find((e: any) => e.id === currentEpId) || course.episodes[0]
      : null;

  const [recommendedCourses, userNoteRow, activeProgOrLastWatched] = await Promise.all([
    fetchRecommendedCourses(),
    user
      ? prisma.userNote
          .findUnique({
            where: { userId_courseId: { userId: user.id, courseId: course.id } },
            select: { content: true },
          })
          .catch(() => null)
      : Promise.resolve(null),
    course.episodes.length > 0 && user
      ? knownActiveEp
        ? prisma.progress.findUnique({
            where: { userId_episodeId: { userId: user.id, episodeId: knownActiveEp.id } },
            select: { completed: true, position: true },
          })
        : prisma.progress.findFirst({
            where: { userId: user.id, episode: { courseId: course.id } },
            orderBy: { updatedAt: 'desc' },
            select: { completed: true, position: true, episode: true },
          })
      : Promise.resolve(null),
  ]);

  let activeEpisode: any = knownActiveEp;
  let initialPosition = 0;

  if (course.episodes.length > 0) {
    if (!activeEpisode) {
      activeEpisode = (activeProgOrLastWatched as any)?.episode || course.episodes[0];
    }

    if (user && activeEpisode) {
      const prog = activeProgOrLastWatched as { completed?: boolean; position?: number } | null;
      if (prog && !prog.completed) {
        initialPosition = prog.position || 0;
      }
    }

    // YouTube-style deep link timestamp support: ?t=120 or ?t=2m00s overrides saved progress
    if (tParam) {
      const deepLinkPosition = parseTimestamp(tParam);
      if (deepLinkPosition !== null && deepLinkPosition > 0) {
        initialPosition = deepLinkPosition;
      }
    }
  }

  const previewBypass = shouldBypassLockForPrivatePreview({
    courseId: course.id,
    isPrivate: isCoursePrivate,
    userRole: user?.role,
    previewToken,
    verifyPreviewToken: verifyCoursePreviewToken,
  });
  const activePreviewParam = isCoursePrivate && previewToken && verifyCoursePreviewToken(course.id, previewToken)
    ? previewToken
    : null;
  const attachPreviewQuery = (url: string) => {
    if (!url || !activePreviewParam) return url;
    if (!url.startsWith('/media/') && !url.startsWith('/watch/')) return url;
    return `${url}${url.includes('?') ? '&' : '?'}preview=${encodeURIComponent(activePreviewParam)}`;
  };

// Identify the next episode in the sequence for AutoPlay Countdown
  let nextEpUrl = undefined;
  let nextEpTitle = undefined;
  if (course.episodes.length > 0 && activeEpisode) {
    const activeIdx = course.episodes.findIndex((e: any) => e.id === activeEpisode.id);
    if (activeIdx !== -1 && activeIdx < course.episodes.length - 1) {
      const nextEp = course.episodes[activeIdx + 1];
      nextEpUrl = attachPreviewQuery(`/watch/${course.id}?ep=${nextEp.id}`);
      nextEpTitle = nextEp.title;
    }
  }

  // AUTHENTIC ACCESS LEVEL AUDITING (shared with the /media gate: src/lib/access.ts)
  const isLocked = activeEpisode
    ? !(previewBypass || hasEpisodeAccess(user, course.accessLevel, activeEpisode.accessLevel, course?.id))
    : !(previewBypass || hasAccess(user, course.accessLevel, course?.id));

  // Determine active thumbnail to display (Episode priority if it has distinct art, satisfying USER requirement 3)
  const activePosterUrl = activeEpisode?.thumbnailUrl || course.thumbnailUrl || '/assets/Ayodhyakanda.jpg';
  
  // The plan named in the lock message must match what actually opens the active episode (or course).
  const displayRequiredLevel = activeEpisode?.accessLevel || course.accessLevel;
  const gateState = resolveWatchGateState({
    isLocked,
    user,
    requiredLevel: displayRequiredLevel,
  });

  const watchReturnParams = new URLSearchParams();
  if (typeof searchParams.ep === 'string' && searchParams.ep) watchReturnParams.set('ep', searchParams.ep);
  if (typeof tParam === 'string' && tParam) watchReturnParams.set('t', tParam);
  if (typeof room === 'string' && room) watchReturnParams.set('room', room);
  const watchReturnQuery = watchReturnParams.toString();
  const watchReturnPath = `/watch/${canonicalCourseSlug(course.id)}${watchReturnQuery ? `?${watchReturnQuery}` : ''}`;

  if (gateState.mode === 'LOGIN_REQUIRED' && searchParams.play === '1') {
    redirect(buildWatchAuthHref('/login', watchReturnPath));
  }

  const noteContent = userNoteRow?.content || "";

  // Final playback determination (Bug #52 fix: do not play unrelated fallback video if unconfigured)
  const playUrl = activeEpisode?.videoUrl || activeEpisode?.audioUrl || "";
  // What the browser loads: signed CloudFront URL / cookie gate for our CDN (prod), else unchanged.
  // Only built when the episode is unlocked, so locked media never gets a signature.
  const playerUrl = !isLocked && activeEpisode ? attachPreviewQuery(playableMediaUrl(activeEpisode.id, playUrl)) : '';
  const displayTitle = activeEpisode ? `${course.title} - ${activeEpisode.title}` : course.title;
  const activeModuleContentType = (activeEpisode as any)?.contentType || course.contentType;
  const watchMediaKind = resolveWatchMediaKind({
    url: playUrl,
    videoUrl: activeEpisode?.videoUrl,
    audioUrl: activeEpisode?.audioUrl,
    contentType: activeModuleContentType,
    category: course.category,
    title: course.title,
  });
  const isGameContent = watchMediaKind === 'GAME' || isInteractiveGame(playUrl, activeModuleContentType, course.category);
  const showEpisodeTimestamps = supportsMediaTimestamps(watchMediaKind);

  // Fetch interactive markers for WOW features
  let markers: any[] = [];
  if (activeEpisode?.id) {
    markers = await prisma.videoMarker.findMany({
      where: { episodeId: activeEpisode.id }
    });
  }

  // ⏱️ Auto-extract YouTube-style chapters from Episode/Course Description
  const rawDescription = activeEpisode?.description || realDescription(course.description);
  const extractedChapters = extractChaptersFromText(rawDescription);

  // Merge extracted text chapters into video markers so CinematicPlayer timeline ticks show them
  const combinedMarkers = [...markers];
  extractedChapters.forEach(ch => {
    if (!combinedMarkers.some(m => Math.abs(m.timestamp - ch.timestamp) < 2)) {
      combinedMarkers.push({
        id: ch.id,
        episodeId: activeEpisode?.id || '',
        timestamp: ch.timestamp,
        type: 'CHAPTER',
        payload: JSON.stringify({ title: ch.title })
      });
    }
  });

  // Also include any DB CHAPTER markers into extractedChapters for the chapters panel
  markers.filter(m => m.type === 'CHAPTER').forEach(m => {
    if (!extractedChapters.some(c => Math.abs(c.timestamp - m.timestamp) < 2)) {
      let title = `Chapter at ${formatTimestamp(m.timestamp)}`;
      try {
        const parsed = JSON.parse(m.payload);
        if (parsed.title) title = parsed.title;
        else if (typeof parsed === 'string') title = parsed;
      } catch (e) {}
      extractedChapters.push({
        id: m.id,
        timestamp: m.timestamp,
        timeStr: formatTimestamp(m.timestamp),
        title
      });
    }
  });
  extractedChapters.sort((a, b) => a.timestamp - b.timestamp);

  const courseJsonLd = buildCourseSchema({
    id: course.id,
    title: course.title,
    description: realDescription(course.description),
    metaDescription: (course as any).metaDescription,
    thumbnailUrl: course.thumbnailUrl,
    category: course.category,
    contentType: course.contentType,
    accessLevel: course.accessLevel,
    price: course.price,
    priceUSD: (course as any).priceUSD,
    seoKeywords: (course as any).seoKeywords,
    createdAt: course.createdAt,
    updatedAt: course.updatedAt,
    episodes: course.episodes,
    reviews: course.reviews,
  });

  const resolvedCategory = course.category ? resolveCategoryLanding(course.category.split(',')[0].trim()) : null;
  const categoryBreadcrumbPath = resolvedCategory?.config
    ? `/genre/${resolvedCategory.config.slug}`
    : course.category
      ? `/explore?search=${encodeURIComponent(course.category)}`
      : '/explore';

  const breadcrumbJsonLd = buildBreadcrumbSchema([
    { name: 'Home', path: '/' },
    ...(course.category
      ? [{ name: course.category.replace(/&amp;/g, '&'), path: categoryBreadcrumbPath }]
      : []),
    { name: course.title.replace(/&amp;/g, '&'), path: `/watch/${course.id}` },
  ]);

  const watchFaqs = buildCourseWatchFaqs(course);
  const faqJsonLd = buildFaqSchema(watchFaqs, `/watch/${course.id}`);

  const isVideoLike = watchMediaKind === 'VIDEO' || Boolean(course.trailerUrl);

  const videoJsonLd = isVideoLike
    ? buildVideoObjectSchema({
        id: course.id,
        name: activeEpisode?.title ? `${course.title} — ${activeEpisode.title}` : course.title,
        description: (course as any).metaDescription || realDescription(course.description),
        thumbnailUrl: activePosterUrl,
        uploadDate: activeEpisode?.createdAt || course.createdAt,
        durationSeconds: activeEpisode?.duration || undefined,
        embedPath: `/watch/${course.id}${activeEpisode?.id ? `?ep=${activeEpisode.id}` : ''}`,
        category: course.category,
        keywords: (course as any).seoKeywords,
        interactionCount: course.views,
      })
    : null;

  const jsonLdSchemas: unknown[] = [courseJsonLd, breadcrumbJsonLd, faqJsonLd];
  if (videoJsonLd) {
    jsonLdSchemas.push(videoJsonLd);
  }

  return (
    <div style={{ 
      background: '#030b17', 
      minHeight: '100vh', 
      color: '#fff', 
      fontFamily: "'Futura', 'Futura PT', 'Jost', 'Outfit', system-ui, sans-serif",
      position: 'relative',
      overflowX: 'clip'
    }}>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(jsonLdSchemas) }}
      />
      {/* IMMERSIVE BACKGROUND BLUR EFFECT */}
      <div style={{
        position: 'absolute',
        top: 0, left: 0, right: 0,
        height: '90vh',
        background: `url('${activePosterUrl}') center/cover no-repeat`,
        opacity: 0.25,
        filter: 'blur(80px) saturate(150%)',
        zIndex: 0,
        pointerEvents: 'none',
        maskImage: 'linear-gradient(to bottom, black 0%, transparent 100%)',
        WebkitMaskImage: 'linear-gradient(to bottom, black 0%, transparent 100%)'
      }} />

      <div style={{ position: 'relative', zIndex: 10 }}>
        <header style={{ padding: '25px 4%', display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '20px', width: '100%' }}>
          <Link href="/" className="back-btn" style={{ display: 'inline-flex', alignItems: 'center', gap: '10px', padding: '10px 24px', background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.08)', borderRadius: '30px', textDecoration: 'none', color: '#fff', fontWeight: 500, fontSize: '0.9rem', letterSpacing: '1px', transition: 'all 0.3s cubic-bezier(0.16, 1, 0.3, 1)', backdropFilter: 'blur(12px)', boxShadow: '0 10px 30px rgba(0,0,0,0.3)' }}>
            <span style={{ fontSize: '1.2rem' }}>←</span> <span style={{ opacity: 0.9 }}>Back</span>
          </Link>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flex: 1, minWidth: 0 }}>
             <span style={{ background: 'linear-gradient(135deg, rgba(242,100,34,0.2), rgba(242,100,34,0.05))', color: '#f26422', padding: '6px 12px', borderRadius: '8px', fontSize: '0.75rem', fontWeight: 600, letterSpacing: '1.5px', border: '1px solid rgba(242,100,34,0.3)', boxShadow: '0 0 15px rgba(242,100,34,0.2)', whiteSpace: 'nowrap', flexShrink: 0 }}>
               {getWatchHeaderBadge(watchMediaKind)}
             </span>
             <p style={{ fontSize: 'clamp(1rem, 3.5vw, 1.3rem)', fontWeight: 700, margin: 0, minWidth: 0, display: '-webkit-box', WebkitLineClamp: 1, WebkitBoxOrient: 'vertical', overflow: 'hidden', textShadow: '0 2px 10px rgba(0,0,0,0.8)' }}>
               {course.title ? course.title.replace(/&amp;/g, '&') : ''}
             </p>
          </div>
        </header>

        <div style={{ maxWidth: '1600px', margin: '0 auto', padding: '10px 4% 60px' }}>
          {isCoursePrivate && (
            <div style={{
              marginBottom: '18px',
              padding: '12px 18px',
              borderRadius: '12px',
              background: 'rgba(251, 191, 36, 0.12)',
              border: '1px solid rgba(251, 191, 36, 0.4)',
              color: '#fde68a',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: '12px',
              fontSize: '0.88rem',
              fontWeight: 700,
            }}>
              <span>
                🔒 PRIVATE TESTING PREVIEW — This course is hidden from public learners until switched back to Public in Admin.
              </span>
              {isCourseAdminRole(user?.role) && (
                <Link
                  href={`/admin/courses/${course.id}`}
                  style={{
                    color: '#fbbf24',
                    textDecoration: 'underline',
                    fontWeight: 800,
                    fontSize: '0.84rem',
                  }}
                >
                  Manage Visibility in Admin →
                </Link>
              )}
            </div>
          )}

          <div className="watch-grid">
           
           {/* MAIN PLAYER AREA / OTT LOCK GATEWAY */}
           <div id="player-container" style={{ minWidth: 0, width: '100%' }}>
             
             {gateState.mode !== 'UNLOCKED' ? (
                /* PREMIUM OTT DYNAMIC LOCK OVERLAY: LOGIN-FIRST FOR GUESTS, UPGRADE FOR LOWER TIERS */
                <div style={{ 
                  position: 'relative', 
                  aspectRatio: '16/9',
                  minHeight: '200px',
                  width: '100%', 
                  borderRadius: '12px', 
                  overflow: 'hidden', 
                  boxShadow: '0 20px 50px rgba(0,0,0,0.5)',
                  background: `linear-gradient(rgba(0,0,0,0.2), rgba(0,0,0,0.55)), url('${activePosterUrl}') center/cover no-repeat`
                }}>
                  <div style={{ 
                    position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, 
                    backdropFilter: 'blur(1px)', display: 'flex', flexDirection: 'column', 
                    justifyContent: 'center', alignItems: 'center', textAlign: 'center', padding: '20px' 
                  }}>
                    
                    {/* GLOWING LOCK CLUSTER */}
                    <div style={{ position: 'relative', marginBottom: '20px' }}>
                       <div style={{ 
                         width: '90px', height: '90px', background: 'rgba(255, 255, 255, 0.08)', 
                         borderRadius: '50%', border: '1px solid rgba(255,255,255,0.15)', 
                         display: 'flex', alignItems: 'center', justifyContent: 'center', 
                         boxShadow: '0 10px 40px rgba(0,0,0,0.5)' 
                       }}>
                          <span style={{ fontSize: '3rem' }}>{gateState.mode === 'LOGIN_REQUIRED' ? '🔑' : '🔒'}</span>
                       </div>
                       <div style={{ 
                         position: 'absolute', bottom: '-5px', right: '-5px', 
                         background: '#f26422', color: '#fff', fontSize: '0.65rem', 
                         fontWeight: 600, padding: '4px 8px', borderRadius: '4px', textTransform: 'uppercase' 
                       }}>
                         {gateState.requiredLevel.replace(/_/g, ' ')}
                       </div>
                    </div>

                    {gateState.mode === 'LOGIN_REQUIRED' ? (
                      <>
                        <h3 style={{ fontSize: '1.8rem', fontWeight: 700, marginBottom: '10px', color: '#fff', textShadow: '0 4px 15px rgba(0,0,0,0.9)' }}>
                          Sign In Required
                        </h3>
                        <p style={{ maxWidth: '470px', color: '#eee', fontSize: '0.95rem', lineHeight: '1.6', marginBottom: '25px', fontWeight: 300, textShadow: '0 2px 10px rgba(0,0,0,0.9)' }}>
                          This <strong style={{ color: 'var(--primary)', fontWeight: 600 }}>{gateState.requiredLevel.replace(/_/g, ' ')}</strong> content requires an account. Sign in so we can verify your plan (Free, Gold, or Platinum) and grant access automatically.
                        </p>
                        <div style={{ display: 'flex', gap: '15px', flexWrap: 'wrap', justifyContent: 'center' }}>
                          <Link href={buildWatchAuthHref('/login', watchReturnPath)} style={{ 
                            background: 'linear-gradient(135deg, #f26422 0%, #ff8c53 100%)', 
                            color: '#fff', textDecoration: 'none', padding: '14px 30px', 
                            borderRadius: '30px', fontWeight: 700, fontSize: '0.9rem', 
                            letterSpacing: '0.8px', boxShadow: '0 10px 30px rgba(242,100,34,0.35)'
                          }}>
                            🔑 SIGN IN TO CONTINUE
                          </Link>
                          <Link href={buildWatchAuthHref('/register', watchReturnPath)} style={{ 
                            background: 'rgba(255,255,255,0.12)', border: '1px solid rgba(255,255,255,0.22)',
                            color: '#fff', textDecoration: 'none', padding: '14px 26px', 
                            borderRadius: '30px', fontWeight: 600, fontSize: '0.9rem', 
                            letterSpacing: '0.5px', backdropFilter: 'blur(10px)'
                          }}>
                            ✨ CREATE FREE ACCOUNT
                          </Link>
                          {(course as any).trailerUrl && (
                            <TrailerPlayer trailerUrl={(course as any).trailerUrl} title={course.title} />
                          )}
                        </div>
                      </>
                    ) : (
                      <>
                        <h3 style={{ fontSize: '1.8rem', fontWeight: 700, marginBottom: '10px', color: '#fff', textShadow: '0 4px 15px rgba(0,0,0,0.9)' }}>
                          Upgrade Required
                        </h3>
                        <p style={{ maxWidth: '470px', color: '#eee', fontSize: '0.95rem', lineHeight: '1.6', marginBottom: '25px', fontWeight: 300, textShadow: '0 2px 10px rgba(0,0,0,0.9)' }}>
                          You are currently on the <strong style={{ color: '#fbbf24', fontWeight: 700 }}>{gateState.currentPlan.replace(/_/g, ' ')}</strong> plan. This content requires <strong style={{ color: 'var(--primary)', fontWeight: 600 }}>{gateState.requiredLevel.replace(/_/g, ' ')}</strong> membership.
                          {gateState.requiredLevel === 'PAID' ? ' You can purchase individual lifetime access below.' : ' Upgrade your plan instantly to unlock access.'}
                        </p>
                        <div style={{ display: 'flex', gap: '15px', flexWrap: 'wrap', justifyContent: 'center' }}>
                           <Link href="/subscribe" style={{ 
                             background: 'linear-gradient(135deg, #f26422 0%, #ff8c53 100%)', 
                             color: '#fff', textDecoration: 'none', padding: '14px 30px', 
                             borderRadius: '30px', fontWeight: 600, fontSize: '0.9rem', 
                             letterSpacing: '1px', boxShadow: '0 10px 30px rgba(242,100,34,0.3)',
                             transition: 'transform 0.2s'
                           }}>
                             🚀 UPGRADE PLAN NOW
                           </Link>
                           
                           <Link href={`/checkout/${courseId}`} style={{ 
                             background: 'rgba(255,255,255,0.12)', border: '1px solid rgba(255,255,255,0.2)',
                             color: '#fff', textDecoration: 'none', padding: '14px 30px', 
                             borderRadius: '30px', fontWeight: 600, fontSize: '0.9rem', 
                             letterSpacing: '1px', backdropFilter: 'blur(10px)', boxShadow: '0 10px 30px rgba(0,0,0,0.4)',
                             transition: 'transform 0.2s'
                           }}>
                             🏷️ BUY SEPARATELY (₹{course.price || 299})
                           </Link>
                            {(course as any).trailerUrl && (
                              <TrailerPlayer trailerUrl={(course as any).trailerUrl} title={course.title} />
                            )}
                        </div>
                      </>
                    )}

                  </div>
                </div>
              ) : (
               /* ULTRA PREMIUM CINEMATIC PLAYER WITH AMBILIGHT AND OVERLAYS */
               <CinematicPlayer 
                 url={playerUrl} 
                 poster={activeEpisode?.thumbnailUrl || course.thumbnailUrl || undefined} 
                 episodeId={activeEpisode?.id}
                 courseId={course.id}
                 markers={combinedMarkers}
                 nextEpisodeUrl={nextEpUrl}
                 nextEpisodeTitle={nextEpTitle}
                 initialPosition={initialPosition}
                 subtitleUrl={(activeEpisode as any)?.subtitleUrl || undefined}
                 autoPlay={searchParams.play === '1'}
                 mediaKind={watchMediaKind}
                 />
              )}

              {/* INNOVATIVE SANSKRIT LEARNING TOOLS */}
              <SanskritScriptSwitcher isEnabled={isScriptSwitcherEnabled} />
              <AiPronunciationAssistant isEnabled={isAiPronunciationEnabled} />
              <div style={{ marginTop: '15px' }}><SanskritStreakWidget isEnabled={true} /></div>
             
             {/* CONTENT METADATA & ACTIONS (GLASSMORPHIC) - target of the home banner's "More Info" */}
             <div id="course-details" style={{ 
               scrollMarginTop: '90px',
               marginTop: '30px', 
               background: 'rgba(255,255,255,0.02)', 
               borderRadius: '16px', 
               padding: '30px', 
               border: '1px solid rgba(255,255,255,0.05)', 
               boxShadow: '0 20px 40px rgba(0,0,0,0.4), inset 0 1px 0 rgba(255,255,255,0.1)' 
             }}>
                {/* CINEMATIC DOT-SEPARATED METADATA (JioCinema / Hotstar style) */}
                <div style={{ 
                  display: 'flex', 
                  flexWrap: 'wrap',
                  alignItems: 'center', 
                  gap: '10px', 
                  fontSize: '0.95rem', 
                  fontWeight: 400, 
                  color: '#aaa', 
                  marginBottom: '15px',
                  letterSpacing: '0.5px' 
                }}>
                   <MatchBadge courseId={course.id} />
                   <span style={{ color: '#444', fontSize: '0.7rem' }}>●</span>
                   <span>HD</span>
                   <span style={{ color: '#444', fontSize: '0.7rem' }}>●</span>
                   <span style={{ 
                     background: 'var(--primary)', 
                     color: '#fff', 
                     padding: '2px 8px', 
                     borderRadius: '4px', 
                     fontSize: '0.75rem', 
                     fontWeight: 600,
                     letterSpacing: '0.5px' 
                   }}>
                     {course.accessLevel?.replace('_', ' ')}
                   </span>
                   {course.category && (
                     <>
                       <span style={{ color: '#444', fontSize: '0.7rem' }}>●</span>
                       <span style={{ color: '#888' }}>{course.category ? course.category.replace(/&amp;/g, '&') : ''}</span>
                     </>
                   )}
                </div>

                {/* MAIN COURSE TITLE - GRADIENT WOW EFFECT */}
                <h1 className="watch-title" style={{
                  fontSize: 'clamp(1.8rem, 2.6vw, 2.5rem)',
                  fontWeight: 700,
                  letterSpacing: '-0.8px',
                  lineHeight: 1.2,
                  marginBottom: '15px',
                  background: 'linear-gradient(to right, #ffffff, #b0b8c7)',
                  WebkitBackgroundClip: 'text',
                  WebkitTextFillColor: 'transparent',
                  textShadow: '0 10px 30px rgba(0,0,0,0.5)'
                }}>
                  {course.title ? course.title.replace(/&amp;/g, '&') : ''}
                </h1>

                {/* ACTIVE EPISODE SUBTITLE (If viewing specific sequence) */}
                {activeEpisode && activeEpisode.title !== course.title && (
                  <h3 className="active-episode-title" style={{ 
                    fontSize: 'clamp(1.2rem, 1.6vw, 1.5rem)', 
                    fontWeight: 600, 
                    color: 'var(--primary)', 
                    margin: '0 0 20px 0', 
                    letterSpacing: '-0.5px',
                    display: 'flex',
                    flexWrap: 'wrap',
                    alignItems: 'center',
                    gap: '12px'
                  }}>
                    <span style={{ 
                      fontSize: '0.85rem', 
                      background: 'rgba(242,100,34,0.15)', 
                      padding: '4px 10px', 
                      borderRadius: '6px', 
                      border: '1px solid rgba(242,100,34,0.3)',
                      color: '#fff',
                      textShadow: 'none',
                      boxShadow: '0 4px 10px rgba(242,100,34,0.2)'
                    }}>{isGameContent ? 'ACTIVITY' : 'EPISODE'}</span>
                    {activeEpisode.title ? activeEpisode.title.replace(/&amp;/g, '&') : ''}
                  </h3>
                )}

                {/* EPISODE SYNOPSIS & TIMESTAMPS (TIMESTAMPS ONLY FOR VIDEO/AUDIO MODULES) */}
                {!isGameContent && activeEpisode?.description && activeEpisode.description.trim() !== 'Lesson episode module.' && (
                  <div style={{
                    marginTop: '20px',
                    marginBottom: '20px',
                    padding: '16px 20px',
                    background: 'rgba(255, 255, 255, 0.02)',
                    borderRadius: '12px',
                    border: '1px solid rgba(255, 255, 255, 0.06)'
                  }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                      <div style={{ fontSize: '0.78rem', color: '#f26422', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.8px' }}>
                        {showEpisodeTimestamps ? '📋 Episode Details & Timestamps' : '📖 Module Details'}
                      </div>
                      {showEpisodeTimestamps && user?.role === 'ADMIN' && activeEpisode?.id && (
                        <Link 
                          href={`/admin/episodes/${activeEpisode.id}`} 
                          target="_blank"
                          style={{ fontSize: '0.75rem', color: '#aaa', textDecoration: 'none', background: 'rgba(255,255,255,0.06)', padding: '3px 8px', borderRadius: '4px', border: '1px solid rgba(255,255,255,0.1)' }}
                        >
                          ✏️ Edit Timestamps
                        </Link>
                      )}
                    </div>
                    {showEpisodeTimestamps ? (
                      <InteractiveTimestampText
                        text={activeEpisode.description.replace(/&amp;/g, '&')}
                        style={{ color: 'rgba(255,255,255,0.85)', fontSize: '1rem', lineHeight: '1.7', fontWeight: 300 }}
                      />
                    ) : (
                      <p style={{ color: 'rgba(255,255,255,0.85)', fontSize: '1rem', lineHeight: '1.7', fontWeight: 300, margin: 0 }}>
                        {activeEpisode.description.replace(/&amp;/g, '&')}
                      </p>
                    )}
                  </div>
                )}

                {/* YOUTUBE-STYLE CHAPTERS & KEY MOMENTS PANEL (VIDEO/AUDIO ONLY) */}
                {showEpisodeTimestamps && extractedChapters.length > 0 && (
                  <VideoChaptersList chapters={extractedChapters} courseTitle={course.title} />
                )}

                {/* COURSE OVERVIEW DESCRIPTION */}
                {realDescription(course.description) && (
                  <div className="watch-description" style={{ 
                    color: 'rgba(255,255,255,0.7)', 
                    lineHeight: '1.7', 
                    maxWidth: '850px', 
                    fontSize: '1.05rem',
                    fontWeight: 300,
                    marginTop: '20px',
                    marginBottom: '30px',
                    wordWrap: 'break-word',
                    overflowWrap: 'break-word',
                    wordBreak: 'break-word'
                  }}>
                    {showEpisodeTimestamps ? (
                      <InteractiveTimestampText text={realDescription(course.description).replace(/&amp;/g, '&')} />
                    ) : (
                      <p style={{ margin: 0, whiteSpace: 'pre-line' }}>
                        {realDescription(course.description).replace(/&amp;/g, '&')}
                      </p>
                    )}
                  </div>
                )}
                
                <CourseEngagement courseId={course.id} initialNote={noteContent}>
                  <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '12px' }}>
                     
                     {/* DYNAMIC BOOKMARK TOGGLE */}
                     <WatchlistButton courseId={course.id} initialStatus={isBookmarked} />

                     {/* DYNAMIC SENTIMENT TRACKING */}
                     <CourseRating courseId={course.id} initialRating={myRating} initialLikesCount={likesCount} />

                     {/* COMPILING DOWNSTREAM TRIGGERS - ONLY SHOWN WHEN LOGGED IN (OR LIVE GAME BADGE) */}
                     {isGameContent ? (
                       <div style={{ marginLeft: 'auto' }}>
                         <div 
                           style={{ 
                             display: 'inline-flex', 
                             alignItems: 'center', 
                             flexWrap: 'wrap',
                             gap: '8px', 
                             padding: '7px 16px', 
                             borderRadius: '24px', 
                             background: 'linear-gradient(135deg, rgba(147, 51, 234, 0.16) 0%, rgba(79, 70, 229, 0.2) 100%)', 
                             border: '1px solid rgba(147, 51, 234, 0.45)', 
                             boxShadow: '0 4px 15px rgba(147, 51, 234, 0.2)' 
                           }} 
                           title="Live interactive game (online play) cannot be downloaded (In-app download)"
                         >
                           <span style={{ 
                             display: 'inline-flex', 
                             alignItems: 'center', 
                             gap: '6px', 
                             color: '#e9d5ff', 
                             fontSize: '0.82rem', 
                             fontWeight: 500, 
                             letterSpacing: '0.3px' 
                           }}>
                             <span style={{ fontSize: '1rem' }}>🎮</span> Live Interactive Game (Online Play)
                           </span>
                           <span style={{ 
                             color: 'rgba(240, 231, 255, 0.95)', 
                             background: 'rgba(0, 0, 0, 0.35)', 
                             border: '1px solid rgba(168, 85, 247, 0.35)', 
                             padding: '2px 9px', 
                             borderRadius: '12px', 
                             fontSize: '0.73rem', 
                             fontWeight: 400, 
                             letterSpacing: '0.2px' 
                           }}>
                             Cannot be downloaded (In-app download)
                           </span>
                         </div>
                       </div>
                     ) : (
                       !isLocked && user && (
                         <div style={{ marginLeft: 'auto' }}>
                           <DownloadButton 
                              videoUrl={playerUrl} 
                              courseTitle={course.title}
                              episodeTitle={activeEpisode?.title}
                              courseId={course.id}
                              episodeId={activeEpisode?.id}
                              thumbnailUrl={activePosterUrl}
                              contentType={course.contentType}
                              category={course.category}
                              isLoggedIn={true}
                            />
                         </div>
                       )
                     )}
                  </div>
                </CourseEngagement>

                {/* HOTSTAR STYLE EPISODES DISPLAY - ONLY RENDERS FOR MULTI-EPISODE SERIES AS PER USER REQUEST */}
                {course.episodes.length > 1 && (() => {
                  const processedEpisodes = course.episodes.map((ep) => {
                    const locked = !(previewBypass || hasEpisodeAccess(user, course.accessLevel, ep.accessLevel, course?.id));
                    return {
                      ...ep,
                      contentType: (ep as any).contentType || null,
                      // Never leak direct CDN video or audio URLs to unauthorized visitors
                      videoUrl: locked ? '' : attachPreviewQuery(playableMediaUrl(ep.id, ep.videoUrl)),
                      audioUrl: locked ? '' : attachPreviewQuery(playableMediaUrl(ep.id, ep.audioUrl)),
                      isActive: activeEpisode?.id === ep.id,
                      isLocked: locked,
                      durationStr: ep.duration ? `${Math.floor(ep.duration / 60)}m ${ep.duration % 60}s` : ''
                    };
                  });

                  return (
                    <div style={{ marginTop: '40px', borderTop: '1px solid rgba(255,255,255,0.1)', paddingTop: '30px', marginBottom: '40px' }}>
                       <h3 style={{ fontSize: '1.6rem', fontWeight: 600, marginBottom: '25px', color: '#fff', display: 'flex', alignItems: 'center', gap: '10px' }}>
                          <span>{isGameContent ? '🎮' : '📺'}</span> {isGameContent ? 'Game Activities' : 'Episodes'} ({course.episodes.length})
                       </h3>
                       
                       <EpisodeListExpander 
                         episodes={processedEpisodes} 
                         courseId={courseId} 
                         courseTitle={course.title}
                         courseThumbnail={course.thumbnailUrl} 
                         contentType={course.contentType}
                         category={course.category}
                         room={room}
                         previewToken={activePreviewParam}
                         isLoggedIn={!!user}
                       />
                    </div>
                  );
                })()}
                
                 <ReviewSystem courseId={course.id} reviews={course.reviews || []} />
             </div>
           </div>

           {/* STICKY NOTE SIDEBAR INTEGRATION (GLASSMORPHIC TWEAKS) */}
           <div style={{ display: 'flex', flexDirection: 'column', gap: '25px', minWidth: 0 }}>
              <div style={{ position: 'sticky', top: '20px' }}>
                <CohortIndicator episodeId={activeEpisode?.id || ''} />
                <WatchNotesManager
                  courseId={course.id}
                  courseTitle={course.title}
                  initialNote={noteContent}
                  mediaKind={watchMediaKind}
                  isLoggedIn={Boolean(user)}
                />

                {/* RESPONSIVE UNLOCK GATEWAY */}
                <div style={{ marginTop: '25px' }}>
                  <AssessmentGate courseId={course.id} mediaKind={watchMediaKind} />
                </div>
              </div>
           </div>

        </div>

        {/* RECOMMENDED COURSES / MORE LIKE THIS */}
        {recommendedCourses.length > 0 && (
          <section style={{ 
            marginTop: '60px', 
            paddingTop: '40px', 
            borderTop: '1px solid rgba(255, 255, 255, 0.08)' 
          }}>
            <div style={{ 
              display: 'flex', 
              alignItems: 'center', 
              justifyContent: 'space-between', 
              flexWrap: 'wrap', 
              gap: '15px', 
              marginBottom: '26px' 
            }}>
              <div>
                <div style={{ 
                  display: 'inline-flex', 
                  alignItems: 'center', 
                  gap: '6px', 
                  fontSize: '0.78rem', 
                  fontWeight: 600, 
                  textTransform: 'uppercase', 
                  letterSpacing: '0.08em', 
                  color: 'var(--primary, #f26422)',
                  marginBottom: '6px'
                }}>
                  <Sparkles size={14} />
                  <span>Curated For You</span>
                </div>
                <h2 style={{ 
                  fontSize: 'clamp(1.4rem, 2vw, 1.85rem)', 
                  fontWeight: 700, 
                  color: '#fff', 
                  margin: 0,
                  letterSpacing: '-0.02em',
                  display: 'flex',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: '10px'
                }}>
                  More Like This
                  {course.category && (
                    <span style={{ 
                      fontSize: '0.82rem', 
                      fontWeight: 400, 
                      color: '#94a3b8', 
                      background: 'rgba(255,255,255,0.06)', 
                      padding: '4px 12px', 
                      borderRadius: '20px',
                      border: '1px solid rgba(255,255,255,0.08)'
                    }}>
                      {course.category}
                    </span>
                  )}
                </h2>
              </div>

              {course.category && (
                <Link 
                  href={`/search?category=${encodeURIComponent(course.category)}`}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    fontSize: '0.82rem',
                    fontWeight: 500,
                    color: 'var(--primary, #f26422)',
                    textDecoration: 'none',
                    padding: '8px 16px',
                    borderRadius: '8px',
                    background: 'rgba(242, 100, 34, 0.08)',
                    border: '1px solid rgba(242, 100, 34, 0.25)',
                    transition: 'all 0.2s ease'
                  }}
                  className="rec-view-all-btn"
                >
                  <span>Explore All in {course.category}</span>
                  <ArrowRight size={14} />
                </Link>
              )}
            </div>

            <div style={{ 
              display: 'grid', 
              gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', 
              gap: '24px' 
            }}>
              {recommendedCourses.map((rec: any) => {
                const isSameCat = rec.category && course.category && rec.category.toLowerCase() === course.category.toLowerCase();
                const unitCount = rec._count?.episodes ?? rec.episodes?.length ?? 0;
                
                let contentTypeBadge = '📺 Video';
                if (rec.contentType === 'AUDIOBOOK') contentTypeBadge = '🎧 Audiobook';
                else if (rec.contentType === 'PODCAST') contentTypeBadge = '🎙️ Podcast';
                else if (rec.contentType === 'GAME') contentTypeBadge = '🎮 Game';
                else if (rec.contentType === 'EBOOK') contentTypeBadge = '📖 E-Book';
                else if (rec.contentType === 'PROGRAM') contentTypeBadge = '📜 Program';

                return (
                  <Link 
                    key={rec.id} 
                    href={`/watch/${rec.id}`}
                    style={{ textDecoration: 'none', color: 'inherit', display: 'block' }}
                  >
                    <div 
                      className="rec-course-card"
                      style={{ 
                        background: 'linear-gradient(180deg, rgba(15, 23, 42, 0.75) 0%, rgba(10, 15, 29, 0.9) 100%)', 
                        border: '1px solid rgba(255, 255, 255, 0.08)', 
                        borderRadius: '16px', 
                        overflow: 'hidden', 
                        height: '100%',
                        display: 'flex',
                        flexDirection: 'column',
                        transition: 'all 0.3s cubic-bezier(0.16, 1, 0.3, 1)',
                        position: 'relative'
                      }}
                    >
                      {/* THUMBNAIL */}
                      <div style={{ position: 'relative', paddingTop: '56.25%', background: '#090d16', overflow: 'hidden' }}>
                        <SeoImage
                          src={rec.thumbnailUrl || '/assets/Ayodhyakanda.jpg'}
                          alt={normalizeImageAlt((rec as any).imageAlt, rec.title, rec.category)}
                          fill
                          sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 310px"
                          className="rec-card-thumb"
                          style={{
                            objectFit: 'cover',
                            transition: 'transform 0.4s ease',
                          }}
                        />
                        <div style={{
                          position: 'absolute',
                          inset: 0,
                          background: 'linear-gradient(180deg, rgba(0,0,0,0.1) 0%, rgba(0,0,0,0.65) 100%)'
                        }} />

                        {/* ACCESS BADGE */}
                        <div style={{ 
                          position: 'absolute', 
                          top: '10px', 
                          right: '10px', 
                          background: 'rgba(2, 6, 14, 0.85)', 
                          backdropFilter: 'blur(8px)', 
                          border: '1px solid rgba(255,255,255,0.15)', 
                          padding: '3px 8px', 
                          borderRadius: '6px', 
                          fontSize: '0.62rem', 
                          fontWeight: 600, 
                          color: rec.accessLevel === 'FREE' ? '#4ade80' : rec.accessLevel?.includes('PLATINUM') ? '#e5e4e2' : '#fbbf24',
                          letterSpacing: '0.5px'
                        }}>
                          {rec.accessLevel === 'FREE' ? '🟢 FREE' : rec.accessLevel?.includes('PLATINUM') ? '⚪ PLATINUM' : '🟡 GOLD'}
                        </div>

                        {/* CONTENT TYPE BADGE */}
                        <div style={{ 
                          position: 'absolute', 
                          bottom: '10px', 
                          left: '10px', 
                          background: 'rgba(0, 0, 0, 0.75)', 
                          backdropFilter: 'blur(6px)', 
                          padding: '3px 8px', 
                          borderRadius: '6px', 
                          fontSize: '0.65rem', 
                          fontWeight: 500, 
                          color: '#e2e8f0',
                          border: '1px solid rgba(255,255,255,0.1)'
                        }}>
                          {contentTypeBadge}
                        </div>

                        {/* MATCH REASON BADGE */}
                        {isSameCat && (
                          <div style={{ 
                            position: 'absolute', 
                            top: '10px', 
                            left: '10px', 
                            background: 'rgba(242, 100, 34, 0.9)', 
                            color: '#fff',
                            padding: '2px 7px', 
                            borderRadius: '4px', 
                            fontSize: '0.6rem', 
                            fontWeight: 600, 
                            letterSpacing: '0.3px',
                            boxShadow: '0 2px 8px rgba(242, 100, 34, 0.4)'
                          }}>
                            SAME CATEGORY
                          </div>
                        )}
                      </div>

                      {/* DETAILS */}
                      <div style={{ padding: '16px 18px', flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
                        <div>
                          <div style={{ 
                            fontSize: '0.68rem', 
                            color: '#38bdf8', 
                            fontWeight: 500, 
                            textTransform: 'uppercase', 
                            marginBottom: '6px', 
                            letterSpacing: '0.5px',
                            whiteSpace: 'nowrap',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis'
                          }}>
                            {rec.category || 'Curated Content'}
                          </div>
                          <h3 style={{ 
                            fontSize: '0.98rem', 
                            fontWeight: 600, 
                            margin: '0 0 8px 0', 
                            color: '#fff', 
                            lineHeight: '1.4', 
                            height: '40px', 
                            overflow: 'hidden', 
                            textOverflow: 'ellipsis', 
                            display: '-webkit-box', 
                            WebkitLineClamp: 2, 
                            WebkitBoxOrient: 'vertical' 
                          }}>
                            {rec.title}
                          </h3>
                        </div>

                        <div style={{ 
                          display: 'flex', 
                          justifyContent: 'space-between', 
                          alignItems: 'center', 
                          marginTop: '14px', 
                          fontSize: '0.75rem', 
                          color: '#94a3b8', 
                          fontWeight: 300,
                          borderTop: '1px solid rgba(255,255,255,0.06)', 
                          paddingTop: '12px' 
                        }}>
                          <span>{unitCount} {unitCount === 1 ? 'Unit' : 'Units'}</span>
                          <span style={{ 
                            color: 'var(--primary, #f26422)', 
                            fontWeight: 600, 
                            display: 'inline-flex', 
                            alignItems: 'center', 
                            gap: '4px' 
                          }}>
                            EXPLORE <ArrowRight size={12} />
                          </span>
                        </div>
                      </div>
                    </div>
                  </Link>
                );
              })}
            </div>
          </section>
        )}

          <CategoryFaqSection
            title="Course Access & Learning FAQ"
            subtitle={`Quick answers about streaming and learning "${course.title.replace(/&amp;/g, '&')}" from home.`}
            items={watchFaqs}
          />
        </div>
      </div>
    </div>
  );
}
