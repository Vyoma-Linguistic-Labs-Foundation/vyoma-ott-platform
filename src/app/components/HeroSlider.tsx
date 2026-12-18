"use client";

import { useState, useEffect, useRef } from 'react';
import MatchBadge from './MatchBadge';
import { realDescription } from '@/lib/course-text';
import Link from 'next/link';
import SeoImage from './SeoImage';
import { canonicalCourseSlug } from '@/lib/course-redirects';
import { contentTypeDisplay, isVideoContent } from '@/lib/content-label';
import BannerSaveButton from './BannerSaveButton';


interface SliderItem {
  id: string;
  title: string;
  description: string;
  thumbnailUrl: string | null;
  accessLevel: string | null;
  contentType?: string;
  imageAlt?: string | null;
  createdAt?: Date | string | null;
  _count?: { episodes: number };
}

/** Real details for the slide's meta line: type, episode count, and HD for video only. */
function slideMeta(item: SliderItem) {
  const episodes = item._count?.episodes ?? 0;
  const unit = (item.contentType || '').toUpperCase() === 'EBOOK' ? 'part' : 'episode';
  return {
    type: contentTypeDisplay(item.contentType),
    episodes: episodes > 1 ? `${episodes} ${unit}s` : null,
    hd: isVideoContent(item.contentType),
  };
}

