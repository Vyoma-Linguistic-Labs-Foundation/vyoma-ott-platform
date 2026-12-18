"use client";

import React, { createContext, useContext, useState, useRef, useEffect } from 'react';
import { usePathname } from 'next/navigation';
import Link from 'next/link';
import { canonicalCourseSlug } from '@/lib/course-redirects';

interface GlobalPlayerContextType {
  activeEpisodeId: string | null;
  activeCourseId: string | null;
  videoUrl: string | null;
  currentTime: number;
  isPlaying: boolean;
  isMuted: boolean;
  volume: number;
  playEpisode: (episodeId: string, courseId: string, url: string, startTime?: number, poster?: string) => void;
  stopEpisode: () => void;
  updateTime: (time: number) => void;
  setPlaying: (playing: boolean) => void;
  setMuted: (muted: boolean) => void;
  setVolume: (volume: number) => void;
  isMinimized: boolean;
  videoRef: React.RefObject<HTMLVideoElement | null>;
  seekTo: (time: number, autoPlay?: boolean) => void;
}

const GlobalPlayerContext = createContext<GlobalPlayerContextType | undefined>(undefined);

// Pages a signed-out user lands on (logout, expired session). Playback must never continue here.
const AUTH_ROUTES = ['/login', '/register', '/forgot-password', '/reset-password', '/admin/login'];

