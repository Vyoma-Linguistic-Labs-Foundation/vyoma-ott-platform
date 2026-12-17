'use client';

import React, { useState, useRef } from 'react';
import Link from 'next/link';
import { 
  BookOpen, 
  Sparkles, 
  Users, 
  PlayCircle, 
  Headphones, 
  Mic, 
  Gamepad2, 
  Award, 
  Volume2, 
  VolumeX, 
  ExternalLink, 
  ArrowRight, 
  ArrowLeft, 
  Monitor, 
  GraduationCap, 
  Calendar, 
  Layers, 
  UserCheck, 
  Check 
} from 'lucide-react';
import NavBar from '@/app/components/NavBar';
import Footer from '@/app/components/Footer';

export default function AboutUsPage() {
  const [isPlaying, setIsPlaying] = useState<boolean>(true);
  const [isMuted, setIsMuted] = useState<boolean>(true);
  const videoRef = useRef<HTMLVideoElement>(null);

  const toggleMute = () => {
    if (videoRef.current) {
      videoRef.current.muted = !videoRef.current.muted;
      setIsMuted(videoRef.current.muted);
    }
  };

  const togglePlay = () => {
    if (videoRef.current) {
      if (videoRef.current.paused) {
        videoRef.current.play();
        setIsPlaying(true);
      } else {
        videoRef.current.pause();
        setIsPlaying(false);
      }
    }
  };

  const pillars = [
    {
      name: 'Saṁskṛta',
      meaning: 'Knowledge',
      desc: 'The eternal fountainhead of linguistic precision, philosophical inquiry, and spiritual depth.',
      color: '#f26422',
      icon: '📖'
    },
    {
      name: 'Saṁskṛti',
      meaning: 'Culture',
      desc: 'Living traditions, customs, rituals, and artistic expressions preserved unbroken across millennia.',
      color: '#38bdf8',
      icon: '🏛️'
    },
    {
      name: 'Saṁskāra',
      meaning: 'Values',
      desc: 'Moral grounding and ethical principles that refine the intellect and shape meaningful character.',
      color: '#46d369',
      icon: '💎'
    }
  ];

  const learningModes = [
    { title: 'Self-Paced Study', icon: Monitor, desc: 'Learn comfortably at your own schedule with modular video lessons and structured exercises.' },
    { title: 'Live Webinars', icon: Calendar, desc: 'Real-time interactive discourse led by master traditional scholars and modern pedagogues.' },
    { title: 'Blended Learning', icon: Layers, desc: 'Carefully harmonized pre-recorded curriculum paired with periodic expert guidance.' },
    { title: '1-on-1 Sessions', icon: UserCheck, desc: 'Intensive personalized mentoring specifically tuned to individual learning trajectories.' },
    { title: 'Private Batches', icon: Users, desc: 'Targeted cohort group learning fostering peer discussion and shared spiritual focus.' },
    { title: 'Learning Programs', icon: GraduationCap, desc: 'Curricular thematic programs featuring structured assessments and recognized certification.' }
  ];

  const personas = [
    {
      label: 'Kids',
      icon: (
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <circle cx="12" cy="13" r="7.5" fill="#ECD29A" stroke="#F26422" strokeWidth="1.5" />
          <path d="M10.5 5.5C11 3.5 13 3.5 13.5 5.5" stroke="#F26422" strokeWidth="1.6" strokeLinecap="round" />
          <path d="M12 8.2V10.4" stroke="#EA580C" strokeWidth="1.6" strokeLinecap="round" />
          <circle cx="9.5" cy="12.8" r="0.9" fill="#1E293B" />
          <circle cx="14.5" cy="12.8" r="0.9" fill="#1E293B" />
          <path d="M9.6 15.6C10.5 16.8 13.5 16.8 14.4 15.6" stroke="#9A3412" strokeWidth="1.4" strokeLinecap="round" />
        </svg>
      ),
    },
    {
      label: 'College Students',
      icon: (
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <rect x="4" y="13" width="16" height="6" rx="2" fill="rgba(201, 146, 42,0.22)" stroke="#C9922A" strokeWidth="1.5" />
          <path d="M8 13V19M16 13V19M4 16H20" stroke="#C9922A" strokeWidth="1.2" />
          <path d="M12 4.5C13.6 6.7 13.8 8.4 12 9.8C10.2 8.4 10.4 6.7 12 4.5Z" fill="#F26422" stroke="#ECD29A" strokeWidth="1" />
          <path d="M8.5 10.5H15.5L14.5 13H9.5L8.5 10.5Z" fill="#C9922A" />
        </svg>
      ),
    },
    {
      label: 'Homemakers',
      icon: (
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path d="M4 11.5L12 4.5L20 11.5" stroke="#C9922A" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M6.5 10.5V19.5H17.5V10.5" stroke="#C9922A" strokeWidth="1.5" strokeLinejoin="round" fill="rgba(201, 146, 42,0.12)" />
          <path d="M12 12.2C13 13.5 13.1 14.5 12 15.4C10.9 14.5 11 13.5 12 12.2Z" fill="#F26422" />
          <path d="M9.5 16H14.5L13.8 18H10.2L9.5 16Z" fill="#C9922A" />
        </svg>
      ),
    },
    {
      label: 'Working Professionals',
      icon: (
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path d="M12 4.5L9.2 12.5L12 15L14.8 12.5L12 4.5Z" fill="rgba(242,100,34,0.28)" stroke="#F26422" strokeWidth="1.5" strokeLinejoin="round" />
          <path d="M9.2 12.5L7.5 19H16.5L14.8 12.5" stroke="#C9922A" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M12 15V19" stroke="#ECD29A" strokeWidth="1.3" strokeLinecap="round" />
        </svg>
      ),
    },
    {
      label: 'Senior Citizens',
      icon: (
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <circle cx="12" cy="12.5" r="7.5" fill="#ECD29A" stroke="#C9922A" strokeWidth="1.5" />
          <path d="M12 7.5V9.5" stroke="#EA580C" strokeWidth="1.6" strokeLinecap="round" />
          <circle cx="9.3" cy="12" r="1.6" stroke="#1E293B" strokeWidth="1.2" />
          <circle cx="14.7" cy="12" r="1.6" stroke="#1E293B" strokeWidth="1.2" />
          <path d="M10.9 12H13.1" stroke="#1E293B" strokeWidth="1.2" />
          <path d="M9.5 15.6C10.5 16.6 13.5 16.6 14.5 15.6" stroke="#9A3412" strokeWidth="1.3" strokeLinecap="round" />
        </svg>
      ),
    },
    {
      label: 'Specially-Abled Children',
      icon: (
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path d="M12 5C13.8 7.6 14.2 10.6 12 13.5C9.8 10.6 10.2 7.6 12 5Z" fill="#F26422" stroke="#ECD29A" strokeWidth="1.2" />
          <path d="M12 13.5C9.4 13 6.8 10.8 6 8.2C8.6 8.4 10.8 10.4 12 13.5Z" fill="rgba(201, 146, 42,0.4)" stroke="#C9922A" strokeWidth="1.3" />
          <path d="M12 13.5C14.6 13 17.2 10.8 18 8.2C15.4 8.4 13.2 10.4 12 13.5Z" fill="rgba(201, 146, 42,0.4)" stroke="#C9922A" strokeWidth="1.3" />
          <path d="M6.5 16.5C8.5 18.8 15.5 18.8 17.5 16.5" stroke="#ECD29A" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
      ),
    },
    {
      label: 'Spiritual Seekers',
      icon: (
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <circle cx="12" cy="7.5" r="2.6" fill="#ECD29A" stroke="#F26422" strokeWidth="1.4" />
          <path d="M12 6.2V7.2" stroke="#EA580C" strokeWidth="1.2" strokeLinecap="round" />
          <path d="M7.5 16.5C7.5 13.5 9.5 11.5 12 11.5C14.5 11.5 16.5 13.5 16.5 16.5" stroke="#C9922A" strokeWidth="1.6" strokeLinecap="round" />
          <path d="M5.5 18.2C8 17.2 16 17.2 18.5 18.2" stroke="#F26422" strokeWidth="1.7" strokeLinecap="round" />
        </svg>
      ),
    },
  ];

  const mediaSpectrum = [
    { title: 'E-books', icon: BookOpen, desc: 'They are digital editions of mostly course materials / exclusive materials for OTT', color: '#10b981', href: '/ebook' },
    { title: 'Audiobooks', icon: Headphones, desc: 'Immersive recitations with expert explanations', color: '#a855f7', href: '/audiobook' },
    { title: 'Videos', icon: PlayCircle, desc: 'Cinematic and lecture series from top vidwans', color: '#f26422', href: '/video' },
    { title: 'Podcasts', icon: Mic, desc: 'Insightful discussions, stotras, and daily inspiration', color: '#38bdf8', href: '/podcast' },
    { title: 'Sanskrit Games', icon: Gamepad2, desc: 'Gamified learning making grammar joyful', color: '#c9922a', href: '/game' }
  ];

  return (
    <>
      <NavBar />
      <style dangerouslySetInnerHTML={{ __html: `
        .back-btn-pill:hover {
          background: rgba(255, 255, 255, 0.12) !important;
          border-color: rgba(255, 255, 255, 0.3) !important;
          transform: translateX(-3px);
          color: #fff !important;
        }
        .trailer-control-btn:hover {
          transform: scale(1.06);
        }
        .about-feature-card:hover {
          background: rgba(255, 255, 255, 0.05) !important;
          border-color: rgba(255, 255, 255, 0.18) !important;
          transform: translateY(-4px);
          box-shadow: 0 12px 30px rgba(0, 0, 0, 0.4);
        }
        .persona-pill:hover {
          background: rgba(255, 255, 255, 0.08) !important;
          border-color: rgba(56, 189, 248, 0.4) !important;
          transform: translateY(-2px);
          box-shadow: 0 6px 20px rgba(56, 189, 248, 0.18) !important;
        }
        .about-media-card:hover {
          background: rgba(255, 255, 255, 0.06) !important;
          border-color: rgba(242, 100, 34, 0.4) !important;
          transform: translateY(-5px);
          box-shadow: 0 15px 35px rgba(242, 100, 34, 0.2) !important;
        }
        .about-secondary-btn:hover {
          background: rgba(255, 255, 255, 0.1) !important;
          border-color: rgba(255, 255, 255, 0.3) !important;
          transform: translateY(-2px);
        }
      `}} />
      <main style={{ 
        minHeight: '100vh', 
        background: 'radial-gradient(ellipse at top, #141b2d 0%, #080b12 70%)', 
        color: '#fff',
        paddingTop: '140px',
        paddingBottom: '80px'
      }}>
        <div style={{ maxWidth: '1240px', margin: '0 auto', padding: '0 24px' }}>
          
          {/* Back to Home Button */}
          <div style={{ marginBottom: '25px' }}>
            <Link 
              href="/" 
              className="back-btn-pill"
              style={{ 
                display: 'inline-flex', 
                alignItems: 'center', 
                gap: '10px', 
                padding: '10px 22px', 
                borderRadius: '30px', 
                background: 'rgba(255, 255, 255, 0.05)', 
                border: '1px solid rgba(255, 255, 255, 0.1)', 
                color: '#e2e8f0', 
                fontSize: '0.9rem', 
                fontWeight: 700, 
                textDecoration: 'none', 
                backdropFilter: 'blur(10px)', 
                transition: 'all 0.3s cubic-bezier(0.4, 0, 0.2, 1)', 
                boxShadow: '0 4px 15px rgba(0,0,0,0.25)' 
              }}
            >
              <ArrowLeft size={16} />
              <span>Back to Home</span>
            </Link>
          </div>

          {/* Header Title Section */}
          <div style={{ marginBottom: '35px' }}>
            <h1 style={{ 
              fontSize: 'clamp(2.2rem, 4vw, 3rem)', 
              fontWeight: 800, 
              color: '#fff', 
              margin: 0,
              letterSpacing: '-0.5px'
            }}>
              About Us
            </h1>
          </div>

          {/* Cinematic Trailer Video & Poster Showcase */}
          <div style={{ 
            position: 'relative', 
            borderRadius: '24px', 
            overflow: 'hidden', 
            border: '1px solid rgba(255, 255, 255, 0.1)', 
            boxShadow: '0 25px 60px rgba(0, 0, 0, 0.65), 0 0 35px rgba(242, 100, 34, 0.15)',
            marginBottom: '65px',
            background: '#090d16'
          }}>
            <div style={{ position: 'relative', width: '100%', paddingBottom: '45.3%', minHeight: '320px' }}>
              <video
                ref={videoRef}
                src="https://digitalsanskrit.b-cdn.net/Vyoma_Digital_Sanskrit%20v2_Final.mp4"
                poster="https://digitalsanskrit.com/wp-content/uploads/2025/07/final-2.png"
                autoPlay
                loop
                muted={isMuted}
                playsInline
                style={{ 
                  position: 'absolute', 
                  top: 0, 
                  left: 0, 
                  width: '100%', 
                  height: '100%', 
                  objectFit: 'cover' 
                }}
              />

              {/* Video Overlay Controls */}
              <div style={{ 
                position: 'absolute', 
                bottom: '20px', 
                right: '24px', 
                display: 'flex', 
                alignItems: 'center', 
                gap: '12px',
                zIndex: 10
              }}>
                <button
                  type="button"
                  onClick={toggleMute}
                  aria-label={isMuted ? "Unmute Video" : "Mute Video"}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    width: '42px',
                    height: '42px',
                    borderRadius: '50%',
                    background: 'rgba(15, 22, 36, 0.75)',
                    border: '1px solid rgba(255, 255, 255, 0.2)',
                    color: '#fff',
                    cursor: 'pointer',
                    backdropFilter: 'blur(10px)',
                    transition: 'all 0.2s ease'
                  }}
                  className="trailer-control-btn"
                >
                  {isMuted ? <VolumeX size={18} /> : <Volume2 size={18} />}
                </button>

                <button
                  type="button"
                  onClick={togglePlay}
                  aria-label={isPlaying ? "Pause Video" : "Play Video"}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '8px',
                    padding: '10px 18px',
                    borderRadius: '30px',
                    background: 'rgba(242, 100, 34, 0.85)',
                    border: '1px solid rgba(242, 100, 34, 0.4)',
                    color: '#fff',
                    fontSize: '0.85rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                    backdropFilter: 'blur(10px)',
                    boxShadow: '0 4px 15px rgba(242, 100, 34, 0.4)',
                    transition: 'all 0.2s ease'
                  }}
                  className="trailer-control-btn"
                >
                  <PlayCircle size={16} />
                  <span>{isPlaying ? 'Pause' : 'Play'}</span>
                </button>
              </div>
            </div>
          </div>

          {/* Section 1: The Story & Roots (Since 2010) */}
          <div style={{ 
            background: 'rgba(255, 255, 255, 0.03)', 
            border: '1px solid rgba(255, 255, 255, 0.08)', 
            borderRadius: '24px', 
            padding: '45px 40px', 
            marginBottom: '60px',
            backdropFilter: 'blur(16px)',
            boxShadow: '0 10px 30px rgba(0, 0, 0, 0.25)'
          }}>
            <p style={{ fontSize: '1.25rem', lineHeight: '1.9', color: '#e2e8f0', margin: '0 0 24px 0', fontWeight: 400 }}>
              Since 2010, <strong style={{ color: '#fff' }}>Vyoma Linguistic Labs Foundation</strong> (
              <a 
                href="https://vyoma.org/" 
                target="_blank" 
                rel="noopener noreferrer" 
                style={{ color: 'var(--primary, #f26422)', textDecoration: 'none', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '3px' }}
              >
                vyoma.org <ExternalLink size={13} />
              </a>
              ) has been dedicated to preserving and sharing this timeless wisdom through innovative Sanskrit-based digital learning. From interactive games to age-specific learning paths, Vyoma’s offerings are crafted to engage both young minds and mature seekers — delivering what we proudly call the <strong style={{ color: '#f26422' }}>‘Sanskrit Effect’</strong>: immersive, joyful, and transformative learning.
            </p>

            <div style={{ borderTop: '1px solid rgba(255, 255, 255, 0.07)', paddingTop: '30px', marginTop: '20px' }}>
              <p style={{ fontSize: '1.1rem', color: '#94a3b8', lineHeight: 1.8, marginBottom: '25px' }}>
                At the heart of Indian life lie <strong style={{ color: '#fff' }}>three eternal pillars</strong>. These threads not only colour our inner lives but also shape a healthier, happier, and more meaningful human experience:
              </p>

              {/* Three Pillars Grid */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '20px' }}>
                {pillars.map((pillar, idx) => (
                  <div 
                    key={idx} 
                    style={{ 
                      background: 'rgba(255, 255, 255, 0.02)', 
                      border: '1px solid rgba(255, 255, 255, 0.06)', 
                      borderRadius: '18px', 
                      padding: '24px',
                      transition: 'all 0.3s ease'
                    }}
                    className="about-feature-card"
                  >
                    <div style={{ fontSize: '2rem', marginBottom: '12px' }}>{pillar.icon}</div>
                    <h3 style={{ fontSize: '1.35rem', fontWeight: 800, margin: '0 0 6px 0', color: pillar.color }}>
                      {pillar.name}
                    </h3>
                    <div style={{ fontSize: '0.85rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '1px', color: '#94a3b8', marginBottom: '10px' }}>
                      {pillar.meaning}
                    </div>
                    <p style={{ color: '#cbd5e1', fontSize: '0.95rem', lineHeight: 1.6, margin: 0 }}>
                      {pillar.desc}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Section 2: LMS & 6 Learning Modes */}
          <div style={{ marginBottom: '65px' }}>
            <div style={{ textAlign: 'center', marginBottom: '35px' }}>
              <h2 style={{ fontSize: 'clamp(1.8rem, 3.5vw, 2.5rem)', fontWeight: 800, margin: '0 0 12px 0' }}>
                Structured Learning Through 6 Distinct Modes
              </h2>
              <p style={{ color: '#94a3b8', fontSize: '1.05rem', maxWidth: '750px', margin: '0 auto', lineHeight: 1.6 }}>
                Through{' '}
                <a 
                  href="https://www.sanskritfromhome.org/" 
                  target="_blank" 
                  rel="noopener noreferrer" 
                  style={{ color: 'var(--primary, #f26422)', textDecoration: 'none', fontWeight: 700 }}
                >
                  www.sanskritfromhome.org
                </a>
                , Vyoma operates a full-fledged Learning Management System (LMS) designed for flexibility and depth:
              </p>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 280px), 1fr))', gap: '20px' }}>
              {learningModes.map((mode, idx) => {
                const Icon = mode.icon;
                return (
                  <div 
                    key={idx}
                    style={{
                      background: 'rgba(255, 255, 255, 0.025)',
                      border: '1px solid rgba(255, 255, 255, 0.07)',
                      borderRadius: '18px',
                      padding: '24px',
                      display: 'flex',
                      gap: '18px',
                      alignItems: 'flex-start',
                      transition: 'all 0.3s ease'
                    }}
                    className="about-feature-card"
                  >
                    <div style={{ 
                      width: '46px', 
                      height: '46px', 
                      borderRadius: '12px', 
                      background: 'rgba(242, 100, 34, 0.12)', 
                      border: '1px solid rgba(242, 100, 34, 0.25)', 
                      display: 'flex', 
                      alignItems: 'center', 
                      justifyContent: 'center',
                      color: 'var(--primary, #f26422)',
                      flexShrink: 0
                    }}>
                      <Icon size={22} />
                    </div>
                    <div>
                      <h4 style={{ fontSize: '1.15rem', fontWeight: 800, margin: '0 0 6px 0', color: '#fff' }}>
                        {mode.title}
                      </h4>
                      <p style={{ color: '#94a3b8', fontSize: '0.9rem', lineHeight: 1.6, margin: 0 }}>
                        {mode.desc}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Section 3: 7 Distinct Learner Personas */}
          <div style={{ 
            background: 'linear-gradient(135deg, rgba(20, 27, 45, 0.6) 0%, rgba(10, 14, 24, 0.8) 100%)', 
            border: '1px solid rgba(255, 255, 255, 0.08)', 
            borderRadius: '24px', 
            padding: '40px', 
            marginBottom: '65px',
            boxShadow: '0 10px 30px rgba(0, 0, 0, 0.3)'
          }}>
            <div style={{ textAlign: 'center', marginBottom: '28px' }}>
              <div style={{ 
                display: 'inline-flex', 
                alignItems: 'center', 
                gap: '8px', 
                padding: '4px 14px', 
                borderRadius: '20px', 
                background: 'rgba(56, 189, 248, 0.1)', 
                border: '1px solid rgba(56, 189, 248, 0.25)', 
                color: '#38bdf8', 
                fontSize: '0.8rem', 
                fontWeight: 700, 
                textTransform: 'uppercase',
                marginBottom: '12px'
              }}>
                <Users size={14} />
                <span>Inclusive Learning for Everyone</span>
              </div>
              <h3 style={{ fontSize: 'clamp(1.6rem, 3vw, 2.2rem)', fontWeight: 800, margin: '0 0 10px 0', color: '#fff' }}>
                7 Distinct Learner Personas
              </h3>
              <p style={{ color: '#94a3b8', fontSize: '1rem', maxWidth: '780px', margin: '0 auto', lineHeight: 1.7 }}>
                This flexible approach caters to learners from every walk of life. Pursue <strong style={{ color: '#fff' }}>custom learning paths</strong> tailored to personal aspirations, or follow <strong style={{ color: '#fff' }}>certificate-based thematic programs</strong> with structured assessments:
              </p>
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px', justifyContent: 'center' }}>
              {personas.map((persona, idx) => (
                <div 
                  key={idx}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '10px',
                    padding: '10px 22px',
                    borderRadius: '30px',
                    background: 'rgba(255, 255, 255, 0.04)',
                    border: '1px solid rgba(255, 255, 255, 0.09)',
                    backdropFilter: 'blur(10px)',
                    fontSize: '0.95rem',
                    fontWeight: 700,
                    color: '#e2e8f0',
                    boxShadow: '0 4px 15px rgba(0,0,0,0.2)'
                  }}
                  className="persona-pill"
                >
                  <span style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>{persona.icon}</span>
                  <span>{persona.label}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Section 4: The Digital Sanskrit OTT Platform */}
          <div style={{ marginBottom: '65px' }}>
            <div style={{ textAlign: 'center', marginBottom: '35px' }}>
              <div style={{ 
                display: 'inline-flex', 
                alignItems: 'center', 
                gap: '8px', 
                padding: '4px 14px', 
                borderRadius: '20px', 
                background: 'rgba(242, 100, 34, 0.1)', 
                border: '1px solid rgba(242, 100, 34, 0.25)', 
                color: 'var(--primary, #f26422)', 
                fontSize: '0.8rem', 
                fontWeight: 700, 
                textTransform: 'uppercase',
                marginBottom: '12px'
              }}>
                <Sparkles size={14} />
                <span>The Latest Innovation</span>
              </div>
              <h2 style={{ fontSize: 'clamp(1.8rem, 3.5vw, 2.5rem)', fontWeight: 800, margin: '0 0 12px 0' }}>
                Digital Sanskrit OTT Platform
              </h2>
              <p style={{ color: '#94a3b8', fontSize: '1.05rem', maxWidth: '800px', margin: '0 auto', lineHeight: 1.7 }}>
                This subscription-based platform brings together the <strong style={{ color: '#fff' }}>entire spectrum of Vyoma’s digital learning resources</strong> in one seamless, cross-device ecosystem. With democratized pricing, cross-device compatibility, and unlimited access to curated knowledge, learners can explore:
              </p>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '20px', marginBottom: '30px' }}>
              {mediaSpectrum.map((media, idx) => {
                const Icon = media.icon;
                return (
                  <Link 
                    key={idx}
                    href={media.href}
                    style={{
                      background: 'rgba(255, 255, 255, 0.03)',
                      border: '1px solid rgba(255, 255, 255, 0.08)',
                      borderRadius: '20px',
                      padding: '26px 20px',
                      textAlign: 'center',
                      textDecoration: 'none',
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      gap: '12px',
                      transition: 'all 0.3s cubic-bezier(0.4, 0, 0.2, 1)'
                    }}
                    className="about-media-card"
                  >
                    <div style={{ 
                      width: '54px', 
                      height: '54px', 
                      borderRadius: '50%', 
                      background: `${media.color}18`, 
                      border: `1px solid ${media.color}40`,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      color: media.color
                    }}>
                      <Icon size={26} />
                    </div>
                    <h4 style={{ fontSize: '1.2rem', fontWeight: 800, margin: 0, color: '#fff' }}>
                      {media.title}
                    </h4>
                    <p style={{ color: '#94a3b8', fontSize: '0.85rem', lineHeight: 1.5, margin: 0 }}>
                      {media.desc}
                    </p>
                  </Link>
                );
              })}
            </div>

            <div style={{ 
              textAlign: 'center', 
              padding: '24px 30px', 
              background: 'rgba(255, 255, 255, 0.02)', 
              borderRadius: '16px', 
              border: '1px dashed rgba(255, 255, 255, 0.09)',
              maxWidth: '850px',
              margin: '0 auto'
            }}>
              <p style={{ fontSize: '1.05rem', color: '#e2e8f0', margin: '0 0 6px 0', fontWeight: 600 }}>
                Anytime, anywhere, on any device — whether at home, commuting, or on a spiritual retreat.
              </p>
              <p style={{ fontSize: '0.95rem', color: '#94a3b8', margin: 0, fontStyle: 'italic' }}>
                "This isn’t just a platform. It is a gateway to rediscovering yourself through the power of ancient wisdom."
              </p>
            </div>
          </div>

          {/* Section 5: Content Access Icons & Badges Guide (Updated for Vyoma OTT 2.0) */}
          <div style={{ 
            background: 'rgba(15, 22, 36, 0.7)', 
            border: '1px solid rgba(255, 255, 255, 0.1)', 
            borderRadius: '24px', 
            padding: 'clamp(24px, 4vw, 40px)', 
            backdropFilter: 'blur(20px)',
            boxShadow: '0 15px 40px rgba(0, 0, 0, 0.45)',
            marginBottom: '60px'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px', marginBottom: '24px', paddingBottom: '16px', borderBottom: '1px solid rgba(255, 255, 255, 0.08)' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <Sparkles size={22} color="var(--primary, #f26422)" />
                <h3 style={{ fontSize: '1.5rem', fontWeight: 900, margin: 0, color: '#fff' }}>
                  New Content Icons !
                </h3>
              </div>
              <span style={{ 
                background: 'rgba(242, 100, 34, 0.12)', 
                border: '1px solid rgba(242, 100, 34, 0.3)', 
                color: 'var(--primary, #f26422)', 
                padding: '4px 12px', 
                borderRadius: '20px', 
                fontSize: '0.75rem', 
                fontWeight: 800, 
                letterSpacing: '0.5px' 
              }}>
                Vyoma OTT 2.0 Access System
              </span>
            </div>

            <p style={{ color: '#94a3b8', fontSize: '0.96rem', lineHeight: 1.6, margin: '0 0 28px 0' }}>
              Every course, video series, audio track, and shastra edition displays an authoritative access badge. Here is how to easily identify content available for your membership:
            </p>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 270px), 1fr))', gap: '20px', marginBottom: '25px' }}>
              
              {/* Platinum Tier Badge Card */}
              <div style={{ 
                background: 'linear-gradient(145deg, rgba(229, 228, 226, 0.06) 0%, rgba(15, 22, 36, 0.6) 100%)', 
                border: '1px solid rgba(229, 228, 226, 0.25)', 
                borderRadius: '18px', 
                padding: '24px',
                display: 'flex',
                flexDirection: 'column',
                gap: '14px',
                boxShadow: '0 8px 25px rgba(0, 0, 0, 0.3)',
                transition: 'all 0.3s ease'
              }} className="about-feature-card">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', rowGap: '6px' }}>
                  {/* Native OTT 2.0 Platinum Badge */}
                  <span style={{
                    background: 'linear-gradient(135deg, #ffffff 0%, #e5e4e2 50%, #b0b0b0 100%)',
                    color: '#000',
                    padding: '4px 12px',
                    borderRadius: '6px',
                    fontSize: '0.78rem',
                    fontWeight: 900,
                    letterSpacing: '0.8px',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    boxShadow: '0 2px 12px rgba(229, 228, 226, 0.35)',
                    border: '1px solid rgba(255,255,255,0.6)',
                    whiteSpace: 'nowrap',
                    flexShrink: 0
                  }}>
                    <span>💎</span> PLATINUM
                  </span>
                  <span style={{ fontSize: '0.72rem', color: '#cbd5e1', fontWeight: 700, textTransform: 'uppercase', whiteSpace: 'nowrap' }}>VIP All-Access</span>
                </div>
                <div>
                  <div style={{ fontSize: '1.1rem', fontWeight: 800, color: '#fff', marginBottom: '6px' }}>
                    Platinum Membership
                  </div>
                  <p style={{ color: '#94a3b8', fontSize: '0.88rem', lineHeight: 1.6, margin: 0 }}>
                    If content displays the <strong style={{ color: '#e5e4e2' }}>💎 PLATINUM</strong> (or <strong style={{ color: '#e5e4e2' }}>💎 PLATINUM MONTHLY</strong>) badge, it is reserved exclusively for <strong style={{ color: '#fff' }}>Platinum subscribers</strong>. Includes live masterclasses, advanced shastra courses, and certification programs.
                  </p>
                </div>
              </div>

              {/* Gold Tier Badge Card */}
              <div style={{ 
                background: 'linear-gradient(145deg, rgba(201, 146, 42, 0.06) 0%, rgba(15, 22, 36, 0.6) 100%)', 
                border: '1px solid rgba(201, 146, 42, 0.25)', 
                borderRadius: '18px', 
                padding: '24px',
                display: 'flex',
                flexDirection: 'column',
                gap: '14px',
                boxShadow: '0 8px 25px rgba(0, 0, 0, 0.3)',
                transition: 'all 0.3s ease'
              }} className="about-feature-card">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', rowGap: '6px' }}>
                  {/* Native OTT 2.0 Gold Badge */}
                  <span style={{
                    background: 'linear-gradient(135deg, #ddb04f 0%, #c9922a 50%, #9c6f1a 100%)',
                    color: '#000',
                    padding: '4px 12px',
                    borderRadius: '6px',
                    fontSize: '0.78rem',
                    fontWeight: 900,
                    letterSpacing: '0.8px',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    boxShadow: '0 2px 12px rgba(201, 146, 42, 0.35)',
                    border: '1px solid rgba(221, 176, 79,0.6)',
                    whiteSpace: 'nowrap',
                    flexShrink: 0
                  }}>
                    <span>👑</span> GOLD
                  </span>
                  <span style={{ fontSize: '0.72rem', color: '#c9922a', fontWeight: 700, textTransform: 'uppercase', whiteSpace: 'nowrap' }}>Standard Tier</span>
                </div>
                <div>
                  <div style={{ fontSize: '1.1rem', fontWeight: 800, color: '#fff', marginBottom: '6px' }}>
                    Gold Membership
                  </div>
                  <p style={{ color: '#94a3b8', fontSize: '0.88rem', lineHeight: 1.6, margin: 0 }}>
                    If content displays the <strong style={{ color: '#c9922a' }}>👑 GOLD</strong> (or <strong style={{ color: '#c9922a' }}>👑 GOLD MONTHLY</strong>) badge, it is available to all <strong style={{ color: '#fff' }}>Gold & Platinum subscribers</strong>. Unlocks full curated video lessons, comprehensive e-books, and stotra audio recitation tracks.
                  </p>
                </div>
              </div>

              {/* Free Tier Badge Card */}
              <div style={{ 
                background: 'linear-gradient(145deg, rgba(34, 197, 94, 0.06) 0%, rgba(15, 22, 36, 0.6) 100%)', 
                border: '1px solid rgba(34, 197, 94, 0.25)', 
                borderRadius: '18px', 
                padding: '24px',
                display: 'flex',
                flexDirection: 'column',
                gap: '14px',
                boxShadow: '0 8px 25px rgba(0, 0, 0, 0.3)',
                transition: 'all 0.3s ease'
              }} className="about-feature-card">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', rowGap: '6px' }}>
                  {/* Native OTT 2.0 Free Badge */}
                  <span style={{
                    background: 'linear-gradient(135deg, #4ade80 0%, #22c55e 50%, #16a34a 100%)',
                    color: '#000000',
                    padding: '4px 12px',
                    borderRadius: '6px',
                    fontSize: '0.78rem',
                    fontWeight: 900,
                    letterSpacing: '0.8px',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    boxShadow: '0 2px 12px rgba(34, 197, 94, 0.35)',
                    border: '1px solid rgba(134, 239, 172, 0.7)',
                    whiteSpace: 'nowrap',
                    flexShrink: 0
                  }}>
                    <span>🔓</span> FREE
                  </span>
                  <span style={{ fontSize: '0.72rem', color: '#4ade80', fontWeight: 700, textTransform: 'uppercase', whiteSpace: 'nowrap' }}>Lifetime Access</span>
                </div>
                <div>
                  <div style={{ fontSize: '1.1rem', fontWeight: 800, color: '#fff', marginBottom: '6px' }}>
                    Free Starter Path
                  </div>
                  <p style={{ color: '#94a3b8', fontSize: '0.88rem', lineHeight: 1.6, margin: 0 }}>
                    Content marked with <strong style={{ color: '#4ade80' }}>🔓 FREE</strong> (or with no subscription restriction) is 100% free for everyone. Simply sign in to stream foundational lectures, games, and podcasts at zero cost.
                  </p>
                </div>
              </div>

              {/* Newly Added Ribbon Card */}
              <div style={{ 
                background: 'linear-gradient(145deg, rgba(242, 100, 34, 0.06) 0%, rgba(15, 22, 36, 0.6) 100%)', 
                border: '1px solid rgba(242, 100, 34, 0.25)', 
                borderRadius: '18px', 
                padding: '24px',
                display: 'flex',
                flexDirection: 'column',
                gap: '14px',
                boxShadow: '0 8px 25px rgba(0, 0, 0, 0.3)',
                transition: 'all 0.3s ease'
              }} className="about-feature-card">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '14px', rowGap: '8px' }}>
                  {/* Native OTT 2.0 Newly Added Ribbon */}
                  <span style={{
                    background: 'linear-gradient(135deg, #f26422 0%, #ff8c53 100%)',
                    color: '#ffffff',
                    padding: '4px 12px',
                    borderRadius: '0 6px 6px 0',
                    fontSize: '0.75rem',
                    fontWeight: 900,
                    letterSpacing: '0.8px',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '5px',
                    boxShadow: '0 2px 10px rgba(242, 100, 34, 0.4)',
                    whiteSpace: 'nowrap',
                    flexShrink: 0
                  }}>
                    <span>🔥</span> NEWLY ADDED
                  </span>
                  <span style={{ 
                    fontSize: '0.72rem', 
                    color: '#ff8c53', 
                    fontWeight: 700, 
                    textTransform: 'uppercase',
                    letterSpacing: '0.5px',
                    whiteSpace: 'nowrap',
                    background: 'rgba(242, 100, 34, 0.12)',
                    border: '1px solid rgba(242, 100, 34, 0.25)',
                    padding: '3px 8px',
                    borderRadius: '6px'
                  }}>
                    Recent Release
                  </span>
                </div>
                <div>
                  <div style={{ fontSize: '1.1rem', fontWeight: 800, color: '#fff', marginBottom: '6px' }}>
                    Fresh Content Releases
                  </div>
                  <p style={{ color: '#94a3b8', fontSize: '0.88rem', lineHeight: 1.6, margin: 0 }}>
                    The orange <strong style={{ color: '#f26422' }}>NEWLY ADDED</strong> ribbon highlights brand new courses, newly uploaded audio episodes, or fresh stotra releases added to the library in the last 30 days.
                  </p>
                </div>
              </div>

            </div>

            <div style={{ 
              background: 'rgba(255, 255, 255, 0.02)', 
              border: '1px solid rgba(255, 255, 255, 0.06)', 
              borderRadius: '14px', 
              padding: '16px 20px', 
              display: 'flex', 
              alignItems: 'center', 
              gap: '12px' 
            }}>
              <span style={{ fontSize: '1.3rem' }}>💡</span>
              <p style={{ fontSize: '0.9rem', color: '#94a3b8', lineHeight: 1.6, margin: 0 }}>
                <strong style={{ color: '#fff' }}>Podcast & Video Collection Rule:</strong> Across podcasts and videos, there is always at least one free collection open to all learners, while advanced thematic collections require Gold or Platinum membership as designated by their badge.
              </p>
            </div>
          </div>

          {/* Call to Action Bar */}
          <div style={{ 
            textAlign: 'center', 
            padding: '50px 30px', 
            background: 'radial-gradient(ellipse at center, rgba(242, 100, 34, 0.15) 0%, rgba(15, 22, 36, 0.4) 70%)',
            borderRadius: '24px', 
            border: '1px solid rgba(242, 100, 34, 0.3)',
            boxShadow: '0 10px 40px rgba(0, 0, 0, 0.4)'
          }}>
            <h3 style={{ fontSize: '2rem', fontWeight: 900, marginBottom: '14px', color: '#fff' }}>
              Begin Your Sanskrit Journey Today
            </h3>
            <p style={{ color: '#cbd5e1', fontSize: '1.05rem', maxWidth: '650px', margin: '0 auto 28px', lineHeight: 1.6 }}>
              Join thousands of seekers and learners worldwide embracing the transformative wisdom of ancient India.
            </p>
            <div style={{ display: 'flex', gap: '16px', justifyContent: 'center', flexWrap: 'wrap' }}>
              <Link 
                href="/explore" 
                className="btn btn-primary premium-glow-btn"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '8px',
                  padding: '14px 34px',
                  borderRadius: '30px',
                  fontSize: '1rem',
                  fontWeight: 800,
                  textDecoration: 'none'
                }}
              >
                <span>Explore Catalogue</span>
                <ArrowRight size={16} />
              </Link>

              <Link 
                href="/subscribe" 
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '8px',
                  padding: '14px 30px',
                  borderRadius: '30px',
                  fontSize: '1rem',
                  fontWeight: 700,
                  textDecoration: 'none',
                  background: 'rgba(255, 255, 255, 0.05)',
                  border: '1px solid rgba(255, 255, 255, 0.15)',
                  color: '#fff',
                  backdropFilter: 'blur(10px)',
                  transition: 'all 0.25s ease'
                }}
                className="about-secondary-btn"
              >
                <span>View Plans & Tiers</span>
              </Link>
            </div>
          </div>

        </div>
      </main>
      <Footer />
    </>
  );
}
