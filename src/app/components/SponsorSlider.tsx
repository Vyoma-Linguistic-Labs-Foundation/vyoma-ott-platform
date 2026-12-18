"use client";

import { useEffect, useState } from 'react';

interface Sponsor {
  id: string;
  name: string;
  description: string;
  logoUrl: string;
}

// Shown when no sponsors are set in Admin → Sponsors: the co-sponsors from the original site
const FALLBACK_SPONSORS: Sponsor[] = [
  {
    id: 'f1',
    name: 'Pythagoras',
    description: 'Co-Sponsor',
    logoUrl: '/assets/sponsors/pythagoras.jpg'
  },
  {
    id: 'f2',
    name: 'Pratiksha',
    description: 'Co-Sponsor',
    logoUrl: '/assets/sponsors/pratiksha.png'
  }
];

export default function SponsorSlider({ 
  dbSponsors, 
  hideDummy = false 
}: { 
  dbSponsors: Sponsor[]; 
  hideDummy?: boolean;
}) {
  const [sponsors, setSponsors] = useState<Sponsor[]>([]);

  useEffect(() => {
    if (dbSponsors && dbSponsors.length > 0) {
      setSponsors(dbSponsors);
    } else if (hideDummy) {
      setSponsors([]);
    } else {
      setSponsors(FALLBACK_SPONSORS);
    }
  }, [dbSponsors, hideDummy]);

  if (sponsors.length === 0) {
    return null;
  }

  // Duplicate items to ensure seamless infinite looping marquee
  // A handful of sponsors sit still in a centred row; a longer list scrolls
  const scrolls = sponsors.length > 4;
  const marqueeItems = scrolls ? [...sponsors, ...sponsors, ...sponsors] : sponsors;

  return (
    <div style={{
      width: '100%',
      overflow: 'hidden',
      position: 'relative',
      padding: '18px 0',
      background: 'radial-gradient(circle at top, rgba(242, 100, 34, 0.03) 0%, rgba(3, 11, 23, 0.4) 100%)',
      borderTop: '1px solid rgba(255,255,255,0.05)',
      borderBottom: '1px solid rgba(255,255,255,0.05)',
      margin: '24px 0 0 0',
      borderRadius: '16px'
    }}>
      <style dangerouslySetInnerHTML={{__html: `
        @keyframes scrollMarquee {
          0% { transform: translateX(0); }
          100% { transform: translateX(calc(-260px * ${sponsors.length || 4})); }
        }
        .marquee-container {
          display: flex;
          overflow: hidden;
          width: 100%;
          mask-image: linear-gradient(to right, transparent 0%, black 15%, black 85%, transparent 100%);
          -webkit-mask-image: linear-gradient(to right, transparent 0%, black 15%, black 85%, transparent 100%);
        }
        .marquee-track {
          display: flex;
          width: max-content;
          animation: scrollMarquee 25s linear infinite;
          gap: 25px;
          align-items: center;
          padding: 10px 0;
        }
        .marquee-track:hover {
          animation-play-state: paused;
        }
        .marquee-container.is-static {
          justify-content: center;
          mask-image: none;
          -webkit-mask-image: none;
        }
        .marquee-container.is-static .marquee-track {
          animation: none;
          width: auto;
          flex-wrap: wrap;
          justify-content: center;
          padding: 10px 16px;
        }
        .sponsor-card {
          width: 240px;
          height: 110px;
          background: linear-gradient(135deg, rgba(255, 255, 255, 0.02) 0%, rgba(255, 255, 255, 0.01) 100%);
          border: 1px solid rgba(255, 255, 255, 0.06);
          border-radius: 12px;
          padding: 10px 20px;
          transition: all 0.4s cubic-bezier(0.25, 0.8, 0.25, 1);
          display: flex;
          align-items: center;
          justify-content: center;
          position: relative;
          overflow: hidden;
          cursor: pointer;
          backdrop-filter: blur(8px);
        }
        .sponsor-card:hover {
          transform: translateY(-4px) scale(1.02);
          border-color: rgba(242, 100, 34, 0.5);
          box-shadow: 0 10px 25px rgba(242, 100, 34, 0.15), inset 0 1px 0 rgba(255,255,255,0.1);
          background: linear-gradient(135deg, rgba(255, 255, 255, 0.04) 0%, rgba(255, 255, 255, 0.02) 100%);
        }
        .sponsor-logo-container {
          height: 100%;
          width: 100%;
          display: flex;
          align-items: center;
          justify-content: center;
        }
        .sponsor-logo {
          max-height: 90%;
          max-width: 100%;
          object-fit: contain;
          filter: none;
          border-radius: 6px;
          transition: all 0.4s ease;
        }
        .sponsor-card:hover .sponsor-logo {
          filter: none;
        }
        .sponsor-monogram {
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          transition: all 0.4s ease;
          opacity: 0.5;
        }
        .sponsor-card:hover .sponsor-monogram {
          opacity: 1;
          transform: scale(1.05);
        }
      `}} />

      {/* Marquee Container Header */}
      <div style={{ textAlign: 'center', marginBottom: '25px', padding: '0 20px' }}>
        <h4 style={{ 
          fontSize: '0.8rem', 
          color: 'var(--primary)', 
          textTransform: 'uppercase', 
          letterSpacing: '3px',
          fontWeight: 600,
          margin: '0 0 8px 0'
        }}>
          Partners & Patrons
        </h4>
        <p style={{
          fontSize: '0.85rem',
          color: '#8f98a9',
          margin: 0,
          fontWeight: 300,
          maxWidth: '600px',
          marginLeft: 'auto',
          marginRight: 'auto',
          lineHeight: '1.4'
        }}>
          Collaborating with premier institutes to preserve and digitize timeless Sanskrit wisdom.
        </p>
      </div>

      <div className={`marquee-container${scrolls ? '' : ' is-static'}`}>
        <div className="marquee-track">
          {marqueeItems.map((item, idx) => {
            const isPlaceholder = item.logoUrl.includes('placehold.co') || !item.logoUrl;
            
            return (
              <div key={`${item.id}-${idx}`} className="sponsor-card" title={`${item.name} - ${item.description}`}>
                <div className="sponsor-logo-container">
                  {isPlaceholder ? (
                    <div className="sponsor-monogram">
                      <span style={{ 
                        fontSize: '1.15rem', 
                        fontWeight: 600, 
                        color: 'var(--primary)', 
                        letterSpacing: '1.5px', 
                        textTransform: 'uppercase',
                        textShadow: '0 0 10px rgba(242, 100, 34, 0.2)' 
                      }}>
                        {item.name.split(' ').slice(0, 3).map(w => w[0]).join('')}
                      </span>
                      <span style={{ 
                        fontSize: '0.62rem', 
                        fontWeight: 700, 
                        color: '#a8b3cf', 
                        marginTop: '4px', 
                        textAlign: 'center',
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        maxWidth: '190px'
                      }}>
                        {item.name}
                      </span>
                    </div>
                  ) : (
                    <img 
                      src={item.logoUrl} 
                      alt={item.name} 
                      className="sponsor-logo" 
                      loading="lazy"
                    />
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
