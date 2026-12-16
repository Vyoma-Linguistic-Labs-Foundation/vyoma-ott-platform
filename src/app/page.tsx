import type { Metadata } from 'next';
import Link from 'next/link';
import CourseRow from './components/CourseRow';
import NavBar from './components/NavBar';
import SearchBar from './components/SearchBar';
import PersonalizedHero from './components/PersonalizedHero';
import PersonalRows from './components/PersonalRows';
import SearchBoostedList from './components/SearchBoostedList';
import { getFeaturedSlider, getTrendingNow } from './actions/analytics';
import prisma from '@/lib/prisma';
import { isProductionBuild } from '@/lib/build-phase';
import { getSystemSettingsMap } from '@/lib/settings';
import SponsorSlider from './components/SponsorSlider';
import SubhashitaWidget from './components/SubhashitaWidget';
import FeatureShowcase from './components/FeatureShowcase';
import Footer from './components/Footer';
import ComingSoonRow from './components/ComingSoonRow';
import HomeTestimonials from './components/HomeTestimonials';
import { getActiveUpcomingReleases, getApprovedTestimonials } from '@/lib/growth';
import HomeScrollRestoration from './components/HomeScrollRestoration';
import SeoImage from './components/SeoImage';
import { buildPageMetadata } from '@/lib/seo-schema';
import { resolveCategoryLanding } from '@/lib/seo-categories';
import { resolveEffectiveContentType } from '@/lib/content-classification';
import { dedupeAliasCourses } from '@/lib/course-redirects';
import { PlayCircle, Search as SearchIcon, Sparkles, Flame, CreditCard, LayoutTemplate, Smile, Headphones, Gift, BookOpen, Star, Mic, Video, Gamepad2 } from 'lucide-react';
import EmojiIcon from '@/app/components/EmojiIcon';

export const metadata: Metadata = {
  ...buildPageMetadata({
    title: 'Vyoma Sanskrit OTT — Digital Sanskrit & Sanskrit From Home',
    description:
      'Stream Srimad Valmiki Ramayana, Mahabharata, Sanskrit bhajans, audiobooks & e-books on Digital Sanskrit, or learn grammar and earn certificates via Sanskrit From Home.',
    path: '/',
    keywords: [
      'Digital Sanskrit',
      'Sanskrit From Home',
      'Sanskrit OTT streaming',
      'Ramayana Mahabharata Bhajans',
      'online Sanskrit courses certification',
    ],
  }),
  title: {
    absolute: 'Vyoma Sanskrit OTT — Digital Sanskrit & Sanskrit From Home',
  },
};

// In-memory cache for high-frequency homepage read queries (60s TTL)
let cachedSections: { data: any[]; expiresAt: number } | null = null;
let cachedChannels: { data: any[]; expiresAt: number } | null = null;
let cachedFooterMenus: { data: any[]; expiresAt: number } | null = null;
let cachedSponsors: { data: any[]; expiresAt: number } | null = null;
const CACHE_TTL_MS = 60 * 1000;

// Direct safe SQL conduit bypassing Prisma cached TS model definition locks
async function getSafeHomepageSections(): Promise<any[]> {
  const now = Date.now();
  if (cachedSections && cachedSections.expiresAt > now) {
    return cachedSections.data;
  }
  try {
    const raw = await prisma.homepageSection.findMany({
      where: { active: true },
      orderBy: { order: 'asc' }
    });
    const data = Array.isArray(raw) ? raw : [];
    cachedSections = { data, expiresAt: now + CACHE_TTL_MS };
    return data;
  } catch (e) {
    console.error("Failed reading layout sections via SQL:", e);
    return cachedSections ? cachedSections.data : [];
  }
}