export default function HeroSlider({ items }: { items: SliderItem[] }) {
  const [index, setIndex] = useState(0);
  const [isHovered, setIsHovered] = useState(false);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);

  const count = items?.length ?? 0;
  const goPrev = () => {
    if (count <= 1) return;
    setIndex((prev) => (prev - 1 + count) % count);
  };
  const goNext = () => {
    if (count <= 1) return;
    setIndex((prev) => (prev + 1) % count);
  };

  // Auto-advance the hero banner every 7 seconds (paused while hovering)
  useEffect(() => {
    if (count <= 1 || isHovered) return;
    const timer = setInterval(() => {
      setIndex((prev) => (prev + 1) % count);
    }, 7000);
    return () => clearInterval(timer);
  }, [count, index, isHovered]);

  if (!items || items.length === 0) {
    return (
      <section className="hero" style={{ backgroundImage: `url('/assets/Bala-new.jpg')`, padding: '0 5%' }}>
        <div className="hero-content" style={{ padding: '105px 0 25px 0' }}>
          <h1 className="hero-title" style={{ fontFamily: "'Jost', 'Segoe UI', -apple-system, BlinkMacSystemFont, sans-serif", fontWeight: 600 }}>Srimad Valmiki Ramayana</h1>
          <p className="hero-desc" style={{ fontFamily: "'Jost', 'Segoe UI', -apple-system, BlinkMacSystemFont, sans-serif", fontWeight: 400 }}>Embark on the eternal epic narrative of standard values and righteous living.</p>
        </div>
      </section>
    );
  }

  return (
    <div
      className="hero-slider-wrapper"
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      onTouchStart={(e) => {
        const t = e.touches[0];
        touchStartRef.current = t ? { x: t.clientX, y: t.clientY } : null;
      }}
      onTouchEnd={(e) => {
        const start = touchStartRef.current;
        const t = e.changedTouches[0];
        touchStartRef.current = null;
        if (!start || !t) return;
        const dx = t.clientX - start.x;
        const dy = t.clientY - start.y;
        if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.4) {
          if (dx < 0) goNext();
          else goPrev();
        }
      }}
      style={{ position: 'relative', width: '100%', overflow: 'hidden', background: '#000' }}
    >
      {items.map((item, i) => {
        const isActive = i === index;
        const bgImg = item.thumbnailUrl || '/assets/Bala-new.jpg';
        // Manual slides (Admin → Front Slider) are announcements, not courses: no type line and
        // no Open / Save / More Info buttons (they would point at a course that doesn't exist)
        const isManual = (item.contentType || '').toUpperCase() === 'CUSTOM';
        const cleanDesc = realDescription(item.description).replace(/<[^>]*>/g, ''); // Strip HTML if any
        const displayDesc = cleanDesc.length > 180 ? cleanDesc.substring(0, 180) + "..." : cleanDesc;

        return (
          <div
            key={item.id}
            style={{
              position: 'absolute',
              top: 0,
              left: 0,
              right: 0,
              bottom: 0,
              opacity: isActive ? 1 : 0,
              transition: 'opacity 1.0s ease-in-out',
              zIndex: isActive ? 2 : 1,
              pointerEvents: isActive ? 'all' : 'none'
            }}
          >
            {/* --- DESKTOP SLIDER --- */}
            <div className="desktop-only" style={{ height: '100%', width: '100%', position: 'relative', overflow: 'hidden' }}>
              <section className="hero" style={{ 
                position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, height: '100%', minHeight: '100%',
                display: 'flex', alignItems: 'center', padding: '0 5%'
              }}>
                {/* Full-width Cover Image, pushed to the right */}
                <SeoImage
                  src={bgImg}
                  alt={item.imageAlt || `${(item.title || 'Featured Series').replace(/&amp;/g, '&')} — Digital Sanskrit OTT`}
                  fill
                  priority={i === 0}
                  fetchPriority={i === 0 ? 'high' : 'auto'}
                  sizes="100vw"
                  style={{
                    objectFit: 'cover',
                    objectPosition: 'right top',
                    zIndex: 0,
                  }}
                />

                {/* Subtle cinematic gradient: protects text on left while keeping artwork completely visible */}
                <div style={{
                  position: 'absolute',
                  top: 0, left: 0, right: 0, bottom: 0,
                  background: `
                    linear-gradient(90deg, rgba(3,11,23,0.96) 0%, rgba(3,11,23,0.85) 30%, rgba(3,11,23,0.45) 55%, rgba(3,11,23,0.05) 75%, transparent 100%),
                    linear-gradient(0deg, #030b17 0%, rgba(3,11,23,0) 25%)
                  `,
                  zIndex: 1
                }} />

                <div className="hero-content" style={{
                  position: 'relative',
                  zIndex: 2,
                  transform: isActive ? 'translateY(0)' : 'translateY(16px)',
                  opacity: isActive ? 1 : 0,
                  transition: 'all 0.8s cubic-bezier(0.25, 1, 0.5, 1)',
                  transitionDelay: '0.1s',
                  padding: '95px 0 25px 0', 
                  maxWidth: 'min(100%, 620px)'
                }}>
                  {!isManual && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: '14px', marginBottom: '12px', color: '#c4c4c4', fontSize: '0.85rem', fontWeight: 400, letterSpacing: '0.5px' }}>
                    <MatchBadge courseId={item.id} style={{ fontWeight: 700 }} />
                    <span>{slideMeta(item).type}</span>
                    {slideMeta(item).episodes && <span>{slideMeta(item).episodes}</span>}
                    {slideMeta(item).hd && <span style={{ border: '1px solid rgba(255,255,255,0.3)', padding: '1px 6px', borderRadius: '3px', fontSize: '0.7rem', color: '#e0e0e0' }}>HD</span>}
                  </div>
                  )}

                  {i === 0 ? (
                    <h1
                      className="hero-title"
                      style={{
                        textShadow: '0 3px 16px rgba(0,0,0,0.8)',
                        fontSize: 'var(--fs-heading)',
                        fontWeight: 600,
                        lineHeight: '1.25',
                        marginBottom: '14px',
                        color: '#ffffff',
                        fontFamily: "'Jost', 'Segoe UI', -apple-system, BlinkMacSystemFont, sans-serif",
                        letterSpacing: '-0.3px',
                      }}
                    >
                      {item.title ? item.title.replace(/&amp;/g, '&') : ''}
                    </h1>
                  ) : (
                    <h2
                      className="hero-title"
                      style={{
                        textShadow: '0 3px 16px rgba(0,0,0,0.8)',
                        fontSize: 'var(--fs-heading)',
                        fontWeight: 600,
                        lineHeight: '1.25',
                        marginTop: 0,
                        marginBottom: '14px',
                        color: '#ffffff',
                        fontFamily: "'Jost', 'Segoe UI', -apple-system, BlinkMacSystemFont, sans-serif",
                        letterSpacing: '-0.3px',
                      }}
                    >
                      {item.title ? item.title.replace(/&amp;/g, '&') : ''}
                    </h2>
                  )}

                  <p className="hero-desc" style={{ 
                    fontSize: '0.95rem', 
                    lineHeight: '1.65', 
                    marginBottom: '20px',
                    color: 'rgba(255, 255, 255, 0.88)',
                    textShadow: '0 2px 10px rgba(0,0,0,0.9)',
                    display: '-webkit-box',
                    WebkitLineClamp: 3,
                    WebkitBoxOrient: 'vertical',
                    overflow: 'hidden',
                    fontFamily: "'Jost', 'Segoe UI', -apple-system, BlinkMacSystemFont, sans-serif",
                    fontWeight: 400,
                    letterSpacing: '0.01em'
                  }}>
                    {displayDesc ? displayDesc.replace(/&amp;/g, '&') : ''}
                  </p>

                  {!isManual && (
                  <div className="hero-buttons" style={{ display: 'flex', gap: '12px' }}>
                    <Link href={`/watch/${canonicalCourseSlug(item.id)}?play=1`} style={{ 
                      padding: '8px 24px', 
                      fontSize: '0.95rem', 
                      fontWeight: 600,
                      background: 'var(--primary, #f26422)',
                      color: '#ffffff',
                      borderRadius: '6px',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '8px',
                      letterSpacing: '0.3px'
                    }}>
                      <span style={{ fontSize: '1.2rem' }}>▶</span> Open
                    </Link>
                    <BannerSaveButton courseId={item.id} compact />
                    <Link href={`/watch/${canonicalCourseSlug(item.id)}#course-details`} style={{ 
                      padding: '8px 24px', 
                      fontSize: '0.95rem', 
                      fontWeight: 600,
                      background: 'rgba(80, 80, 82, 0.65)',
                      color: '#ffffff',
                      borderRadius: '6px',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '8px',
                      letterSpacing: '0.3px'
                    }}>
                      <span style={{ fontSize: '1.2rem', color: '#ffffff' }}>ℹ</span> More Info
                    </Link>
                  </div>
                  )}
                </div>
              </section>
            </div>

            {/* --- MOBILE SLIDER (Netflix Poster Style) --- */}
            <div className="mobile-only" style={{ height: '100%', minHeight: '100%', width: '100%', position: 'relative', overflow: 'hidden' }}>
              {/* Blurred atmospheric background */}
              <div style={{
                position: 'absolute',
                top: '-10%', left: '-10%', right: '-10%', bottom: '-10%',
                backgroundImage: `url('${bgImg}')`,
                backgroundSize: 'cover',
                backgroundPosition: 'center',
                filter: 'blur(20px) brightness(0.6)',
                zIndex: 0
              }} />
              
              {/* Uncropped sharp foreground image centered in top half */}
              <div style={{
                position: 'absolute',
                top: '82px',
                left: '5%',
                right: '5%',
                height: '38%',
                backgroundImage: `url('${bgImg}')`,
                backgroundSize: 'contain',
                backgroundPosition: 'center',
                backgroundRepeat: 'no-repeat',
                filter: 'drop-shadow(0 15px 25px rgba(0,0,0,0.8))',
                zIndex: 1
              }} />

              {/* Bottom gradient fade up to text */}
              <div style={{
                position: 'absolute',
                top: '36%', left: 0, right: 0, bottom: 0,
                background: 'linear-gradient(to top, #030b17 0%, #030b17 28%, rgba(3,11,23,0.82) 58%, transparent 100%)',
                zIndex: 1
              }} />

              <div style={{
                position: 'absolute',
                // Keep Play / Info comfortably above .hero-dots (bottom: 14px) on every phone height
                bottom: '54px',
                left: 0,
                right: 0,
                zIndex: 2,
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                textAlign: 'center',
                padding: '0 20px',
                transform: isActive ? 'translateY(0)' : 'translateY(20px)',
                opacity: isActive ? 1 : 0,
                transition: 'all 1.0s cubic-bezier(0.25, 1, 0.5, 1)',
                transitionDelay: '0.15s'
              }}>
                {!isManual && (
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '10px', marginBottom: '6px', color: '#c4c4c4', fontSize: '0.75rem', fontWeight: 400 }}>
                  <MatchBadge courseId={item.id} style={{ fontWeight: 700 }} />
                  <span>{slideMeta(item).type}</span>
                  {slideMeta(item).hd && <span style={{ border: '1px solid rgba(255,255,255,0.3)', padding: '1px 4px', borderRadius: '3px' }}>HD</span>}
                </div>
                )}

                <h2 style={{ 
                  fontSize: 'var(--fs-section)', 
                  fontWeight: 600,
                  lineHeight: '1.22',
                  marginTop: 0,
                  marginBottom: '12px',
                  color: '#ffffff',
                  textShadow: '0 2px 10px rgba(0,0,0,0.8)',
                  letterSpacing: '-0.3px',
                  display: '-webkit-box',
                  WebkitLineClamp: 2,
                  WebkitBoxOrient: 'vertical',
                  overflow: 'hidden'
                }}>
                  {item.title ? item.title.replace(/&amp;/g, '&') : ''}
                </h2>

                {!isManual && (
                <div style={{ display: 'flex', gap: '10px', width: '100%', justifyContent: 'center' }}>
                  <Link href={`/watch/${canonicalCourseSlug(item.id)}?play=1`} style={{ 
                    flex: 1,
                    padding: '12px 0', 
                    fontSize: '1rem', 
                    fontWeight: 600,
                    background: '#ffffff',
                    color: '#000000',
                    borderRadius: '4px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '8px',
                    letterSpacing: '0.3px'
                  }}>
                    <span style={{ fontSize: '1.2rem' }}>▶</span> Open
                  </Link>
                  <BannerSaveButton courseId={item.id} compact />
                  <Link href={`/watch/${canonicalCourseSlug(item.id)}#course-details`} style={{ 
                    flex: 1,
                    padding: '12px 0', 
                    fontSize: '1rem', 
                    fontWeight: 600,
                    background: 'rgba(80, 80, 82, 0.8)',
                    color: '#ffffff',
                    borderRadius: '4px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '8px'
                  }}>
                    <span style={{ fontSize: '1.2rem' }}>ℹ</span> Info
                  </Link>
                </div>
                )}
              </div>
            </div>
          </div>
        );
      })}

      {/* SMALL HOVER NAV ARROWS */}
      {items.length > 1 && (
        <>
          <button
            type="button"
            className="hero-nav-arrow hero-nav-arrow--prev"
            onClick={goPrev}
            aria-label="Previous slide"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <polyline points="15 18 9 12 15 6" />
            </svg>
          </button>
          <button
            type="button"
            className="hero-nav-arrow hero-nav-arrow--next"
            onClick={goNext}
            aria-label="Next slide"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <polyline points="9 18 15 12 9 6" />
            </svg>
          </button>
        </>
      )}

      {/* PAGINATION DOTS NAVIGATION OVERLAY */}
      {items.length > 1 && (
        <div className="hero-dots" style={{
          position: 'absolute',
          bottom: '22px',
          right: '5%',
          zIndex: 20,
          display: 'flex',
          gap: '8px'
        }}>
          {items.map((_, i) => (
            <button
              key={i}
              onClick={() => setIndex(i)}
              style={{
                width: i === index ? '28px' : '9px',
                height: '8px',
                borderRadius: '4px',
                background: i === index ? 'var(--primary)' : 'rgba(255,255,255,0.3)',
                border: 'none',
                cursor: 'pointer',
                transition: 'all 0.3s ease',
                boxShadow: '0 2px 8px rgba(0,0,0,0.5)'
              }}
              aria-label={`Go to slide ${i + 1}`}
            />
          ))}
        </div>
      )}
    </div>
  );
}
