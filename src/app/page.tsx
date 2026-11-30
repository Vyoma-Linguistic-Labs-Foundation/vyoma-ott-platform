import Link from 'next/link';
import CourseRow from './components/CourseRow';
import NavBar from './components/NavBar';
import SearchBar from './components/SearchBar';
import HeroSlider from './components/HeroSlider';
import { getFeaturedSlider, getTrendingNow } from './actions/analytics';
import { getContinueWatching, getUserWatchlist } from './actions/ott';
import { getAIRecommendedCourses } from '@/lib/recommendation-engine';
import prisma from '@/lib/prisma';
import { getSystemSettingsMap } from '@/lib/settings';
import SponsorSlider from './components/SponsorSlider';
import { cookies } from 'next/headers';
import SubhashitaWidget from './components/SubhashitaWidget';
import FeatureShowcase from './components/FeatureShowcase';
import Footer from './components/Footer';
import HomeScrollRestoration from './components/HomeScrollRestoration';
import { PlayCircle, PlusCircle, Search as SearchIcon, Sparkles, Flame, CreditCard, LayoutTemplate, Smile, Headphones, Gift, BookOpen, Star, Mic, Video, Gamepad2 } from 'lucide-react';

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
        { id: 'chan_2', name: 'Kids Academy', url: '/genre/Kids', icon: '🧸', order: 20 },
        { id: 'chan_3', name: 'Sanskrit Audio', url: '/genre/Audiobook', icon: '🎧', order: 30 },
        { id: 'chan_4', name: 'E-Book Shelf', url: '/genre/Ebook', icon: '📖', order: 40 },
        { id: 'chan_5', name: 'Fun & Games', url: '/genre/Game', icon: '🎮', order: 50 }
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
       { id: 'row3', title: 'Featured Podcasts', category: 'Devotional', order: 30, active: 1 },
       { id: 'row4', title: 'Popular Videos', category: 'Bhakti Bhava Lahari', order: 40, active: 1 },
       { id: 'row5', title: 'Interactive Games', category: 'Games & Activities', order: 50, active: 1 },
       { id: 'row6', title: 'Sanskrit Kids Academy', category: 'Kids', order: 60, active: 1 }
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