async function getSafeHomepageChannels(): Promise<any[]> {
  const now = Date.now();
  if (cachedChannels && cachedChannels.expiresAt > now) {
    return cachedChannels.data;
  }
  try {
    let raw = await prisma.homepageChannel.findMany({ 
      where: { active: true },
      orderBy: { order: 'asc' } 
    });
    
    if (!Array.isArray(raw) || raw.length === 0) {
      const defaults = [
        { id: 'chan_1', name: 'Originals', url: '/genre/Vyoma-Originals', icon: '🔥', order: 10 },
        { id: 'chan_2', name: 'Sanskrit for Kids', url: '/genre/Kids', icon: '🧸', order: 20 },
        { id: 'chan_3', name: 'Sanskrit Audio', url: '/audiobook', icon: '🎧', order: 30 },
        { id: 'chan_4', name: 'E-Book Shelf', url: '/ebook', icon: '📖', order: 40 },
        { id: 'chan_5', name: 'Fun & Games', url: '/game', icon: '🎮', order: 50 }
      ];
      for (const c of defaults) {
        await prisma.homepageChannel.upsert({
          where: { id: c.id },
          update: {},
          create: { id: c.id, name: c.name, url: c.url, icon: c.icon, order: c.order, active: true }
        });
      }
      raw = await prisma.homepageChannel.findMany({ 
        where: { active: true },
        orderBy: { order: 'asc' } 
      });
    }
    const data = Array.isArray(raw) ? raw : [];
    cachedChannels = { data, expiresAt: now + CACHE_TTL_MS };
    return data;
  } catch (e) {
    console.error("Failed reading layout channels:", e);
    return cachedChannels ? cachedChannels.data : [];
  }
}

async function seedSafeSections() {
  try {
     const now = new Date().toISOString();
     const seeds = [
       { id: 'row1', title: 'Must Read E-Books', category: 'E-books', order: 10, active: 1 },

       { id: 'row2', title: 'Evergreen Epics & Puranas', category: 'Evergreen Epics & Puranas', order: 20, active: 1 },
       { id: 'row3', title: 'Audiobooks & Podcasts', category: 'Devotional', order: 30, active: 1 },
       { id: 'row4', title: 'Popular Videos', category: 'Bhakti Bhava Lahari', order: 40, active: 1 },
       { id: 'row5', title: 'Interactive Games', category: 'Games & Activities', order: 50, active: 1 },
       { id: 'row6', title: 'Sanskrit for Kids', category: 'Kids', order: 60, active: 1 }
     ];
     for(const section of seeds) {
       await prisma.homepageSection.upsert({
         where: { id: section.id },
         update: {},
         create: {
           id: section.id,
           title: section.title,
           category: section.category,
           order: section.order,
           active: section.active === 1
         }
       });
     }
  } catch(e) { console.error("Seeding fallback failed:", e); }
}

async function getSafeSponsors(): Promise<{ data: any[]; error: string | null }> {
  const now = Date.now();
  if (cachedSponsors && cachedSponsors.expiresAt > now) {
    return { data: cachedSponsors.data, error: null };
  }
  try {
    const raw = await prisma.sponsor.findMany({ orderBy: { createdAt: 'desc' } });
    cachedSponsors = { data: raw, expiresAt: now + CACHE_TTL_MS };
    return { data: raw, error: null };
  } catch (e: any) {
    return { data: cachedSponsors ? cachedSponsors.data : [], error: e.message };
  }
}

