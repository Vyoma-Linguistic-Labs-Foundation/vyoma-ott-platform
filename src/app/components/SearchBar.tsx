"use client";

import { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { SEARCH_LANGUAGES } from '@/lib/multilingual-search';
import Link from 'next/link';
import { realDescription } from '@/lib/course-text';

export default function SearchBar() {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('All');
  const [topicCategory, setTopicCategory] = useState('All');
  const [language, setLanguage] = useState('All');
  const [topicCategories, setTopicCategories] = useState<string[]>([]);
  const [contentSearch, setContentSearch] = useState(false);
  const [results, setResults] = useState<any[]>([]);
  const [totalMatches, setTotalMatches] = useState(0);
  const [detectedLanguage, setDetectedLanguage] = useState<string | null>(null);
  const [hasSearched, setHasSearched] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [isOpen, setIsOpen] = useState(false);
  const [isSearching, setIsSearching] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const requestIdRef = useRef(0);
  const lastFilterSignatureRef = useRef('');

  const categories = ['All', 'Ebooks', 'Courses', 'Videos', 'Audios', 'Podcasts', 'Games'];
  const activeLanguageMeta =
    SEARCH_LANGUAGES.find((l) => l.code === language) || SEARCH_LANGUAGES[0];

  const trackSearchQuery = (q: string) => {
    const clean = q.trim();
    if (clean.length < 2) return;
    fetch('/api/search', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query: clean }),
      keepalive: true,
    }).catch(() => {});
  };

  useEffect(() => {
    if (!isOpen || topicCategories.length > 0) return;
    const controller = new AbortController();
    fetch('/api/search?meta=1', { signal: controller.signal })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data && Array.isArray(data.categories)) {
          setTopicCategories(data.categories);
        }
      })
      .catch(() => {});
    return () => {
      controller.abort();
    };
  }, [isOpen, topicCategories.length]);

  useEffect(() => {
    const cleanQ = query.trim();
    const shouldSearch =
      cleanQ.length >= 2 ||
      category !== 'All' ||
      topicCategory !== 'All' ||
      language !== 'All';

    const filterSig = `${category}|${topicCategory}|${language}|${contentSearch ? 1 : 0}`;
    const filterChanged = filterSig !== lastFilterSignatureRef.current;
    lastFilterSignatureRef.current = filterSig;

    if (!shouldSearch) {
      requestIdRef.current++;
      setResults([]);
      setTotalMatches(0);
      setDetectedLanguage(null);
      setSearchError(null);
      setHasSearched(false);
      setIsSearching(false);
      return;
    }

    const reqId = ++requestIdRef.current;
    const controller = new AbortController();
    const debounceMs = !filterChanged && cleanQ.length >= 2 ? 120 : 0;

    setIsSearching(true);
    setSearchError(null);

    const delayDebounce = setTimeout(async () => {
      try {
        const sp = new URLSearchParams();
        if (cleanQ) sp.set('q', cleanQ);
        if (category !== 'All') sp.set('category', category);
        if (topicCategory !== 'All') sp.set('topic', topicCategory);
        if (language !== 'All') sp.set('lang', language);
        if (contentSearch) sp.set('deep', '1');

        const resp = await fetch(`/api/search?${sp.toString()}`, {
          signal: controller.signal,
          cache: 'no-store',
        });
        if (!resp.ok) {
          throw new Error(`HTTP ${resp.status}`);
        }
        const res = await resp.json();
        if (reqId !== requestIdRef.current || controller.signal.aborted) return;

        if (Array.isArray(res.categories) && res.categories.length > 0 && topicCategories.length === 0) {
          setTopicCategories(res.categories);
        }
        setResults(Array.isArray(res.hits) ? res.hits : []);
        setTotalMatches(res.totalMatches ?? (res.hits?.length || 0));
        setDetectedLanguage(res.detectedLanguage || null);
        setSearchError(null);
        setHasSearched(true);
        setIsSearching(false);
      } catch (err: any) {
        if (err?.name === 'AbortError' || controller.signal.aborted || reqId !== requestIdRef.current) {
          return;
        }
        setSearchError('Could not complete search right now. Please try again.');
        setHasSearched(true);
        setIsSearching(false);
      }
    }, debounceMs);

    return () => {
      clearTimeout(delayDebounce);
      controller.abort();
    };
  }, [query, category, topicCategory, language, contentSearch]);

  useEffect(() => {
    if (isOpen && inputRef.current) {
      inputRef.current.focus();
    }
  }, [isOpen]);

  // Open modal if user hits cmd+k or ctrl+k
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault();
        setIsOpen(true);
      }
      if (e.key === 'Escape' && isOpen) {
        setIsOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen]);

  const resetAllFilters = () => {
    setQuery('');
    setCategory('All');
    setTopicCategory('All');
    setLanguage('All');
    setContentSearch(false);
  };

  // Closing the search starts the next one fresh (iPhone QA: the old query and results stayed)
  useEffect(() => {
    if (!isOpen) {
      resetAllFilters();
      setResults([]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  const quickMultilingualSamples = [
    { label: 'संस्कृतम् • रामायण', value: 'रामायण' },
    { label: 'ಕನ್ನಡ • ಭಗವದ್ಗೀತೆ', value: 'ಭಗವದ್ಗೀತೆ' },
    { label: 'தமிழ் • கீதை', value: 'கீதை' },
    { label: 'తెలుగు • రామాయణం', value: 'రామాయణం' },
    { label: 'हिन्दी • कथा', value: 'कथा' },
  ];

  return (
    <>
      {/* TRIGGER BUTTON (in NavBar) */}
      <button
        type="button"
        onClick={() => setIsOpen(true)}
        style={{
          background: 'rgba(255,255,255,0.1)',
          border: '1px solid rgba(255,255,255,0.15)',
          borderRadius: '24px',
          padding: '6px 16px',
          color: '#aaa',
          display: 'flex',
          alignItems: 'center',
          gap: '8px',
          cursor: 'pointer',
          width: '180px',
          transition: 'all 0.3s'
        }}
        onMouseEnter={(e) => e.currentTarget.style.background = 'rgba(255,255,255,0.15)'}
        onMouseLeave={(e) => e.currentTarget.style.background = 'rgba(255,255,255,0.1)'}
      >
        <svg style={{ width: '16px', height: '16px', flexShrink: 0 }} fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"></path>
        </svg>
        <span style={{ fontSize: '0.9rem', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>Search...</span>
      </button>

      {/* FULL SCREEN MODAL (portaled to body so navbar backdrop-filter/z-index doesn't clip top 40px) */}
      {isOpen && typeof document !== 'undefined' && createPortal(
        <div
          className="search-modal-overlay"
          style={{
            position: 'fixed',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            width: '100vw',
            height: '100dvh',
            background: 'rgba(6, 8, 12, 0.96)',
            backdropFilter: 'blur(20px)',
            zIndex: 99999,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            padding: 'clamp(20px, 4vw, 56px) clamp(14px, 4vw, 40px)',
            overflowY: 'auto',
            boxSizing: 'border-box',
          }}
        >
          {/* CLOSE BUTTON */}
          <button
            type="button"
            aria-label="Close search"
            onClick={() => setIsOpen(false)}
            style={{
              position: 'fixed',
              top: 'clamp(14px, 3vw, 32px)',
              right: 'clamp(14px, 3vw, 40px)',
              background: 'rgba(255,255,255,0.12)',
              border: 'none',
              borderRadius: '50%',
              width: '44px',
              height: '44px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#fff',
              cursor: 'pointer',
              transition: 'all 0.3s',
              zIndex: 10
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.background = '#f26422';
              e.currentTarget.style.transform = 'scale(1.1)';
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.background = 'rgba(255,255,255,0.12)';
              e.currentTarget.style.transform = 'scale(1)';
            }}
          >
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <line x1="18" y1="6" x2="6" y2="18"></line>
              <line x1="6" y1="6" x2="18" y2="18"></line>
            </svg>
          </button>

          <div style={{ width: '100%', maxWidth: '1200px', display: 'flex', flexDirection: 'column', alignItems: 'center', marginTop: '24px' }}>

            {/* HERO SEARCH INPUT */}
            <div style={{ width: '100%', maxWidth: '860px', position: 'relative', marginBottom: '26px' }}>
              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={activeLanguageMeta.samplePlaceholder}
                style={{
                  width: '100%',
                  background: 'none',
                  border: 'none',
                  borderBottom: '2px solid rgba(255,255,255,0.2)',
                  color: '#fff',
                  padding: '16px 40px 16px 0',
                  fontSize: 'clamp(1.2rem, 3.2vw, 2.3rem)',
                  fontWeight: 700,
                  outline: 'none',
                  transition: 'border-color 0.3s',
                  textAlign: 'center',
                  boxSizing: 'border-box',
                }}
                onFocus={(e) => e.currentTarget.style.borderBottomColor = '#f26422'}
                onBlur={(e) => e.currentTarget.style.borderBottomColor = 'rgba(255,255,255,0.2)'}
              />
              {isSearching && (
                <div style={{ position: 'absolute', right: '0', top: '50%', transform: 'translateY(-50%)', width: '26px', height: '26px', border: '3px solid rgba(242, 100, 34, 0.2)', borderTopColor: '#f26422', borderRadius: '50%', animation: 'spin 1s linear infinite' }}></div>
              )}
            </div>

            {/* FORMAT / CONTENT TYPE PILL FILTERS */}
            <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', justifyContent: 'center', marginBottom: '18px' }}>
              {categories.map(c => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setCategory(c)}
                  style={{
                    background: category === c ? 'linear-gradient(135deg, #f26422 0%, #ff8c00 100%)' : 'rgba(255,255,255,0.06)',
                    color: category === c ? '#fff' : '#bbb',
                    border: '1px solid',
                    borderColor: category === c ? 'transparent' : 'rgba(255,255,255,0.12)',
                    padding: '9px 20px',
                    borderRadius: '30px',
                    fontSize: '0.88rem',
                    fontWeight: 600,
                    cursor: 'pointer',
                    transition: 'all 0.2s',
                    boxShadow: category === c ? '0 8px 18px rgba(242, 100, 34, 0.3)' : 'none'
                  }}
                >
                  {c}
                </button>
              ))}
            </div>

            {/* TOPIC CATEGORY, MULTILINGUAL SELECTOR & OPTIONS BAR */}
            <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '14px', flexWrap: 'wrap', marginBottom: '22px', width: '100%' }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.85rem', color: '#fff' }}>
                <span style={{ fontWeight: 700 }}>Category:</span>
                <select
                  aria-label="Filter by topic category"
                  value={topicCategory}
                  onChange={(e) => setTopicCategory(e.target.value)}
                  style={{
                    background: 'rgba(255,255,255,0.07)',
                    color: '#cbd5e1',
                    border: '1px solid rgba(255,255,255,0.18)',
                    borderRadius: '10px',
                    padding: '8px 12px',
                    fontSize: '0.85rem',
                    fontWeight: 300,
                    fontFamily: 'inherit',
                    cursor: 'pointer',
                    maxWidth: '240px',
                  }}
                >
                  <option value="All" style={{ background: '#111622', color: '#cbd5e1', fontWeight: 400 }}>All Categories</option>
                  {topicCategories.map((tc) => (
                    <option key={tc} value={tc} style={{ background: '#111622', color: '#cbd5e1', fontWeight: 400 }}>
                      {tc}
                    </option>
                  ))}
                </select>
              </label>

              <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.85rem', color: '#fff' }}>
                <span style={{ fontWeight: 700 }}>Language:</span>
                <select
                  aria-label="Filter by language"
                  value={language}
                  onChange={(e) => setLanguage(e.target.value)}
                  style={{
                    background: 'rgba(255,255,255,0.07)',
                    color: '#cbd5e1',
                    border: '1px solid rgba(255,255,255,0.18)',
                    borderRadius: '10px',
                    padding: '8px 12px',
                    fontSize: '0.85rem',
                    fontWeight: 300,
                    fontFamily: 'inherit',
                    cursor: 'pointer',
                  }}
                >
                  {SEARCH_LANGUAGES.map((lang) => (
                    <option key={lang.code} value={lang.code} style={{ background: '#111622', color: '#cbd5e1', fontWeight: 400 }}>
                      {lang.nativeLabel}
                    </option>
                  ))}
                </select>
              </label>

              <label style={{ display: 'flex', alignItems: 'center', cursor: 'pointer', gap: '8px', color: contentSearch ? '#fff' : '#999', fontSize: '0.85rem' }}>
                <input
                  type="checkbox"
                  checked={contentSearch}
                  onChange={(e) => setContentSearch(e.target.checked)}
                  style={{ cursor: 'pointer', width: '16px', height: '16px', accentColor: '#f26422' }}
                />
                <span style={{ fontWeight: contentSearch ? 700 : 500 }}>Deep Content &amp; Keyword Search</span>
              </label>

              {(query || category !== 'All' || topicCategory !== 'All' || language !== 'All' || contentSearch) && (
                <button
                  type="button"
                  onClick={resetAllFilters}
                  style={{
                    background: 'rgba(255,255,255,0.08)',
                    border: '1px solid rgba(255,255,255,0.16)',
                    color: '#f26422',
                    padding: '7px 14px',
                    borderRadius: '10px',
                    fontSize: '0.82rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  Clear Filters
                </button>
              )}
            </div>

            {/* QUICK MULTILINGUAL SCRIPT EXAMPLES WHEN EMPTY */}
            {!hasSearched && !isSearching && (
              <div style={{ textAlign: 'center', marginBottom: '26px', maxWidth: '800px' }}>
                <div style={{ fontSize: '0.8rem', color: '#888', marginBottom: '10px' }}>
                  Try searching in Sanskrit, English, Kannada, Tamil, Telugu, Hindi &amp; more — or pick a format/category above:
                </div>
                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', justifyContent: 'center' }}>
                  {quickMultilingualSamples.map((s) => (
                    <button
                      key={s.value}
                      type="button"
                      onClick={() => setQuery(s.value)}
                      style={{
                        background: 'rgba(255,255,255,0.04)',
                        border: '1px solid rgba(255,255,255,0.1)',
                        color: '#cbd5e1',
                        padding: '6px 12px',
                        borderRadius: '16px',
                        fontSize: '0.78rem',
                        cursor: 'pointer',
                      }}
                    >
                      {s.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* RESULTS METADATA */}
            {hasSearched && !isSearching && (
              <div style={{ width: '100%', textAlign: 'left', color: '#94a3b8', fontSize: '0.95rem', marginBottom: '20px', borderBottom: '1px solid rgba(255,255,255,0.08)', paddingBottom: '10px', display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px' }}>
                <span>
                  Showing <strong style={{ color: '#fff' }}>{results.length}</strong>
                  {totalMatches > results.length ? ` of ${totalMatches}` : ''} result{results.length === 1 ? '' : 's'}
                  {query.trim() ? ` for "${query.trim()}"` : ''}
                  {category !== 'All' ? ` in ${category}` : ''}
                  {topicCategory !== 'All' ? ` • ${topicCategory}` : ''}
                  {language !== 'All' ? ` • ${activeLanguageMeta.label}` : ''}
                </span>
                {detectedLanguage && (
                  <span style={{ color: '#46d369', fontSize: '0.82rem', fontWeight: 600 }}>
                    Multilingual match ({detectedLanguage})
                  </span>
                )}
              </div>
            )}

            {/* EMPTY OR ERROR RESULTS FEEDBACK */}
            {hasSearched && !isSearching && searchError && (
              <div style={{ textAlign: 'center', padding: '40px 20px', background: 'rgba(239,68,68,0.08)', borderRadius: '16px', border: '1px solid rgba(239,68,68,0.28)', width: '100%', maxWidth: '640px' }}>
                <p style={{ color: '#fca5a5', fontSize: '1rem', marginBottom: '14px' }}>
                  {searchError}
                </p>
                <button
                  type="button"
                  onClick={() => setQuery((prev) => (prev ? `${prev} ` : ''))}
                  style={{
                    background: '#f26422',
                    color: '#fff',
                    border: 'none',
                    padding: '10px 20px',
                    borderRadius: '24px',
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  Retry Search
                </button>
              </div>
            )}

            {hasSearched && !isSearching && !searchError && results.length === 0 && (
              <div style={{ textAlign: 'center', padding: '50px 20px', background: 'rgba(255,255,255,0.03)', borderRadius: '16px', border: '1px dashed rgba(255,255,255,0.12)', width: '100%', maxWidth: '640px' }}>
                <p style={{ color: '#cbd5e1', fontSize: '1.05rem', marginBottom: '14px' }}>
                  No matching titles found for {category !== 'All' ? `${category}` : 'your search'}
                  {topicCategory !== 'All' ? ` under "${topicCategory}"` : ''}
                  {language !== 'All' ? ` (${activeLanguageMeta.label})` : ''}.
                </p>
                <div style={{ display: 'flex', gap: '12px', justifyContent: 'center', flexWrap: 'wrap' }}>
                  {topicCategory !== 'All' && (
                    <button
                      type="button"
                      onClick={() => setTopicCategory('All')}
                      style={{
                        background: 'rgba(242,100,34,0.16)',
                        color: '#ff9b6a',
                        border: '1px solid rgba(242,100,34,0.4)',
                        padding: '10px 20px',
                        borderRadius: '24px',
                        fontWeight: 700,
                        cursor: 'pointer',
                      }}
                    >
                      Search All Categories
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={resetAllFilters}
                    style={{
                      background: '#f26422',
                      color: '#fff',
                      border: 'none',
                      padding: '10px 20px',
                      borderRadius: '24px',
                      fontWeight: 700,
                      cursor: 'pointer',
                    }}
                  >
                    Reset Filters
                  </button>
                  <Link
                    href="/explore"
                    onClick={() => setIsOpen(false)}
                    style={{
                      background: 'rgba(255,255,255,0.08)',
                      color: '#fff',
                      border: '1px solid rgba(255,255,255,0.15)',
                      padding: '10px 20px',
                      borderRadius: '24px',
                      textDecoration: 'none',
                      fontWeight: 600,
                    }}
                  >
                    Open Explore Hub
                  </Link>
                </div>
              </div>
            )}

            {/* RESULTS GRID */}
            {results.length > 0 && (
              <div style={{
                width: '100%',
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 280px), 1fr))',
                gap: '24px'
              }}>
                {results.map((item: any) => (
                  <Link
                    key={`${item.type}-${item.id}`}
                    href={item.url}
                    onClick={() => {
                      trackSearchQuery(query);
                      setIsOpen(false);
                    }}
                    style={{ textDecoration: 'none' }}
                  >
                    <div style={{
                      background: 'rgba(255, 255, 255, 0.03)',
                      border: '1px solid rgba(255,255,255,0.06)',
                      borderRadius: '16px',
                      height: '330px',
                      display: 'flex',
                      flexDirection: 'column',
                      transition: 'all 0.3s ease',
                      cursor: 'pointer',
                      overflow: 'hidden'
                    }}
                    onMouseEnter={(e) => {
                      e.currentTarget.style.borderColor = 'rgba(242, 100, 34, 0.5)';
                      e.currentTarget.style.background = 'rgba(242, 100, 34, 0.06)';
                      e.currentTarget.style.transform = 'translateY(-4px)';
                    }}
                    onMouseLeave={(e) => {
                      e.currentTarget.style.borderColor = 'rgba(255,255,255,0.06)';
                      e.currentTarget.style.background = 'rgba(255, 255, 255, 0.03)';
                      e.currentTarget.style.transform = 'translateY(0)';
                    }}
                    >
                      {/* CARD HEADER WITH THUMBNAIL & BADGE */}
                      <div style={{ position: 'relative', height: '155px', flexShrink: 0, overflow: 'hidden' }}>
                        <img
                          src={item.thumbnail || 'https://placehold.co/400x150/1a1f2e/ffffff?text=Vyoma'}
                          alt={String(item.title || '').replace(/<[^>]*>/g, '')}
                          style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                        />
                        <div style={{ position: 'absolute', top: 0, left: 0, width: '100%', height: '100%', background: 'linear-gradient(to bottom, rgba(0,0,0,0), #06080c)' }} />

                        <div style={{
                          position: 'absolute',
                          bottom: '12px',
                          left: '16px',
                          right: '16px',
                          display: 'flex',
                          justifyContent: 'flex-start',
                        }}>
                          <span style={{
                            background: 'rgba(242, 100, 34, 0.92)',
                            backdropFilter: 'blur(5px)',
                            color: '#fff',
                            fontSize: '0.65rem',
                            fontWeight: 800,
                            padding: '4px 10px',
                            borderRadius: '20px',
                            letterSpacing: '0.6px',
                            maxWidth: '100%',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                          }}>
                            {item.badge}
                          </span>
                        </div>
                      </div>

                      {/* CARD CONTENT */}
                      <div style={{ padding: '16px', flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden', zIndex: 2 }}>
                        <h3
                          style={{ fontSize: '1.08rem', color: '#fff', fontWeight: 700, marginBottom: '8px', lineHeight: '1.3' }}
                          dangerouslySetInnerHTML={{ __html: item.title }}
                        />

                        <div
                          className="search-desc-scroll"
                          style={{
                            flex: 1,
                            overflowY: 'auto',
                            fontSize: '0.86rem',
                            lineHeight: '1.55',
                            color: '#a0a5b5',
                            paddingRight: '6px'
                          }}
                          dangerouslySetInnerHTML={{ __html: realDescription(item.description) || 'No description available for this content.' }}
                        />
                      </div>
                    </div>
                  </Link>
                ))}
              </div>
            )}

          </div>
        </div>,
        document.body
      )}

      {/* GLOBAL CSS FOR HIGHLIGHTS */}
      <style dangerouslySetInnerHTML={{__html: `
        mark {
          background-color: transparent !important;
          color: #f26422 !important;
          font-weight: 900;
          text-decoration: underline;
          text-decoration-color: rgba(242, 100, 34, 0.4);
          text-decoration-thickness: 3px;
          text-underline-offset: 3px;
        }
        
        .search-desc-scroll::-webkit-scrollbar {
          width: 0px;
        }
        
        @keyframes spin {
          to { transform: translateY(-50%) rotate(360deg); }
        }
      `}} />
    </>
  );
}