export function GlobalPlayerProvider({ children }: { children: React.ReactNode }) {
  const [activeEpisodeId, setActiveEpisodeId] = useState<string | null>(null);
  const [activeCourseId, setActiveCourseId] = useState<string | null>(null);
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [currentTime, setCurrentTime] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMutedState] = useState(false);
  const [volume, setVolumeState] = useState(1);
  const [isMinimized, setIsMinimized] = useState(false);
  const [poster, setPoster] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const isMutedRef = useRef(false);
  const volumeRef = useRef(1);
  // Position/play/audio state to restore when the video moves into the mini player
  const miniResumeRef = useRef<{ time: number; play: boolean; muted: boolean; volume: number } | null>(null);
  const lastMiniSaveRef = useRef(0);

  // Persist mini-player progress every 10s of playback so Continue Watching stays accurate
  const saveMiniProgress = (video: HTMLVideoElement) => {
    const position = Math.floor(video.currentTime);
    if (!activeEpisodeId || position <= 0 || Math.abs(position - lastMiniSaveRef.current) < 10) return;
    lastMiniSaveRef.current = position;
    fetch('/api/progress', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        episodeId: activeEpisodeId,
        position,
        duration: Number.isFinite(video.duration) && video.duration > 0 ? video.duration : undefined,
        completed: Number.isFinite(video.duration) && video.duration > 0 && position >= video.duration * 0.95,
      }),
      keepalive: true,
    }).catch(() => {});
  };

  const pathname = usePathname();

  const stopEpisode = () => {
    setActiveEpisodeId(null);
    setActiveCourseId(null);
    setVideoUrl(null);
    setPoster(null);
    setIsPlaying(false);
    setIsMinimized(false);
    if (videoRef.current) {
      videoRef.current.pause();
    }
  };

  // Stop the mini player when the user is sent to a sign-in page (e.g. after logout)
  useEffect(() => {
    if (activeEpisodeId && AUTH_ROUTES.some(route => pathname === route || pathname.startsWith(route + '/'))) {
      stopEpisode();
    }
  }, [pathname, activeEpisodeId]);

  useEffect(() => {
    // If the user navigates away from the Watch page while a video is loaded, activate PiP / Mini player
    if (activeEpisodeId) {
      // The address can use the course's canonical slug rather than its id (e.g. ..._balakandah),
      // so accept either; otherwise the player minimizes on its own page
      const onCoursePage = [activeCourseId, canonicalCourseSlug(activeCourseId || '')]
        .filter(Boolean)
        .some((slug) => decodeURIComponent(pathname || '').startsWith(`/watch/${slug}`));
      if (onCoursePage) {
        setIsMinimized(false);
      } else {
        if (!isMinimized) {
          // Leaving the watch page: continue from where the full player was (position, play & mute state)
          const effectiveMuted = isMutedRef.current || volumeRef.current === 0;
          miniResumeRef.current = {
            time: currentTime,
            play: isPlaying,
            muted: effectiveMuted,
            volume: volumeRef.current,
          };
        }
        setIsMinimized(true);
      }
    } else {
      setIsMinimized(false);
    }
  }, [pathname, activeEpisodeId, activeCourseId]);

  const playEpisode = (episodeId: string, courseId: string, url: string, startTime: number = 0, episodePoster?: string) => {
    setActiveEpisodeId(episodeId);
    setActiveCourseId(courseId);
    setVideoUrl(url);
    setCurrentTime(startTime);
    setIsPlaying(true);
    setPoster(episodePoster || null);
    
    // Attempt auto-play if video ref exists and it is not a document
    const isDoc = getIsDocument(url);
    if (videoRef.current && !isDoc) {
      videoRef.current.currentTime = startTime;
      videoRef.current.play().catch(() => setIsPlaying(false));
    }
  };

  const updateTime = (time: number) => {
    setCurrentTime(time);
  };

  const setPlaying = (playing: boolean) => {
    setIsPlaying(playing);
    if (videoRef.current) {
      if (playing) videoRef.current.play();
      else videoRef.current.pause();
    }
  };

  const setMuted = (muted: boolean) => {
    isMutedRef.current = muted;
    setIsMutedState(muted);
    if (videoRef.current) {
      videoRef.current.muted = muted || volumeRef.current === 0;
    }
  };

  const setVolume = (nextVolume: number) => {
    const clamped = Math.max(0, Math.min(1, Number.isFinite(nextVolume) ? nextVolume : 1));
    volumeRef.current = clamped;
    setVolumeState(clamped);
    if (videoRef.current) {
      videoRef.current.volume = clamped;
      videoRef.current.muted = isMutedRef.current || clamped === 0;
    }
  };

  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.volume = volume;
      videoRef.current.muted = isMuted || volume === 0;
    }
  }, [isMuted, volume, isMinimized, videoUrl]);

  const seekTo = (time: number, autoPlay: boolean = true) => {
    setCurrentTime(time);
    if (videoRef.current) {
      videoRef.current.currentTime = time;
      if (autoPlay) {
        videoRef.current.play().catch(() => {});
        setIsPlaying(true);
      }
    }
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('vyoma:seek', { detail: { time, play: autoPlay } }));
    }
  };

  // Format check helper
  const getIsDocument = (urlStr: string | null) => {
    if (!urlStr) return false;
    let cleanUrl = urlStr.trim();
    if (cleanUrl.toLowerCase().includes('<iframe')) {
      const match = cleanUrl.match(/src=["']([^"']+)["']/i);
      if (match && match[1]) {
        cleanUrl = match[1];
      }
    }
    cleanUrl = cleanUrl.replace(/\\"/g, '"').replace(/\\/g, '').replace(/[\r\n]+/g, '').trim();
    const lowerUrl = cleanUrl.toLowerCase();
    const isPdf = lowerUrl.endsWith('.pdf') || lowerUrl.includes('.pdf?');
    const isAudioFormat = lowerUrl.endsWith('.mp3') || lowerUrl.endsWith('.wav') || lowerUrl.endsWith('.ogg') || lowerUrl.includes('.mp3?') || lowerUrl.includes('.wav?') || lowerUrl.includes('.ogg?');
    const isYouTube = lowerUrl.includes('youtube.com') || lowerUrl.includes('youtu.be');
    const isVimeo = lowerUrl.includes('vimeo.com');
    const isEmbedVideo = isYouTube || isVimeo;
    const isVideoFormat = lowerUrl.endsWith('.mp4') || lowerUrl.includes('.mp4?') ||
                          lowerUrl.endsWith('.m3u8') || lowerUrl.includes('.m3u8?') ||
                          lowerUrl.endsWith('.webm') || lowerUrl.includes('.webm?') ||
                          lowerUrl.endsWith('.mov') || lowerUrl.includes('.mov?') ||
                          lowerUrl.endsWith('.ogv') || lowerUrl.includes('.ogv?') ||
                          lowerUrl.endsWith('.m4v') || lowerUrl.includes('.m4v?') ||
                          lowerUrl.endsWith('.mpd') || lowerUrl.includes('.mpd?') ||
                          lowerUrl.endsWith('.avi') || lowerUrl.includes('.avi?');
    const isHtml = lowerUrl.endsWith('.html') || lowerUrl.endsWith('.htm') || lowerUrl.includes('index.html') || lowerUrl.includes('story_html5.html') || lowerUrl.includes('/flipbooks/') || lowerUrl.includes('/flipbook/') || (!isPdf && !isAudioFormat && !isVideoFormat && !isEmbedVideo && (lowerUrl.startsWith('http://') || lowerUrl.startsWith('https://')));
    return isHtml || isPdf;
  };

  return (
    <GlobalPlayerContext.Provider value={{
      activeEpisodeId, activeCourseId, videoUrl, currentTime, isPlaying, isMuted, volume,
      playEpisode, stopEpisode, updateTime, setPlaying, setMuted, setVolume, isMinimized, videoRef, seekTo
    }}>
      {children}

      {/* Floating Global Mini Player */}
      {isMinimized && activeEpisodeId && videoUrl && (
        <div style={{
          position: 'fixed',
          bottom: 'clamp(12px, 3vw, 30px)',
          right: 'clamp(12px, 3vw, 30px)',
          width: 'min(320px, calc(100vw - 24px))',
          background: '#000',
          borderRadius: '12px',
          overflow: 'hidden',
          boxShadow: '0 20px 50px rgba(0,0,0,0.8), 0 0 0 1px rgba(255,255,255,0.1)',
          zIndex: 99999,
          display: 'flex',
          flexDirection: 'column',
          transition: 'all 0.3s ease'
        }}>
          {getIsDocument(videoUrl) ? (
            <div style={{ position: 'relative', width: '100%', aspectRatio: '16/9', background: '#111', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
              {poster ? (
                <img src={poster} alt="Vyoma interactive document cover" style={{ width: '100%', height: '100%', objectFit: 'cover', position: 'absolute', opacity: 0.2, top: 0, left: 0 }} />
              ) : null}
              <div style={{ zIndex: 1, textAlign: 'center', padding: '15px' }}>
                <div style={{ fontSize: '1.8rem', marginBottom: '8px' }}>📄</div>
                <div style={{ fontSize: '0.8rem', color: '#fff', fontWeight: 600 }}>Interactive Document</div>
                <span style={{ display: 'inline-block', background: 'rgba(242,100,34,0.2)', border: '1px solid rgba(242,100,34,0.4)', color: '#f26422', fontSize: '0.65rem', padding: '2px 8px', borderRadius: '10px', marginTop: '6px', fontWeight: 700 }}>HTML / PDF Mode</span>
              </div>
              <button onClick={stopEpisode} style={{ position: 'absolute', top: '10px', right: '10px', background: 'rgba(0,0,0,0.5)', border: 'none', color: '#fff', width: '24px', height: '24px', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', zIndex: 2 }}>
                ✕
              </button>
            </div>
          ) : (
            <div style={{ position: 'relative', width: '100%', aspectRatio: '16/9', background: '#111' }}>
              <video 
                ref={videoRef}
                src={videoUrl}
                muted={isMuted || volume === 0}
                style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                onLoadedMetadata={(e) => {
                  const video = e.currentTarget;
                  const resume = miniResumeRef.current;
                  miniResumeRef.current = null;
                  const effectiveMuted = resume ? resume.muted : (isMutedRef.current || volumeRef.current === 0);
                  const effectiveVolume = resume ? resume.volume : volumeRef.current;
                  video.volume = effectiveVolume;
                  video.muted = effectiveMuted;
                  if (resume && resume.time > 0 && (!video.duration || resume.time < video.duration)) {
                    video.currentTime = resume.time;
                  }
                  if (!resume || resume.play) {
                    video.play().catch(() => setIsPlaying(false));
                  }
                }}
                onTimeUpdate={(e) => {
                  setCurrentTime(e.currentTarget.currentTime);
                  saveMiniProgress(e.currentTarget);
                }}
                onVolumeChange={(e) => {
                  const el = e.currentTarget;
                  if (el.volume !== volumeRef.current) {
                    volumeRef.current = el.volume;
                    setVolumeState(el.volume);
                  }
                  const nextMuted = el.muted || el.volume === 0;
                  if (nextMuted !== isMutedRef.current) {
                    isMutedRef.current = el.muted;
                    setIsMutedState(el.muted);
                  }
                }}
                onPlay={() => setIsPlaying(true)}
                onPause={() => setIsPlaying(false)}
              />
              {/* Quick Controls overlay */}
              <div style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, background: 'linear-gradient(to top, rgba(0,0,0,0.8), transparent)', display: 'flex', alignItems: 'flex-end', padding: '10px', opacity: 0, transition: 'opacity 0.2s' }}
                   onMouseEnter={e => e.currentTarget.style.opacity = '1'}
                   onMouseLeave={e => e.currentTarget.style.opacity = '0'}
              >
                 <button onClick={() => setPlaying(!isPlaying)} style={{ background: 'transparent', border: 'none', color: '#fff', fontSize: '1.5rem', cursor: 'pointer', marginRight: '10px' }} aria-label={isPlaying ? 'Pause' : 'Play'}>
                   {isPlaying ? '⏸' : '▶'}
                 </button>
                 <button
                   onClick={() => {
                     const currentlyMuted = isMuted || volume === 0;
                     const nextMuted = !currentlyMuted;
                     setMuted(nextMuted);
                     if (!nextMuted && volume === 0) {
                       setVolume(1);
                     }
                   }}
                   style={{ background: 'transparent', border: 'none', color: '#fff', fontSize: '1.1rem', cursor: 'pointer', marginRight: '10px' }}
                   aria-label={isMuted || volume === 0 ? 'Unmute mini player' : 'Mute mini player'}
                   title={isMuted || volume === 0 ? 'Unmute' : 'Mute'}
                 >
                   {isMuted || volume === 0 ? '🔇' : '🔊'}
                 </button>
                 <button onClick={stopEpisode} style={{ background: 'transparent', border: 'none', color: '#fff', fontSize: '1.2rem', cursor: 'pointer', marginLeft: 'auto' }} aria-label="Close mini player">
                   ✕
                 </button>
              </div>
            </div>
          )}
          <div style={{ padding: '12px', background: '#0a0a0a' }}>
            <div style={{ fontSize: '0.85rem', fontWeight: 600, color: '#fff', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>Now Viewing</div>
            <Link href={`/watch/${activeCourseId}${activeEpisodeId ? `?ep=${encodeURIComponent(activeEpisodeId)}` : ''}`} style={{ display: 'block', fontSize: '0.75rem', color: 'var(--primary)', marginTop: '4px', textDecoration: 'none' }}>
              Return to Full Player
            </Link>
          </div>
        </div>
      )}
    </GlobalPlayerContext.Provider>
  );
}

export const useGlobalPlayer = () => {
  const context = useContext(GlobalPlayerContext);
  if (!context) throw new Error('useGlobalPlayer must be used within GlobalPlayerProvider');
  return context;
};