async function getSafeFooterMenus(): Promise<any[]> {
  const now = Date.now();
  if (cachedFooterMenus && cachedFooterMenus.expiresAt > now) {
    return cachedFooterMenus.data;
  }
  try {
    let menus = await prisma.navigationMenu.findMany({
      where: { parentId: null, isFooter: true },
      include: { children: { orderBy: { order: 'asc' } } },
      orderBy: { order: 'asc' }
    });

    if (menus.length === 0) {
      const defaultFooters = [
        {
          label: 'Account & Plans',
          order: 20,
          isFooter: true,
          children: {
            create: [
              { label: "Subscribe / Gold", url: "/subscribe", order: 10 },
              { label: "Referral Rewards", url: "/gift", order: 20 },
              { label: "Change Password", url: "/change-password", order: 30 }
            ]
          }
        },
        {
          label: 'Legal & Guidelines',
          order: 30,
          isFooter: true,
          children: {
            create: [
              { label: "Privacy Policy", url: "#", order: 10 },
              { label: "Terms & Conditions", url: "/terms-and-conditions", order: 20 },
              { label: "Refund & Cancellation Policy", url: "/shipping-and-cancellation-and-refund-policy", order: 30 }
            ]
          }
        }
      ];

      for (const f of defaultFooters) {
        await prisma.navigationMenu.create({ data: f });
      }

      menus = await prisma.navigationMenu.findMany({
        where: { parentId: null, isFooter: true },
        include: { children: { orderBy: { order: 'asc' } } },
        orderBy: { order: 'asc' }
      });
    }
    cachedFooterMenus = { data: menus, expiresAt: now + CACHE_TTL_MS };
    return menus;
  } catch (e) {
    console.error("Footer fetch failed:", e);
    return cachedFooterMenus ? cachedFooterMenus.data : [];
  }
}

// The home page is the same for every visitor and cached for 60 s (regenerated in the background).
// Per-visitor parts load in the browser: PersonalRows (continue watching, my list, search and AI
// rows) and the last-search ordering in PersonalizedHero / SearchBoostedList.
export const revalidate = 60;

