"use client";

import { useState, useMemo, useEffect, useRef } from 'react';
import CategoryCta from '../components/CategoryCta';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import SeoImage from '@/app/components/SeoImage';
import { canonicalCourseSlug } from '@/lib/course-redirects';
import { Compass, Video, BookOpen, Headphones, Gamepad2, Sparkles, ChevronDown } from 'lucide-react';
import {
  SEARCH_LANGUAGES,
  decodeHtmlEntities,
  extractTopicCategoriesWithCounts,
  matchesLanguageFilter,
  matchesTopicCategory,
  scoreMultilingualDocument,
} from '@/lib/multilingual-search';
import {
  matchesExploreContentTypeFilter,
  resolveEffectiveContentType,
} from '@/lib/content-classification';

function AnimatedCounter({ target, duration = 1200 }: { target: number; duration?: number }) {
  const [count, setCount] = useState(0);

  useEffect(() => {
    if (target <= 0) {
      setCount(0);
      return;
    }
    let startTimestamp: number | null = null;
    let animationFrameId: number;

    const step = (timestamp: number) => {
      if (!startTimestamp) startTimestamp = timestamp;
      const progress = Math.min((timestamp - startTimestamp) / duration, 1);
      const easeProgress = 1 - Math.pow(1 - progress, 3);
      setCount(Math.floor(easeProgress * target));
      if (progress < 1) {
        animationFrameId = window.requestAnimationFrame(step);
      } else {
        setCount(target);
      }
    };

    animationFrameId = window.requestAnimationFrame(step);
    return () => window.cancelAnimationFrame(animationFrameId);
  }, [target, duration]);

  return <>{count.toLocaleString()}</>;
}