export default async function HomePage() {
  const cookieStore = await cookies();
  const lastSearchQuery = cookieStore.get('last_search_query')?.value || '';
  let dbErrorStr: string | null = null;

  const now = Date.now();
  const [
    featuredCourses,
    trendingCourses,
    allCourses,
    dynamicSectionsRaw,
    dynamicChannels,
    continueWatching,
    userWatchlist,
    aiRecommended,
    sponsors,
    footerMenusData,
    settingsMap
  ] = await Promise.all([
    getFeaturedSlider(),
    getTrendingNow(),
    (async () => { 
      try { 
        return await prisma.course.findMany({ 
          orderBy: { createdAt: 'desc' }, 
          take: 100,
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
            imageAlt: true
          }
        }); 
      } catch (e: any) { 
        dbErrorStr = e.message; 
        return []; 
      } 
    })(),
    getSafeHomepageSections(),
    getSafeHomepageChannels(),
    getContinueWatching(),
    getUserWatchlist(),
    getAIRecommendedCourses(),
    (async () => { 
      if (cachedSponsors && cachedSponsors.expiresAt > now) {
        return cachedSponsors.data;
      }
      try { 
        const raw = await prisma.sponsor.findMany({ orderBy: { createdAt: 'desc' } }); 
        cachedSponsors = { data: raw, expiresAt: now + CACHE_TTL_MS };
        return raw;
      } catch (e: any) { 
        dbErrorStr = e.message; 
        return cachedSponsors ? cachedSponsors.data : []; 
      } 
    })(),
    (async () => {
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
    })(),
    getSystemSettingsMap()
  ]);

  let dynamicSections = dynamicSectionsRaw;
  let hideDummy = settingsMap.get('HIDE_DUMMY_SPONSORS') === 'true';
  let footerMenus = footerMenusData;
  let hotstarChannelsEnabled = settingsMap.get('FEATURE_HOTSTAR_CHANNELS') !== 'false';

  // Personalized Hero Slider: Boost courses matching the last search query
  let personalizedFeatured = [...featuredCourses];
  if (lastSearchQuery) {
    const queryLower = lastSearchQuery.toLowerCase();
    personalizedFeatured.sort((a, b) => {
      const aMatch = a.title.toLowerCase().includes(queryLower) || (a.category && a.category.toLowerCase().includes(queryLower));
      const bMatch = b.title.toLowerCase().includes(queryLower) || (b.category && b.category.toLowerCase().includes(queryLower));
      if (aMatch && !bMatch) return -1;
      if (!aMatch && bMatch) return 1;
      return 0;
    });
  }

  // Dynamic Channel Shelf Sorting based on search query
  let personalizedChannels = [...dynamicChannels];
  if (lastSearchQuery) {
    const queryLower = lastSearchQuery.toLowerCase();
    personalizedChannels.sort((a, b) => {
      const aMatch = a.name.toLowerCase().includes(queryLower) || a.url.toLowerCase().includes(queryLower);
      const bMatch = b.name.toLowerCase().includes(queryLower) || b.url.toLowerCase().includes(queryLower);
      if (aMatch && !bMatch) return -1;
      if (!aMatch && bMatch) return 1;
      return 0;
    });
  }

  // Fetch search matches for the dedicated row
  let searchMatchedCourses: any[] = [];
  if (lastSearchQuery) {
    const queryWithAmp = lastSearchQuery.replace(/&/g, '&amp;');
    try {
      searchMatchedCourses = await prisma.course.findMany({
        where: {
          OR: [
            { title: { contains: lastSearchQuery } },
            { title: { contains: queryWithAmp } },
            { category: { contains: lastSearchQuery } },
            { category: { contains: queryWithAmp } },
            { description: { contains: lastSearchQuery } },
            { description: { contains: queryWithAmp } }
          ]
        },
        take: 8,
        select: {
          id: true,
          title: true,
          thumbnailUrl: true,
          accessLevel: true,
          createdAt: true,
          showRibbon: true,
          imageAlt: true,
          trailerUrl: true
        }
      });
    } catch (e: any) {
      dbErrorStr = e.message;
    }
  }

  if (dynamicSections.length === 0) {
    await seedSafeSections();
    dynamicSections = await getSafeHomepageSections();
  }

  return (
    <main>
      <NavBar />
      <HomeScrollRestoration />
      <HeroSlider items={personalizedFeatured} />


      <section className="row-container">
        
        {/* SLICK DYNAMIC HOTSTAR STUDIO/GENRE CHANNEL SHELF */}
        {hotstarChannelsEnabled && (
          <div className="channels-shelf">
            {personalizedChannels.map((chan: any) => (
              <Link href={chan.url} key={chan.id} className="channel-card">
                <span className="emoji">
                  {chan.icon?.startsWith('http') || chan.icon?.startsWith('/') ? (
                    <img src={chan.icon} alt={chan.name} className="channel-icon-img" />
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
                    chan.icon
                  )}
                </span>
                <span className="channel-title">{chan.name}</span>
              </Link>
            ))}
          </div>
        )}

        {/* DYNAMIC ENGAGEMENT SHELF 1: CONTINUE WATCHING */}
        {continueWatching.length > 0 && (
          <div style={{ marginBottom: '25px' }}>
            <CourseRow 
              icon={<PlayCircle size={24} />}
              title="Continue Watching"
              viewAllHref="/progress"
              courses={continueWatching.map((c: any) => ({
                id: c.id, 
                title: c.title, 
                image: c.thumbnailUrl || 'https://placehold.co/300x160', 
                match: 'Resuming', 
                episodeId: c.activeEpisodeId,
                subTitle: c.activeEpisodeTitle,
                progressPercent: c.progressPercent,
                durationLeftStr: c.durationLeftStr,
                tag: c.accessLevel,
                imageAlt: c.imageAlt,
                trailerUrl: c.trailerUrl
              }))}
            />
          </div>
        )}

        {/* DYNAMIC ENGAGEMENT SHELF 2: MY LIST */}
        {userWatchlist.length > 0 && (
          <div style={{ marginBottom: '25px' }}>
            <CourseRow 
              icon={<PlusCircle size={24} />}
              title="My List / Favorites"
              viewAllHref="/watchlist"
              courses={userWatchlist.map((c: any) => ({
                id: c.id, 
                title: c.title, 
                image: c.thumbnailUrl || 'https://placehold.co/300x160', 
                match: '99% Match', 
                tag: c.accessLevel,
                createdAt: c.createdAt,
                showRibbon: c.showRibbon,
                imageAlt: c.imageAlt,
                trailerUrl: c.trailerUrl
              }))}
            />
          </div>
        )}

        {/* DYNAMIC SEARCH-INTENT ROW */}
        {lastSearchQuery && searchMatchedCourses.length > 0 && (
          <div style={{ marginBottom: '25px' }}>
            <CourseRow 
              icon={<SearchIcon size={24} />}
              title={`Because you searched for "${lastSearchQuery}"`}
              viewAllHref={`/explore?search=${encodeURIComponent(lastSearchQuery)}`}
              courses={searchMatchedCourses.map((c: any) => ({
                id: c.id, 
                title: c.title, 
                image: c.thumbnailUrl || 'https://placehold.co/300x160', 
                match: '98% Match', 
                tag: c.accessLevel,
                createdAt: c.createdAt,
                showRibbon: c.showRibbon,
                imageAlt: c.imageAlt,
                trailerUrl: c.trailerUrl
              }))}
            />
          </div>
        )}

        {/* ✨ INTELLIGENT AI PERSONALIZED ROW */}
        {aiRecommended.length > 0 && (
          <div style={{ marginBottom: '25px' }}>
            <CourseRow 
              icon={<Sparkles size={24} />}
              title="Inspired by your Interests"
              viewAllHref="/interests"
              courses={aiRecommended.map((c: any) => ({
                id: c.id, 
                title: c.title, 
                image: c.thumbnailUrl || 'https://placehold.co/300x160', 
                match: 'AI Recommended', 
                tag: c.accessLevel,
                createdAt: c.createdAt,
                showRibbon: c.showRibbon,
                imageAlt: c.imageAlt,
                trailerUrl: c.trailerUrl
              }))}
            />
          </div>
        )}

        {trendingCourses.length > 0 && (
          <div style={{ marginBottom: '25px' }}>
            <CourseRow 
              icon={<Flame size={24} />}
              title="Trending Now"
              viewAllHref="/explore?sort=Most+Viewed"
              courses={trendingCourses.map(c => ({
                id: c.id, title: c.title, image: c.thumbnailUrl || 'https://placehold.co/300x160', match: `${Math.min(100, 95 + c.views)}% Match`, tag: c.accessLevel, createdAt: c.createdAt, showRibbon: c.showRibbon, imageAlt: c.imageAlt, trailerUrl: c.trailerUrl
              }))}
            />
          </div>
        )}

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
                match: '99% Match', 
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
          const matching = allCourses.filter(c => {
            // Clean Category comparison
            const dbCatClean = (c.category || '').replace(/&amp;/g, '&').trim();
            const targetCatClean = (section.category || '').replace(/&amp;/g, '&').trim();
            
            return dbCatClean.toLowerCase().includes(targetCatClean.toLowerCase()) ||
                   targetCatClean.toLowerCase().includes(dbCatClean.toLowerCase()) ||
                   dbCatClean === targetCatClean || 
                   c.category === section.category ||
                   (targetCatClean === 'EBOOK' && c.contentType === 'EBOOK') ||
                   (targetCatClean === 'PODCAST' && c.contentType === 'PODCAST') ||
                   (targetCatClean === 'GAME' && c.contentType === 'GAME');
          });
          
          if (matching.length === 0 && allCourses.length > 5) return null;
          
          const cleanTitle = (section.title || '').replace(/📖|🌟|🎙️|📽️|🎮|👶|🌸/g, '').trim();
          let IconToUse = LayoutTemplate;
          let rowViewAllHref = `/genre/${encodeURIComponent(cleanTitle.replace(/\s+/g, '-'))}`;
          
          const lowerTitle = cleanTitle.toLowerCase();
          if (lowerTitle.includes('e-book') || lowerTitle.includes('ebook')) {
            IconToUse = BookOpen;
            rowViewAllHref = '/ebook';
          } else if (lowerTitle.includes('epic') || lowerTitle.includes('purana')) {
            IconToUse = Star;
            rowViewAllHref = '/genre/Evergreen-Epics-&-Puranas';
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
            rowViewAllHref = '/genre/Kids';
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