export default async function HomePage() {
  let dbErrorStr: string | null = null;

  const [
    featuredCourses,
    trendingCourses,
    allCourses,
    dynamicSectionsRaw,
    dynamicChannels,
    sponsorsResult,
    footerMenusData,
    settingsMap,
    upcomingReleases,
    testimonials
  ] = await Promise.all([
    getFeaturedSlider(),
    getTrendingNow(),
    (async () => { 
      try { 
        const raw = await prisma.course.findMany({ 
          where: { isPrivate: false },
          orderBy: { createdAt: 'desc' }, 
          take: 200,
          select: {
            id: true,
            title: true,
            thumbnailUrl: true,
            category: true,
            accessLevel: true,
            contentType: true,
            trailerUrl: true,
            createdAt: true,
            showRibbon: true,
            imageAlt: true,
            episodes: {
              select: { videoUrl: true },
              orderBy: { order: 'asc' },
              take: 2,
            }
          }
        }); 
        return dedupeAliasCourses(raw);
      } catch (e: any) { 
        dbErrorStr = e.message; 
        return []; 
      } 
    })(),
    getSafeHomepageSections(),
    getSafeHomepageChannels(),
    getSafeSponsors(),
    getSafeFooterMenus(),
    getSystemSettingsMap(),
    getActiveUpcomingReleases(8),
    getApprovedTestimonials(6)
  ]);

  if (sponsorsResult.error) dbErrorStr = sponsorsResult.error;
  const sponsors = sponsorsResult.data;

  let dynamicSections = dynamicSectionsRaw;
  let hideDummy = settingsMap.get('HIDE_DUMMY_SPONSORS') === 'true';
  let footerMenus = footerMenusData;
  let hotstarChannelsEnabled = settingsMap.get('FEATURE_HOTSTAR_CHANNELS') !== 'false';

  // The page is cached: if the core queries failed at runtime, fail this regeneration so Next keeps
  // serving the last good copy instead of caching a half-empty page. (During `next build` there is
  // no database; the placeholder is regenerated before the container takes traffic.)
  if (dbErrorStr && !isProductionBuild()) {
    throw new Error(`Home page data unavailable: ${dbErrorStr}`);
  }

  if (dynamicSections.length === 0) {
    await seedSafeSections();
    dynamicSections = await getSafeHomepageSections();
  }

  return (
    <main>
      <NavBar />
      <HomeScrollRestoration />
      <PersonalizedHero items={featuredCourses} />


      <section className="row-container">
        
        {/* SLICK DYNAMIC HOTSTAR STUDIO/GENRE CHANNEL SHELF */}
        {hotstarChannelsEnabled && (
          <div className="channels-shelf">
            <SearchBoostedList texts={dynamicChannels.map((chan: any) => `${chan.name} ${chan.url}`)}>
            {dynamicChannels.map((chan: any) => (
              <Link href={chan.url} key={chan.id} className="channel-card">
                <span className="emoji">
                  {chan.icon?.startsWith('http') || chan.icon?.startsWith('/') ? (
                    <SeoImage src={chan.icon} alt={`${chan.name} channel`} width={80} height={44} className="channel-icon-img" />
                  ) : chan.icon === '🔥' ? (
                    <Flame size={36} color="var(--primary)" />
                  ) : chan.icon === '🧸' ? (
                    <Smile size={36} color="var(--primary)" />
                  ) : chan.icon === '🎧' ? (
                    <Headphones size={36} color="var(--primary)" />
                  ) : chan.icon === '🎁' ? (
                    <Gift size={36} color="var(--primary)" />
                  ) : chan.icon === '✨' ? (
                    <Sparkles size={36} color="var(--primary)" />
                  ) : (
                    <EmojiIcon char={chan.icon} size={36} color="var(--primary)" />
                  )}
                </span>
                <span className="channel-title">{chan.name}</span>
              </Link>
            ))}
            </SearchBoostedList>
          </div>
        )}

        {/* Per-visitor rows (continue watching, my list, search, AI) - loaded in the browser */}
        <PersonalRows />

        {trendingCourses.length > 0 && (
          <div style={{ marginBottom: '25px' }}>
            <CourseRow 
              icon={<Flame size={24} />}
              title="Trending Now"
              viewAllHref="/trending"
              courses={trendingCourses.map(c => ({
                id: c.id, title: c.title, image: c.thumbnailUrl || 'https://placehold.co/300x160', match: undefined, tag: c.accessLevel, createdAt: c.createdAt, showRibbon: c.showRibbon, imageAlt: c.imageAlt, trailerUrl: c.trailerUrl
              }))}
            />
          </div>
        )}

        {/* Upcoming programmes and releases, with "Notify me" (Admin → Growth & Leads) */}
        <ComingSoonRow items={upcomingReleases} />

        {/* 💳 EXCLUSIVE PAID PRODUCTS SHELF */}
        {allCourses.filter(c => c.accessLevel === 'PAID').length > 0 && (
          <div style={{ marginBottom: '25px' }}>
            <CourseRow 
              icon={<CreditCard size={24} />}
              title="Flagship Courses (One-time Buy)"
              viewAllHref="/explore?access=PAID"
              courses={allCourses.filter(c => c.accessLevel === 'PAID').map(c => ({
                id: c.id, 
                title: c.title, 
                image: c.thumbnailUrl || 'https://placehold.co/300x160', 
                match: undefined, 
                tag: c.accessLevel,
                createdAt: c.createdAt,
                showRibbon: c.showRibbon,
                imageAlt: c.imageAlt,
                trailerUrl: c.trailerUrl
              }))}
            />
          </div>
        )}

        {dynamicSections.map((section: any) => {
          const rawCleanTitle = (section.title || '').replace(/📖|🌟|🎙️|📽️|🎮|👶|🌸/g, '').trim();
          const cleanTitle =
            section.id === 'row3' && rawCleanTitle === 'Featured Podcasts'
              ? 'Audiobooks & Podcasts'
              : rawCleanTitle;
          const lowerTitle = cleanTitle.toLowerCase();

          const matching = allCourses.filter(c => {
            const dbCatClean = (c.category || '').replace(/&amp;/g, '&').trim();
            const targetCatClean = (section.category || '').replace(/&amp;/g, '&').trim();
            const effectiveType = resolveEffectiveContentType({
              contentType: c.contentType,
              category: c.category,
              title: c.title,
              episodeUrls: Array.isArray((c as any).episodes) ? (c as any).episodes.map((ep: any) => ep.videoUrl) : [],
            });

            if (lowerTitle.includes('e-book') || lowerTitle.includes('ebook')) {
              return effectiveType === 'EBOOK';
            }
            if (lowerTitle.includes('game')) {
              return effectiveType === 'GAME';
            }
            if (lowerTitle.includes('podcast') || lowerTitle.includes('audiobook')) {
              return effectiveType === 'PODCAST' || effectiveType === 'AUDIOBOOK';
            }
            if (lowerTitle.includes('video')) {
              return effectiveType === 'VIDEO';
            }

            return dbCatClean.toLowerCase().includes(targetCatClean.toLowerCase()) ||
                   targetCatClean.toLowerCase().includes(dbCatClean.toLowerCase()) ||
                   dbCatClean === targetCatClean || 
                   c.category === section.category ||
                   (targetCatClean === 'EBOOK' && effectiveType === 'EBOOK') ||
                   (targetCatClean === 'PODCAST' && effectiveType === 'PODCAST') ||
                   (targetCatClean === 'GAME' && effectiveType === 'GAME');
          });
          
          if (matching.length === 0 && allCourses.length > 5) return null;
          
          let IconToUse = LayoutTemplate;
          const resolvedSectionLanding = resolveCategoryLanding(cleanTitle);
          let rowViewAllHref = resolvedSectionLanding.config
            ? `/genre/${resolvedSectionLanding.config.slug}`
            : `/genre/${encodeURIComponent(cleanTitle.replace(/\s+/g, '-').toLowerCase())}`;
          
          if (lowerTitle.includes('e-book') || lowerTitle.includes('ebook')) {
            IconToUse = BookOpen;
            rowViewAllHref = '/ebook';
          } else if (lowerTitle.includes('epic') || lowerTitle.includes('purana')) {
            IconToUse = Star;
            rowViewAllHref = '/genre/evergreen-epics-puranas';
          } else if (lowerTitle.includes('podcast')) {
            IconToUse = Mic;
            rowViewAllHref = '/podcast';
          } else if (lowerTitle.includes('audiobook')) {
            IconToUse = Headphones;
            rowViewAllHref = '/audiobook';
          } else if (lowerTitle.includes('video')) {
            IconToUse = Video;
            rowViewAllHref = '/video';
          } else if (lowerTitle.includes('game')) {
            IconToUse = Gamepad2;
            rowViewAllHref = '/game';
          } else if (lowerTitle.includes('kid')) {
            IconToUse = Smile;
            rowViewAllHref = '/genre/kids';
          }
          
          if (matching.length > 0) {
            return (
              <CourseRow 
                key={section.id}
                icon={<IconToUse size={24} />}
                title={cleanTitle}
                viewAllHref={rowViewAllHref}
                courses={matching.map(c => ({
                  id: c.id, title: c.title, image: c.thumbnailUrl || 'https://placehold.co/300x160', match: 'Recommended', tag: c.accessLevel, createdAt: c.createdAt, showRibbon: c.showRibbon, imageAlt: c.imageAlt, trailerUrl: c.trailerUrl
                }))}
              />
            );
          }
          return (
            <CourseRow 
              key={section.id}
              icon={<IconToUse size={24} />}
              title={cleanTitle}
              viewAllHref={rowViewAllHref}
              courses={[
                { id: 'p1', title: 'Curriculum Track 1', image: '/assets/Bala-new.jpg', match: '99%', tag: 'PLATINUM' },
                { id: 'p2', title: 'Curriculum Track 2', image: '/assets/May-Images-2.jpg', match: '97%', tag: 'GOLD' }
              ]}
            />
          );
        })}

        {/* Approved learner testimonials (Admin → Testimonials) */}
        <HomeTestimonials items={testimonials} />

        {/* Netflix OTT Multi-Device & Offline Downloads Feature Showcase */}
        <FeatureShowcase />

        {/* Daily Sanskrit Wisdom Quote Banner */}
        <SubhashitaWidget />

        <SponsorSlider dbSponsors={sponsors as any} hideDummy={hideDummy} />
      </section>

      <Footer />
    </main>
  );
}