export default function ExploreClient({ initialCourses }: { initialCourses: any[] }) {
  const searchParams = useSearchParams();
  const initialFilter = searchParams.get('filter');
  
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [selectedAccess, setSelectedAccess] = useState<string>('All');
  const [selectedContentType, setSelectedContentType] = useState<string>('All');
  const [selectedLanguage, setSelectedLanguage] = useState<string>('All');
  const [selectedSort, setSelectedSort] = useState<string>('Newest');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [isCategoryDropdownOpen, setIsCategoryDropdownOpen] = useState<boolean>(false);
  const categoryDropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isCategoryDropdownOpen) return;
    const handleClickOutside = (event: MouseEvent) => {
      if (categoryDropdownRef.current && !categoryDropdownRef.current.contains(event.target as Node)) {
        setIsCategoryDropdownOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsCategoryDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isCategoryDropdownOpen]);

  const categorySummaries = useMemo(
    () => extractTopicCategoriesWithCounts(initialCourses),
    [initialCourses]
  );

  // Titles in the selected category before the other filters (search, type, access, language)
  const selectedCategoryTotal =
    selectedCategory === 'All'
      ? initialCourses.length
      : categorySummaries.find(c => c.name === selectedCategory)?.count ?? initialCourses.length;

  const categories = useMemo(
    () => ['All', ...categorySummaries.map(c => c.name)],
    [categorySummaries]
  );

  const accessLevels = ['All', 'FREE', 'PAID', 'GOLD', 'PLATINUM'];
  const contentTypes = ['All', 'VIDEO', 'AUDIOBOOK', 'PODCAST', 'GAME', 'EBOOK', 'PROGRAM'];
  const sortOptions = ['Most Relevant', 'Newest', 'Oldest', 'Most Viewed', 'Alphabetical', 'Price Low to High'];

  useEffect(() => {
    if (initialFilter) {
      const upperFilter = initialFilter.toUpperCase();
      if (upperFilter.includes('EBOOK') || upperFilter.includes('E-BOOK')) {
        setSelectedContentType('EBOOK');
      } else if (upperFilter.includes('AUDIOBOOK')) {
        setSelectedContentType('AUDIOBOOK');
      } else if (upperFilter.includes('PODCAST')) {
        setSelectedContentType('PODCAST');
      } else if (upperFilter.includes('GAME')) {
        setSelectedContentType('GAME');
      } else {
        const matchCat = categories.find(c => c !== 'All' && upperFilter.includes(c.toUpperCase()));
        if (matchCat) {
          setSelectedCategory(matchCat);
        }
      }
    }
    const s = searchParams.get('search');
    if (s) setSearchQuery(s);
    const a = searchParams.get('access');
    if (a && accessLevels.includes(a.toUpperCase())) setSelectedAccess(a.toUpperCase());
    const sort = searchParams.get('sort');
    if (sort && sortOptions.includes(sort)) setSelectedSort(sort);
    const type = searchParams.get('type');
    if (type && contentTypes.includes(type.toUpperCase())) setSelectedContentType(type.toUpperCase());
    const cat = searchParams.get('category');
    if (cat && categories.includes(cat)) setSelectedCategory(cat);
    const lang = searchParams.get('lang');
    if (lang) setSelectedLanguage(lang);
  }, [initialFilter, categories, searchParams]);

  // Keep search and filters in the address (UAT30): opening a book and pressing Back restores them.
  // replaceState keeps one history entry per visit instead of one per keystroke.
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const url = new URL(window.location.href);
    const set = (k: string, v: string, def: string) => { if (v && v !== def) url.searchParams.set(k, v); else url.searchParams.delete(k); };
    set('search', searchQuery.trim(), '');
    set('category', selectedCategory, 'All');
    set('type', selectedContentType, 'All');
    set('access', selectedAccess, 'All');
    set('lang', selectedLanguage, 'All');
    set('sort', selectedSort, 'Newest');
    url.searchParams.delete('filter');
    const next = url.pathname + (url.search ? url.search : '') + url.hash;
    if (next !== window.location.pathname + window.location.search + window.location.hash) {
      window.history.replaceState(window.history.state, '', next);
    }
  }, [searchQuery, selectedCategory, selectedContentType, selectedAccess, selectedLanguage, selectedSort]);

  // Dynamically compute dynamic counts for Explore Hub Matrix Counter
  const matrixMetrics = useMemo(() => {
    let videoCount = 0;
    let ebookCount = 0;
    let audioCount = 0;
    let gameCount = 0;

    (initialCourses || []).forEach((c: any) => {
      const effectiveType = resolveEffectiveContentType({
        contentType: c.contentType,
        category: c.category,
        title: c.title,
        episodeUrls: Array.isArray(c.episodes) ? c.episodes.map((ep: any) => ep.videoUrl) : [],
      });

      if (effectiveType === 'EBOOK') {
        ebookCount++;
      } else if (effectiveType === 'GAME') {
        gameCount++;
      } else if (effectiveType === 'AUDIOBOOK' || effectiveType === 'PODCAST') {
        audioCount++;
      } else if (effectiveType === 'VIDEO' || effectiveType === 'PROGRAM') {
        videoCount++;
      }
    });

    return {
      videoCount,
      ebookCount,
      audioCount,
      gameCount,
      totalCount: (initialCourses || []).length
    };
  }, [initialCourses]);

  const filteredCourses = useMemo(() => {
    const trimmedQuery = searchQuery.trim();
    const baseFiltered = initialCourses.filter(c => {
      if (selectedCategory !== 'All' && !matchesTopicCategory(c.category, selectedCategory)) return false;
      if (selectedAccess !== 'All' && (c.accessLevel || '').toUpperCase() !== selectedAccess) return false;
      if (
        !matchesExploreContentTypeFilter(
          {
            contentType: c.contentType,
            category: c.category,
            title: c.title,
            episodeUrls: Array.isArray(c.episodes) ? c.episodes.map((ep: any) => ep.videoUrl) : [],
          },
          selectedContentType
        )
      ) {
        return false;
      }
      const searchFields = [c.title, c.description, c.category, c.seoKeywords, c.imageAlt, c.contentType];
      if (selectedLanguage !== 'All' && !matchesLanguageFilter(searchFields, selectedLanguage)) {
        return false;
      }
      return true;
    });

    let result: any[];
    if (trimmedQuery !== '') {
      const scored = baseFiltered
        .map(c => ({
          course: c,
          res: scoreMultilingualDocument(
            {
              title: c.title,
              description: c.description,
              category: c.category,
              seoKeywords: [c.seoKeywords, c.imageAlt].filter(Boolean).join(' '),
              contentType: c.contentType,
            },
            trimmedQuery
          ),
        }))
        .filter(x => x.res.score > 0);

      const strict = scored.filter(x => x.res.isStrictAllGroups);
      const activeScored = strict.length > 0 ? strict : scored;

      activeScored.sort(
        (a, b) =>
          b.res.matchedGroupCount - a.res.matchedGroupCount ||
          b.res.score - a.res.score ||
          (b.course.views || 0) - (a.course.views || 0)
      );
      result = activeScored.map(x => x.course);
    } else {
      result = [...baseFiltered];
    }

    if (selectedSort === 'Oldest') {
      result.sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
    } else if (selectedSort === 'Alphabetical') {
      result.sort((a, b) => (a.title || '').localeCompare(b.title || ''));
    } else if (selectedSort === 'Most Viewed') {
      result.sort((a, b) => (b.views || 0) - (a.views || 0));
    } else if (selectedSort === 'Price Low to High') {
      result.sort((a, b) => (a.price || 0) - (b.price || 0));
    } else if (selectedSort === 'Most Relevant' || (selectedSort === 'Newest' && trimmedQuery !== '')) {
      // Keep relevance ranking intact when a search query is active unless user explicitly overrides sort
    } else { // Newest
      result.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    }
    
    return result;
  }, [initialCourses, selectedCategory, selectedAccess, selectedContentType, selectedLanguage, selectedSort, searchQuery]);

  return (
    <div style={{ padding: 'clamp(96px, 12vw, 160px) 5% 80px', display: 'flex', gap: '40px', flexDirection: 'column', minHeight: '100vh', background: 'var(--background)' }}>
      
      {/* PAGE HEADER */}
      <div style={{ marginBottom: '10px' }}>
        <h1 style={{ fontSize: 'clamp(1.9rem, 5vw, 2.8rem)', fontWeight: 950, textShadow: '0 4px 20px rgba(242,100,34,0.3)', letterSpacing: '-1px', display: 'flex', alignItems: 'center', gap: '15px', color: '#fff' }}>
          <span><Compass size={40} color="var(--primary)" /></span> Explore Hub
        </h1>
        <p style={{ color: '#aaa', fontSize: '1.15rem', marginTop: '10px', maxWidth: '720px', lineHeight: '1.6' }}>
          Stream Digital Sanskrit videos, bhajans, Ramayana &amp; Mahabharata series, e-books, and audiobooks — or learn step-by-step with Sanskrit From Home structured courses.
        </p>
      </div>

      {/* EXPLORE MATRIX COUNTER BANNER - RUNNING NUMBERS & AUTOMATIC SYNC */}
      <div style={{
        background: 'linear-gradient(135deg, rgba(24, 28, 42, 0.75) 0%, rgba(12, 16, 26, 0.85) 100%)',
        backdropFilter: 'blur(20px)',
        borderRadius: '20px',
        border: '1px solid rgba(255, 255, 255, 0.08)',
        padding: '24px 28px',
        boxShadow: '0 20px 50px rgba(0, 0, 0, 0.5), inset 0 1px 0 rgba(255, 255, 255, 0.1)',
        display: 'flex',
        flexDirection: 'column',
        gap: '18px',
      }}>
        {/* Matrix Header Bar */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <span style={{
              display: 'inline-flex',
              padding: '6px 12px',
              borderRadius: '20px',
              background: 'rgba(242, 100, 34, 0.15)',
              border: '1px solid rgba(242, 100, 34, 0.3)',
              color: 'var(--primary)',
              fontSize: '0.75rem',
              fontWeight: 600,
              letterSpacing: '1px',
              textTransform: 'uppercase'
            }}>
              LIVE METRICS MATRIX
            </span>
            <span style={{ fontSize: '0.85rem', color: '#aaa', fontWeight: 400 }}>Real-Time Catalog Sync</span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.8rem', color: '#46d369', fontWeight: 600 }}>
            <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: '#46d369', boxShadow: '0 0 10px #46d369' }}></span>
            <span>AUTOMATICALLY SYNCED</span>
          </div>
        </div>

        {/* Matrix Grid */}
        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
          gap: '16px'
        }}>
          {/* VIDEOS */}
          <div 
            onClick={() => setSelectedContentType(selectedContentType === 'VIDEO' ? 'All' : 'VIDEO')}
            style={{
              background: selectedContentType === 'VIDEO' ? 'rgba(59, 130, 246, 0.2)' : 'rgba(255, 255, 255, 0.03)',
              border: `1px solid ${selectedContentType === 'VIDEO' ? '#3b82f6' : 'rgba(255, 255, 255, 0.06)'}`,
              borderRadius: '16px',
              padding: '18px 20px',
              cursor: 'pointer',
              transition: 'all 0.3s cubic-bezier(0.16, 1, 0.3, 1)',
            }}
            className="matrix-card"
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '12px' }}>
              <span style={{ padding: '8px', borderRadius: '10px', background: 'rgba(59, 130, 246, 0.15)', color: '#60a5fa' }}>
                <Video size={20} />
              </span>
              <span style={{ fontSize: '0.7rem', color: '#93c5fd', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.5px' }}>Video lessons</span>
            </div>
            <div style={{ fontSize: '1.9rem', fontWeight: 700, color: '#fff', letterSpacing: '-0.5px', lineHeight: 1 }}>
              <AnimatedCounter target={matrixMetrics.videoCount} />
            </div>
            <div style={{ fontSize: '0.85rem', color: '#94a3b8', marginTop: '6px', fontWeight: 500 }}>
              Video Courses
            </div>
          </div>

          {/* E-BOOKS */}
          <div 
            onClick={() => setSelectedContentType(selectedContentType === 'EBOOK' ? 'All' : 'EBOOK')}
            style={{
              background: selectedContentType === 'EBOOK' ? 'rgba(236, 72, 153, 0.2)' : 'rgba(255, 255, 255, 0.03)',
              border: `1px solid ${selectedContentType === 'EBOOK' ? '#ec4899' : 'rgba(255, 255, 255, 0.06)'}`,
              borderRadius: '16px',
              padding: '18px 20px',
              cursor: 'pointer',
              transition: 'all 0.3s cubic-bezier(0.16, 1, 0.3, 1)',
            }}
            className="matrix-card"
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '12px' }}>
              <span style={{ padding: '8px', borderRadius: '10px', background: 'rgba(236, 72, 153, 0.15)', color: '#f472b6' }}>
                <BookOpen size={20} />
              </span>
              <span style={{ fontSize: '0.7rem', color: '#fbcfe8', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.5px' }}>Digital Texts</span>
            </div>
            <div style={{ fontSize: '1.9rem', fontWeight: 700, color: '#fff', letterSpacing: '-0.5px', lineHeight: 1 }}>
              <AnimatedCounter target={matrixMetrics.ebookCount} />
            </div>
            <div style={{ fontSize: '0.85rem', color: '#94a3b8', marginTop: '6px', fontWeight: 500 }}>
              E-Books
            </div>
          </div>

          {/* AUDIO & PODCASTS */}
          <div 
            onClick={() => setSelectedContentType(selectedContentType === 'AUDIO' ? 'All' : 'AUDIO')}
            style={{
              background: selectedContentType === 'AUDIO' ? 'rgba(168, 85, 247, 0.2)' : 'rgba(255, 255, 255, 0.03)',
              border: `1px solid ${selectedContentType === 'AUDIO' ? '#a855f7' : 'rgba(255, 255, 255, 0.06)'}`,
              borderRadius: '16px',
              padding: '18px 20px',
              cursor: 'pointer',
              transition: 'all 0.3s cubic-bezier(0.16, 1, 0.3, 1)',
            }}
            className="matrix-card"
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '12px' }}>
              <span style={{ padding: '8px', borderRadius: '10px', background: 'rgba(168, 85, 247, 0.15)', color: '#c084fc' }}>
                <Headphones size={20} />
              </span>
              <span style={{ fontSize: '0.7rem', color: '#e9d5ff', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.5px' }}>Recitations</span>
            </div>
            <div style={{ fontSize: '1.9rem', fontWeight: 700, color: '#fff', letterSpacing: '-0.5px', lineHeight: 1 }}>
              <AnimatedCounter target={matrixMetrics.audioCount} />
            </div>
            <div style={{ fontSize: '0.85rem', color: '#94a3b8', marginTop: '6px', fontWeight: 500 }}>
              Audio & Podcasts
            </div>
          </div>

          {/* GAMES */}
          <div 
            onClick={() => setSelectedContentType(selectedContentType === 'GAME' ? 'All' : 'GAME')}
            style={{
              background: selectedContentType === 'GAME' ? 'rgba(16, 185, 129, 0.2)' : 'rgba(255, 255, 255, 0.03)',
              border: `1px solid ${selectedContentType === 'GAME' ? '#10b981' : 'rgba(255, 255, 255, 0.06)'}`,
              borderRadius: '16px',
              padding: '18px 20px',
              cursor: 'pointer',
              transition: 'all 0.3s cubic-bezier(0.16, 1, 0.3, 1)',
            }}
            className="matrix-card"
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '12px' }}>
              <span style={{ padding: '8px', borderRadius: '10px', background: 'rgba(16, 185, 129, 0.15)', color: '#34d399' }}>
                <Gamepad2 size={20} />
              </span>
              <span style={{ fontSize: '0.7rem', color: '#a7f3d0', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.5px' }}>Interactive</span>
            </div>
            <div style={{ fontSize: '1.9rem', fontWeight: 700, color: '#fff', letterSpacing: '-0.5px', lineHeight: 1 }}>
              <AnimatedCounter target={matrixMetrics.gameCount} />
            </div>
            <div style={{ fontSize: '0.85rem', color: '#94a3b8', marginTop: '6px', fontWeight: 500 }}>
              Games & Quizzes
            </div>
          </div>

          {/* TOTAL CATALOG */}
          <div 
            onClick={() => { setSelectedCategory('All'); setSelectedAccess('All'); setSelectedContentType('All'); setSelectedSort('Newest'); setSearchQuery(''); }}
            style={{
              background: 'linear-gradient(135deg, rgba(245, 158, 11, 0.15) 0%, rgba(242, 100, 34, 0.2) 100%)',
              border: '1px solid rgba(245, 158, 11, 0.4)',
              borderRadius: '16px',
              padding: '18px 20px',
              cursor: 'pointer',
              transition: 'all 0.3s cubic-bezier(0.16, 1, 0.3, 1)',
            }}
            className="matrix-card"
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '12px' }}>
              <span style={{ padding: '8px', borderRadius: '10px', background: 'rgba(245, 158, 11, 0.2)', color: '#fbbf24' }}>
                <Sparkles size={20} />
              </span>
              <span style={{ fontSize: '0.7rem', color: '#fef08a', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.5px' }}>Full Library</span>
            </div>
            <div style={{ fontSize: '1.9rem', fontWeight: 700, color: '#fff', letterSpacing: '-0.5px', lineHeight: 1 }}>
              <AnimatedCounter target={matrixMetrics.totalCount} />
            </div>
            <div style={{ fontSize: '0.85rem', color: '#fde68a', marginTop: '6px', fontWeight: 500 }}>
              Total Titles Available
            </div>
          </div>

        </div>
      </div>

      <div className="explore-layout" style={{ display: 'grid', gridTemplateColumns: '280px 1fr', gap: '40px', alignItems: 'start' }}>
        
        {/* SIDEBAR FILTER PANEL - GLASSMORPHIC */}
        <aside style={{ 
          background: 'rgba(20, 20, 22, 0.7)', 
          backdropFilter: 'blur(20px)',
          padding: '30px', 
          borderRadius: '16px', 
          border: '1px solid rgba(255,255,255,0.05)', 
          boxShadow: '0 20px 40px rgba(0,0,0,0.4), inset 0 0 0 1px rgba(255,255,255,0.05)',
          position: 'sticky', 
          top: '90px',
          zIndex: 20,
        }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '25px', borderBottom: '1px solid rgba(255,255,255,0.1)', paddingBottom: '15px' }}>
             <h3 style={{ fontSize: '1.15rem', fontWeight: 600, margin: 0, letterSpacing: '0.5px' }}>
               Filters
             </h3>
             {(selectedCategory !== 'All' || selectedAccess !== 'All' || selectedContentType !== 'All' || selectedLanguage !== 'All' || selectedSort !== 'Newest' || searchQuery.trim() !== '') && (
                <button 
                  onClick={() => { setSelectedCategory('All'); setSelectedAccess('All'); setSelectedContentType('All'); setSelectedLanguage('All'); setSelectedSort('Newest'); setSearchQuery(''); }}
                  style={{ background: 'none', border: 'none', color: 'var(--primary)', fontSize: '0.8rem', fontWeight: 600, cursor: 'pointer', opacity: 0.8 }}
                  onMouseEnter={e => e.currentTarget.style.opacity = '1'}
                  onMouseLeave={e => e.currentTarget.style.opacity = '0.8'}
                >
                  Clear All
                </button>
             )}
          </div>
          
          {/* SEARCH INPUT */}
          <div style={{ marginBottom: '26px' }}>
            <h4 style={{ fontSize: '0.9rem', color: '#888', marginBottom: '12px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '1px' }}>Multilingual Search</h4>
            <div style={{ position: 'relative' }}>
              <input 
                type="text" 
                placeholder="Search (English, संस्कृतम्, ಕನ್ನಡ, தமிழ், తెలుగు, हिन्दी)..." 
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                style={{
                  width: '100%',
                  padding: '12px 15px 12px 40px',
                  background: 'rgba(0,0,0,0.3)',
                  border: '1px solid rgba(255,255,255,0.1)',
                  borderRadius: '10px',
                  color: '#fff',
                  fontSize: '0.9rem',
                  outline: 'none',
                  transition: 'border-color 0.2s',
                }}
                onFocus={e => e.currentTarget.style.borderColor = 'var(--primary)'}
                onBlur={e => e.currentTarget.style.borderColor = 'rgba(255,255,255,0.1)'}
              />
              <svg 
                viewBox="0 0 24 24" 
                fill="none" 
                stroke="currentColor" 
                strokeWidth="2" 
                strokeLinecap="round" 
                strokeLinejoin="round" 
                style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', width: '18px', height: '18px', color: '#666' }}
              >
                <circle cx="11" cy="11" r="8"></circle>
                <line x1="21" y1="21" x2="16.65" y2="16.65"></line>
              </svg>
            </div>
          </div>

          {/* CATEGORY DROPDOWN (Compact with Topic Counts) */}
          <div ref={categoryDropdownRef} style={{ marginBottom: '28px', position: 'relative' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
              <h4 id="explore-categories-label" style={{ fontSize: '0.88rem', color: '#888', margin: 0, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '1px' }}>
                Categories
              </h4>
              <span style={{ fontSize: '0.72rem', color: '#64748b', fontWeight: 600 }}>
                {categorySummaries.length} topics
              </span>
            </div>

            <button
              type="button"
              aria-labelledby="explore-categories-label"
              aria-haspopup="listbox"
              aria-expanded={isCategoryDropdownOpen}
              onClick={() => setIsCategoryDropdownOpen(prev => !prev)}
              title={selectedCategory === 'All' ? 'All Categories' : selectedCategory}
              style={{
                width: '100%',
                background: selectedCategory === 'All' || isCategoryDropdownOpen ? 'rgba(242,100,34,0.16)' : 'rgba(255,255,255,0.03)',
                color: '#fff',
                border: `1px solid ${selectedCategory !== 'All' || isCategoryDropdownOpen ? 'var(--primary)' : 'rgba(242,100,34,0.6)'}`,
                padding: '10px 12px',
                borderRadius: '10px',
                fontSize: '0.85rem',
                fontWeight: 700,
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '8px',
                textAlign: 'left',
                transition: 'all 0.2s ease',
              }}
            >
              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', flex: 1 }}>
                {selectedCategory === 'All' ? 'All Categories' : selectedCategory}
              </span>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', flexShrink: 0 }}>
                <span style={{
                  fontSize: '0.72rem',
                  padding: '2px 8px',
                  borderRadius: '12px',
                  background: 'var(--primary)',
                  color: '#fff',
                  fontWeight: 700,
                }}>
                  {selectedCategoryTotal}
                </span>
                <ChevronDown
                  size={16}
                  style={{
                    color: '#cbd5e1',
                    transform: isCategoryDropdownOpen ? 'rotate(180deg)' : 'rotate(0deg)',
                    transition: 'transform 0.2s ease',
                  }}
                />
              </span>
            </button>

            {isCategoryDropdownOpen && (
              <div
                role="listbox"
                aria-labelledby="explore-categories-label"
                className="explore-category-menu"
                style={{
                  position: 'absolute',
                  top: 'calc(100% + 6px)',
                  left: 0,
                  right: 0,
                  zIndex: 40,
                  background: 'rgba(15, 17, 23, 0.98)',
                  backdropFilter: 'blur(20px)',
                  border: '1px solid rgba(255,255,255,0.12)',
                  borderRadius: '12px',
                  boxShadow: '0 20px 45px rgba(0,0,0,0.8)',
                  padding: '6px',
                  maxHeight: '320px',
                  overflowY: 'auto',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '5px',
                }}
              >
                {[
                  { value: 'All', label: 'All Categories', count: initialCourses.length },
                  ...categorySummaries.map(cat => ({ value: cat.name, label: cat.name, count: cat.count })),
                ].map(opt => {
                  const isActive = selectedCategory === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      role="option"
                      aria-selected={isActive}
                      onClick={() => {
                        setSelectedCategory(opt.value);
                        setIsCategoryDropdownOpen(false);
                      }}
                      title={opt.label}
                      className={`explore-category-option ${isActive ? 'is-active' : ''}`}
                      style={{
                        background: isActive ? 'rgba(242,100,34,0.16)' : 'rgba(255,255,255,0.03)',
                        color: isActive ? '#fff' : '#cbd5e1',
                        border: `1px solid ${isActive ? 'var(--primary)' : 'rgba(255,255,255,0.06)'}`,
                        padding: '9px 11px',
                        borderRadius: '9px',
                        fontSize: '0.84rem',
                        fontWeight: isActive ? 700 : 500,
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '8px',
                        textAlign: 'left',
                        width: '100%',
                        lineHeight: 1.35,
                        transition: 'all 0.15s ease',
                      }}
                    >
                      <span>{opt.label}</span>
                      <span style={{
                        fontSize: '0.72rem',
                        padding: '2px 8px',
                        borderRadius: '12px',
                        background: isActive ? 'var(--primary)' : 'rgba(255,255,255,0.08)',
                        color: isActive ? '#fff' : '#94a3b8',
                        fontWeight: 700,
                        flexShrink: 0,
                      }}>
                        {opt.count}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* ACCESS PILLS */}
          <div>
            <h4 style={{ fontSize: '0.9rem', color: '#888', marginBottom: '15px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '1px' }}>Access Plan</h4>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              {accessLevels.map(lvl => {
                 const isActive = selectedAccess === lvl;
                 let badgeColor = '#fff';
                 if(lvl === 'PLATINUM') badgeColor = '#e5e4e2';
                 if(lvl === 'GOLD') badgeColor = '#ffd700';
                 if(lvl === 'PAID') badgeColor = '#46d369';
                 
                 return (
                  <button
                    key={lvl} 
                    onClick={() => setSelectedAccess(lvl)}
                    style={{ 
                       background: isActive ? 'rgba(255,255,255,0.1)' : 'transparent',
                       color: isActive ? '#fff' : '#aaa',
                       border: '1px solid',
                       borderColor: isActive ? 'rgba(255,255,255,0.2)' : 'transparent',
                       padding: '10px 15px',
                       borderRadius: '8px',
                       fontSize: '0.95rem',
                       fontWeight: isActive ? 700 : 500,
                       cursor: 'pointer',
                       display: 'flex',
                       alignItems: 'center',
                       justifyContent: 'space-between',
                       transition: 'all 0.2s',
                       textAlign: 'left'
                    }}
                    onMouseEnter={e => !isActive && (e.currentTarget.style.background = 'rgba(255,255,255,0.05)')}
                    onMouseLeave={e => !isActive && (e.currentTarget.style.background = 'transparent')}
                  >
                    <span>{lvl}</span>
                    {isActive && <span style={{ color: 'var(--primary)', fontSize: '1.2rem' }}>✓</span>}
                  </button>
                 );
              })}
            </div>
          </div>

          {/* CONTENT TYPE PILLS */}
          <div style={{ marginTop: '35px', marginBottom: '35px' }}>
            <h4 style={{ fontSize: '0.9rem', color: '#888', marginBottom: '15px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '1px' }}>Content Type</h4>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '10px' }}>
              {contentTypes.map(type => {
                const isActive = selectedContentType === type;
                return (
                  <button
                    key={type} 
                    onClick={() => setSelectedContentType(type)}
                    style={{ 
                       background: isActive ? 'var(--primary)' : 'rgba(255,255,255,0.05)',
                       color: isActive ? '#fff' : '#ccc',
                       border: `1px solid ${isActive ? 'var(--primary)' : 'rgba(255,255,255,0.1)'}`,
                       width: '100%',
                       minHeight: '40px',
                       padding: '8px 4px',
                       textAlign: 'center',
                       borderRadius: '20px',
                       fontSize: '0.8rem',
                       letterSpacing: '0.2px',
                       whiteSpace: 'nowrap',
                       fontWeight: isActive ? 800 : 500,
                       cursor: 'pointer',
                       transition: 'all 0.2s ease',
                       boxShadow: isActive ? '0 4px 15px rgba(242,100,34,0.4)' : 'none'
                    }}
                    onMouseEnter={e => !isActive && (e.currentTarget.style.background = 'rgba(255,255,255,0.1)')}
                    onMouseLeave={e => !isActive && (e.currentTarget.style.background = 'rgba(255,255,255,0.05)')}
                  >
                    {type}
                  </button>
                );
              })}
            </div>
          </div>

          {/* LANGUAGE FILTER */}
          <div>
            <h4 style={{ fontSize: '0.9rem', color: '#888', marginBottom: '12px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '1px' }}>Language</h4>
            <select
              aria-label="Filter by language"
              value={selectedLanguage}
              onChange={e => setSelectedLanguage(e.target.value)}
              style={{
                width: '100%',
                background: 'rgba(0,0,0,0.35)',
                color: '#fff',
                border: '1px solid rgba(255,255,255,0.14)',
                borderRadius: '10px',
                padding: '10px 12px',
                fontSize: '0.9rem',
                cursor: 'pointer',
              }}
            >
              {SEARCH_LANGUAGES.map(lang => (
                <option key={lang.code} value={lang.code} style={{ background: '#121214' }}>
                  {lang.nativeLabel}
                </option>
              ))}
            </select>
          </div>

        </aside>

        {/* RESULTS GRID */}
        <section>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '30px', background: 'rgba(255,255,255,0.02)', padding: '15px 25px', borderRadius: '12px', border: '1px solid rgba(255,255,255,0.05)', flexWrap: 'wrap', gap: '12px' }}>
            <h2 style={{ fontSize: 'clamp(1.25rem, 1.8vw, 1.5rem)', fontWeight: 700, margin: 0, color: '#fff' }}>
              {selectedCategory === 'All' ? 'All Content' : (selectedCategory ? selectedCategory.replace(/&amp;/g, '&') : '')}
              {selectedAccess !== 'All' && <span style={{ opacity: 0.5, fontSize: '1rem', marginLeft: '10px', fontWeight: 500 }}>| {selectedAccess}</span>}
              {selectedContentType !== 'All' && <span style={{ opacity: 0.5, fontSize: '1rem', marginLeft: '10px', fontWeight: 500 }}>| {selectedContentType === 'AUDIO' ? 'AUDIO & PODCASTS' : selectedContentType}</span>}
              {selectedLanguage !== 'All' && <span style={{ opacity: 0.5, fontSize: '1rem', marginLeft: '10px', fontWeight: 500 }}>| {selectedLanguage}</span>}
            </h2>
            <div style={{ display: 'flex', alignItems: 'center', gap: '15px', flexWrap: 'wrap' }}>
              {/* "Sort by" is a label, not part of every option (QA: "Sort:" was repeated inside the dropdown) */}
              <label htmlFor="explore-sort" style={{ color: '#94a3b8', fontSize: '0.85rem', fontWeight: 600, whiteSpace: 'nowrap' }}>
                Sort by
              </label>
              <select 
                id="explore-sort"
                value={selectedSort}
                onChange={e => setSelectedSort(e.target.value)}
                style={{
                  background: 'rgba(0,0,0,0.3)',
                  color: '#fff',
                  border: '1px solid rgba(255,255,255,0.1)',
                  padding: '8px 12px',
                  borderRadius: '8px',
                  fontSize: '0.9rem',
                  outline: 'none',
                  cursor: 'pointer'
                }}
              >
                {sortOptions.map(opt => <option key={opt} value={opt} style={{ background: '#121214' }}>{opt}</option>)}
              </select>
              {/* The category list already shows this category's count; only show a count here when the
                  other filters narrow it down (QA: the same count was shown twice) */}
              {filteredCourses.length !== selectedCategoryTotal && (
                <span style={{ background: 'rgba(242,100,34,0.15)', color: 'var(--primary)', padding: '6px 15px', borderRadius: '20px', fontSize: '0.85rem', fontWeight: 600 }}>
                  Showing {filteredCourses.length} of {selectedCategoryTotal}
                </span>
              )}
            </div>
          </div>
          
          {filteredCourses.length === 0 ? (
             <div style={{ textAlign: 'center', padding: '100px 20px', background: 'rgba(255,255,255,0.02)', borderRadius: '16px', border: '1px dashed rgba(255,255,255,0.1)' }}>
                <span style={{ fontSize: '4rem', marginBottom: '20px', display: 'block', opacity: 0.5 }}>🧭</span>
                <h3 style={{ fontSize: '1.5rem', marginBottom: '10px', fontWeight: 600 }}>No matches found</h3>
                <p style={{ color: '#aaa', fontSize: '1rem', maxWidth: '400px', margin: '0 auto', fontWeight: 300 }}>Try adjusting your filters to discover more content from our library.</p>
                <button 
                  onClick={() => { setSelectedCategory('All'); setSelectedAccess('All'); setSelectedContentType('All'); setSelectedLanguage('All'); setSearchQuery(''); }}
                  style={{ marginTop: '30px', padding: '12px 30px', background: 'var(--primary)', color: '#fff', border: 'none', borderRadius: '30px', cursor: 'pointer', fontWeight: 600, fontSize: '0.95rem', boxShadow: '0 5px 20px rgba(242,100,34,0.4)', transition: 'transform 0.2s' }}
                  onMouseEnter={e => e.currentTarget.style.transform = 'scale(1.05)'}
                  onMouseLeave={e => e.currentTarget.style.transform = 'scale(1)'}
                >
                  Clear All Filters
                </button>
             </div>
          ) : (
            <div className="explore-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: '35px' }}>
              {filteredCourses.map(course => (
                <Link 
                  href={`/watch/${canonicalCourseSlug(course.id)}`} 
                  key={course.id} 
                  className="poster explore-poster" 
                  style={{ 
                    width: '100%', 
                    aspectRatio: '16/9', 
                    position: 'relative', 
                    borderRadius: '12px', 
                    overflow: 'hidden',
                    background: '#121214',
                    border: '1px solid rgba(255,255,255,0.03)',
                    boxShadow: '0 10px 30px rgba(0,0,0,0.3)',
                    display: 'block'
                  }}
                >
                  <SeoImage
                    src={course.thumbnailUrl || '/assets/Balakanda.jpg'}
                    alt={course.imageAlt || (course.title ? `${course.title.replace(/&amp;/g, '&')} — Digital Sanskrit` : 'Vyoma Sanskrit course')}
                    fill
                    sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 280px"
                    className="explore-poster-img"
                    style={{
                      objectFit: 'cover',
                      transition: 'transform 0.6s cubic-bezier(0.16, 1, 0.3, 1)',
                    }}
                  />
                  
                  {/* NEWLY ADDED RIBBON */}
                  {course.showRibbon && (
                     <div className="new-ribbon" style={{ zIndex: 5 }}>Newly Added</div>
                  )}
 
                  {/* Middle Play Icon (Transparent / Glassmorphic) */}
                  <div className="middle-play-btn">
                    <svg viewBox="0 0 24 24" width="24" height="24">
                      <path d="M8 5v14l11-7z"/>
                    </svg>
                  </div>

                  <div className="poster-overlay" style={{
                    background: 'linear-gradient(to top, rgba(0,0,0,0.95) 0%, rgba(0,0,0,0.4) 60%, rgba(0,0,0,0) 100%)',
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'flex-end',
                    padding: '20px',
                    transition: 'opacity 0.3s ease'
                  }}>
                    <div className="poster-title" style={{ fontSize: '0.88rem', fontWeight: 400, textShadow: '0 2px 10px rgba(0,0,0,0.9)', marginTop: '10px', letterSpacing: '0.01em', lineHeight: '1.35', color: '#f1f5f9', fontFamily: "'Jost', 'Segoe UI', -apple-system, BlinkMacSystemFont, sans-serif" }}>{course.title ? course.title.replace(/&amp;/g, '&') : ''}</div>
                    <div className="poster-meta" style={{ marginTop: '8px', display: 'flex', alignItems: 'center', gap: '10px' }}>
                      {(() => {
                        const lvlUpper = String(course.accessLevel || '').toUpperCase();
                        const isPlatinum = lvlUpper.startsWith('PLATINUM');
                        const isGold = lvlUpper.startsWith('GOLD');
                        const isFree = lvlUpper === 'FREE';

                        const bg = isPlatinum
                          ? 'linear-gradient(135deg, #e5e4e2, #b0b0b0)'
                          : isGold
                            ? 'linear-gradient(135deg, #ffd700, #b8860b)'
                            : isFree
                              ? 'linear-gradient(135deg, #4ade80, #16a34a)'
                              : 'rgba(255,255,255,0.15)';

                        const border = isPlatinum
                          ? '1px solid rgba(255,255,255,0.6)'
                          : isGold
                            ? '1px solid rgba(255,235,100,0.6)'
                            : isFree
                              ? '1px solid rgba(134,239,172,0.7)'
                              : undefined;

                        const icon = isPlatinum ? '💎 ' : isGold ? '👑 ' : isFree ? '🔓 ' : '';
                        const label = course.accessLevel ? course.accessLevel.replace(/_/g, ' ') : '';

                        return (
                          <span className="poster-tag" style={{
                            background: bg,
                            color: (isPlatinum || isGold || isFree) ? '#000' : '#fff',
                            border: border,
                            fontWeight: 600,
                            padding: '2px 8px',
                            borderRadius: '4px',
                            fontSize: '0.75rem'
                          }}>
                            {icon}{label}
                          </span>
                        );
                      })()}
                      {course.category && (
                        <span style={{ fontSize: '0.75rem', color: '#aaa', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                          {course.category ? course.category.replace(/&amp;/g, '&') : ''}
                        </span>
                      )}
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </section>
 
      </div>

      <CategoryCta categoryName="Sanskrit" />
      
      {/* Interactive hover scale CSS for posters and matrix cards */}
      <style dangerouslySetInnerHTML={{__html: `
        .matrix-card {
          transition: transform 0.3s cubic-bezier(0.16, 1, 0.3, 1), box-shadow 0.3s cubic-bezier(0.16, 1, 0.3, 1), background 0.3s !important;
        }
        .matrix-card:hover {
          transform: translateY(-4px);
          box-shadow: 0 16px 35px rgba(0,0,0,0.5), inset 0 1px 0 rgba(255,255,255,0.15);
        }
        .explore-poster {
          transition: transform 0.4s cubic-bezier(0.16, 1, 0.3, 1), box-shadow 0.4s cubic-bezier(0.16, 1, 0.3, 1), border-color 0.4s;
        }
        .explore-poster:hover {
          transform: scale(1.04) translateY(-5px);
          box-shadow: 0 20px 40px rgba(0,0,0,0.6), 0 0 0 1px rgba(242,100,34,0.3);
          border-color: rgba(242,100,34,0.2) !important;
          z-index: 10;
        }
        .explore-poster:hover .explore-poster-img {
          transform: scale(1.08);
        }
        .explore-category-option:not(.is-active):hover {
          background: rgba(255,255,255,0.08) !important;
          color: #fff !important;
        }
        .explore-category-menu::-webkit-scrollbar {
          width: 6px;
        }
        .explore-category-menu::-webkit-scrollbar-thumb {
          background: rgba(255,255,255,0.16);
          border-radius: 3px;
        }
        @media (max-width: 900px) {
          .explore-layout {
            grid-template-columns: 1fr !important;
          }
          aside {
            position: static !important;
          }
        }
        @media (max-width: 600px) {
           .explore-grid {
             grid-template-columns: repeat(auto-fill, minmax(180px, 1fr)) !important;
             gap: 20px !important;
           }
           .explore-poster:hover {
             transform: scale(1.02); /* Less dramatic scaling on mobile */
           }
        }
      `}} />
    </div>
  );
}
