"use client";

import React, { useEffect, useState, useRef, Suspense } from 'react';
import Link from 'next/link';
import OfflineClearModal, { singleClearMessage, clearAllMessage } from '@/app/components/OfflineClearModal';
import { useSearchParams } from 'next/navigation';
import { 
  getOfflineDownloads, 
  removeOfflineDownload, 
  getRemainingDays, 
  OfflineItemMeta 
} from '@/lib/offlineStorage';
import {
  detectOfflineMediaKind,
  isPdfMediaUrl,
  resolveOfflineMimeType,
  type OfflineMediaKind,
} from '@/lib/mediaTypes';
import NavBar from '@/app/components/NavBar';
import { useNetworkStatus } from '@/lib/useNetworkStatus';
import Footer from '@/app/components/Footer';
import {
  ArrowLeft,
  Play,
  BookOpen,
  Trash2,
  Clock,
  WifiOff,
  Wifi,
  RefreshCw,
  HardDrive,
  Home,
  AlertTriangle,
  ExternalLink
} from 'lucide-react';

// Shared with public/offline.html so both offline players use the same setting
const AUTOPLAY_KEY = 'vyoma-offline-autoplay';

function readAutoplaySetting(): boolean {
  try {
    return typeof window !== 'undefined' && window.localStorage.getItem(AUTOPLAY_KEY) === 'true';
  } catch {
    return false;
  }
}

function formatDownloadDate(ts?: number) {
  if (!ts) return 'Recent';
  try {
    const d = new Date(ts);
    if (isNaN(d.getTime())) return 'Recent';
    return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
  } catch {
    return 'Recent';
  }
}

function getCleanTitles(item?: OfflineItemMeta | null) {
  if (!item) return { title: 'Offline Video', subtitle: 'Saved on Device' };
  const rawCourse = item.courseTitle && item.courseTitle !== 'null' && item.courseTitle !== 'undefined' ? item.courseTitle : '';
  const rawEpisode = item.episodeTitle && item.episodeTitle !== 'null' && item.episodeTitle !== 'undefined' ? item.episodeTitle : '';
  
  let title = '';
  let subtitle = '';
  
  if (rawCourse && rawEpisode) {
    title = `${rawCourse} - ${rawEpisode}`;
    subtitle = rawCourse;
  } else if (rawEpisode) {
    title = rawEpisode;
    subtitle = 'Offline Lesson';
  } else if (rawCourse) {
    title = rawCourse;
    subtitle = 'Full Course Media';
  } else {
    title = 'Offline Sanskrit Lesson';
    subtitle = 'Saved on Device';
  }
  return { title, subtitle };
}

function OfflinePlayerContent() {
  const searchParams = useSearchParams();
  const playParam = searchParams.get('play');

  const [downloads, setDownloads] = useState<OfflineItemMeta[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeItem, setActiveItem] = useState<OfflineItemMeta | null>(null);
  const [activeBlobUrl, setActiveBlobUrl] = useState<string | null>(null);
  const [activeMediaKind, setActiveMediaKind] = useState<OfflineMediaKind>('video');
  // Real reachability, not navigator.onLine (which stays true with Wi-Fi off on many laptops)
  const { status: networkStatus, recheck } = useNetworkStatus();
  const isOnline = networkStatus === 'online';
  const [playbackRate, setPlaybackRate] = useState<number>(1);
  const [reconnecting, setReconnecting] = useState<boolean>(false);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [videoDurationStr, setVideoDurationStr] = useState<string>('');
  const [videoError, setVideoError] = useState<boolean>(false);
  // Autoplay (off by default): when on, a chosen lesson starts by itself and the next
  // download plays when one ends. When off, nothing plays until the user presses Play.
  const [autoplay, setAutoplay] = useState<boolean>(false);
  // Whether the lesson being loaded should start playing once its file is ready
  const startOnLoadRef = useRef<boolean>(false);
  const [confirmModal, setConfirmModal] = useState<{
    open: boolean;
    title: string;
    description: React.ReactNode;
    confirmText: string;
    onConfirm: () => void;
  }>({
    open: false,
    title: '',
    description: '',
    confirmText: 'Delete',
    onConfirm: () => {},
  });

  const videoRef = useRef<HTMLVideoElement>(null);
  const playerContainerRef = useRef<HTMLDivElement>(null);

  const handleReconnect = async () => {
    setReconnecting(true);
    // Go to the homepage only when the server really answers
    if ((await recheck()) === 'online') {
      window.location.href = '/?reconnect=true';
      return;
    }
    setReconnecting(false);
  };

  useEffect(() => {
    setAutoplay(readAutoplaySetting());
  }, []);

  const toggleAutoplay = () => {
    const next = !autoplay;
    setAutoplay(next);
    try { window.localStorage.setItem(AUTOPLAY_KEY, String(next)); } catch {}
  };


  const refreshDownloads = async () => {
    setLoading(true);
    try {
      const items = await getOfflineDownloads();
      setDownloads(items);

      // The user chooses what to play. A ?play= link (from the profile) only selects that
      // lesson; it starts by itself only when autoplay is on. Nothing is picked otherwise.
      if (playParam) {
        const decoded = decodeURIComponent(playParam);
        const match = items.find(i => i.url === decoded);
        if (match) {
          playItem(match, readAutoplaySetting());
        }
      }
    } catch (e) {
      console.error('Failed to load offline downloads:', e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    refreshDownloads();
  }, [playParam]);

  // Synchronize activeBlobUrl with video element whenever non-E-Book source changes
  useEffect(() => {
    if (activeMediaKind === 'pdf' || activeMediaKind === 'flipbook') {
      setIsPlaying(false);
      setVideoDurationStr('');
      return;
    }
    if (activeBlobUrl && videoRef.current) {
      videoRef.current.src = activeBlobUrl;
      videoRef.current.load();
      videoRef.current.playbackRate = playbackRate;
      if (!startOnLoadRef.current) {
        setIsPlaying(false); // loaded and ready; waits for the user to press Play
        return;
      }
      const p = videoRef.current.play();
      if (p !== undefined) {
        p.then(() => setIsPlaying(true)).catch(() => {
          setIsPlaying(false);
        });
      }
    }
  }, [activeBlobUrl, activeMediaKind]);

  // When a lesson ends and autoplay is on, continue with the next download in the list
  const handleEnded = () => {
    setIsPlaying(false);
    if (!autoplay || !activeItem) return;
    const index = downloads.findIndex(d => d.url === activeItem.url);
    const next = index >= 0 ? downloads[index + 1] : undefined;
    if (next) playItem(next, true);
  };

  const togglePlayPause = () => {
    if (!videoRef.current) return;
    if (videoRef.current.paused || videoRef.current.ended) {
      videoRef.current.play().then(() => setIsPlaying(true)).catch(e => console.warn('Play error:', e));
    } else {
      videoRef.current.pause();
      setIsPlaying(false);
    }
  };

  // start = true when the user pressed Play (or autoplay moves on); false only selects it
  const playItem = async (item: OfflineItemMeta, start: boolean = true) => {
    startOnLoadRef.current = start;
    const itemKind = item.mediaKind || detectOfflineMediaKind(item.url, item.mimeType);
    setActiveItem(item);
    setActiveMediaKind(itemKind);
    setVideoError(false);
    setIsPlaying(false);
    setVideoDurationStr('');

    try {
      if ('caches' in window) {
        let cachedResponse: Response | undefined = undefined;
        const cacheNames = await caches.keys();
        const decodedTarget = decodeURIComponent(item.url);
        const encodedTarget = encodeURI(decodedTarget);
        const targetFilename = decodedTarget.split('/').pop()?.split('?')[0] || '';

        const searchOrder = cacheNames.includes('vyoma-offline-video-v1')
          ? ['vyoma-offline-video-v1', ...cacheNames.filter(c => c !== 'vyoma-offline-video-v1')]
          : cacheNames;

        for (const cName of searchOrder) {
          try {
            const cache = await caches.open(cName);
            // 1. Direct match
            cachedResponse = (await cache.match(item.url)) || 
                             (await cache.match(decodedTarget)) || 
                             (await cache.match(encodedTarget));
            if (cachedResponse) break;

            // 2. Deep scan
            const keys = await cache.keys();
            for (const k of keys) {
              const kUrl = k.url;
              const kDecoded = decodeURIComponent(kUrl);
              const matches = (kUrl === item.url || kUrl === decodedTarget || kUrl === encodedTarget) ||
                              (kDecoded === decodedTarget) ||
                              (targetFilename && targetFilename.length > 3 && (kDecoded.includes(targetFilename) || kUrl.includes(targetFilename)));
              if (matches) {
                cachedResponse = (await cache.match(k)) || (await cache.match(kUrl));
                if (cachedResponse) break;
              }
            }
            if (cachedResponse) break;
          } catch (e) {
            console.warn('Cache lookup warning:', e);
          }
        }

        if (cachedResponse) {
          const blob = await cachedResponse.blob();
          if (blob.size === 0) {
            console.warn('[Offline React] File in cache has 0 bytes!');
            setVideoError(true);
            return;
          }

          const cachedMime = cachedResponse.headers.get('content-type') || item.mimeType || blob.type;
          const resolvedKind = item.mediaKind === 'flipbook' || item.url.includes('/offline-ebook/')
            ? 'flipbook'
            : detectOfflineMediaKind(item.url, cachedMime);
          setActiveMediaKind(resolvedKind);

          if (activeBlobUrl && activeBlobUrl.startsWith('blob:')) {
            URL.revokeObjectURL(activeBlobUrl);
          }

          if (resolvedKind === 'flipbook') {
            // Serve the cached HTML package directly via Service Worker path so relative JS/CSS/page assets resolve cleanly
            setActiveBlobUrl(item.url);
          } else {
            const mimeType = resolveOfflineMimeType(item.url, cachedMime);
            const playableBlob = new Blob([blob], { type: mimeType });
            const blobUrl = URL.createObjectURL(playableBlob);
            setActiveBlobUrl(blobUrl);
          }

          playerContainerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
          return;
        }
      }

      // Fallback: direct URL if online
      if (isOnline) {
        if (activeBlobUrl && activeBlobUrl.startsWith('blob:')) {
          URL.revokeObjectURL(activeBlobUrl);
        }
        setActiveBlobUrl(item.url);
        playerContainerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      } else {
        setVideoError(true);
      }
    } catch (err: any) {
      console.error('Could not stream cached offline file:', err);
      setVideoError(true);
    }
  };

  const handleSpeedChange = (rate: number) => {
    setPlaybackRate(rate);
    if (videoRef.current) {
      videoRef.current.playbackRate = rate;
    }
  };

  const handleDelete = (url: string, title: string) => {
    setConfirmModal({
      open: true,
      title: 'Clear Offline Download?',
      description: singleClearMessage(title),
      confirmText: 'Yes, Clear',
      onConfirm: async () => {
        if (activeItem?.url === url) {
          setActiveItem(null);
          if (activeBlobUrl && activeBlobUrl.startsWith('blob:')) URL.revokeObjectURL(activeBlobUrl);
          setActiveBlobUrl(null);
          if (videoRef.current) {
            videoRef.current.pause();
            videoRef.current.src = '';
          }
        }
        await removeOfflineDownload(url);
        await refreshDownloads();
        setConfirmModal(prev => ({ ...prev, open: false }));
      }
    });
  };

  const handleClearAll = () => {
    setConfirmModal({
      open: true,
      title: 'Clear All Offline Downloads?',
      description: clearAllMessage(downloads.length),
      confirmText: 'Yes, Clear All',
      onConfirm: async () => {
        setActiveItem(null);
        if (activeBlobUrl && activeBlobUrl.startsWith('blob:')) URL.revokeObjectURL(activeBlobUrl);
        setActiveBlobUrl(null);
        if (videoRef.current) {
          videoRef.current.pause();
          videoRef.current.src = '';
        }
        for (const item of downloads) {
          await removeOfflineDownload(item.url);
        }
        await refreshDownloads();
        setConfirmModal(prev => ({ ...prev, open: false }));
      }
    });
  };

  return (
    <>
      {/* Offline: no menus or Login/Register (they need the server); just the logo and the state */}
      {isOnline ? <NavBar /> : <OfflineHeader checking={networkStatus === 'checking'} />}
      <main style={{
        minHeight: '100vh',
        background: 'radial-gradient(ellipse at top, #141f36 0%, #080c16 80%)',
        color: '#e2e8f0',
        paddingTop: '130px',
        paddingBottom: '80px',
        fontFamily: "'Futura', 'Futura PT', 'Jost', 'Outfit', 'Inter', system-ui, -apple-system, sans-serif"
      }}>
        <div style={{ maxWidth: '1100px', margin: '0 auto', padding: '0 24px' }}>

          {/* Offline Status Alert Banner - Cleanly fitted inside container */}
          <div style={{
            background: isOnline 
              ? 'linear-gradient(135deg, rgba(21, 128, 61, 0.25) 0%, rgba(34, 197, 94, 0.15) 100%)' 
              : 'linear-gradient(135deg, rgba(185, 28, 28, 0.3) 0%, rgba(220, 38, 38, 0.18) 100%)',
            border: isOnline ? '1px solid rgba(74, 222, 128, 0.4)' : '1px solid rgba(239, 68, 68, 0.4)',
            borderRadius: '16px',
            color: '#fff',
            padding: '14px 20px',
            fontWeight: 700,
            fontSize: '0.88rem',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '12px',
            boxShadow: '0 8px 25px rgba(0,0,0,0.4)',
            marginBottom: '28px'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <div style={{
                background: isOnline ? 'rgba(34, 197, 94, 0.2)' : 'rgba(239, 68, 68, 0.2)',
                color: isOnline ? '#4ade80' : '#ef4444',
                padding: '6px',
                borderRadius: '8px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center'
              }}>
                {isOnline ? <Wifi size={18} /> : <WifiOff size={18} />}
              </div>
              <span style={{ lineHeight: 1.4 }}>
                {isOnline
                  ? '🟢 Internet Connected — Offline Library ready for zero-network playback anytime.'
                  : networkStatus === 'checking'
                    ? 'Checking your connection… Your downloaded lessons below play either way.'
                    : '📶 Offline Mode Active — Live server is unreachable. Playing downloaded lessons stored on this device.'}
              </span>
            </div>

            <button
              onClick={handleReconnect}
              disabled={reconnecting}
              style={{
                background: isOnline ? '#22c55e' : '#ffffff',
                color: isOnline ? '#ffffff' : '#000000',
                border: 'none',
                padding: '7px 16px',
                borderRadius: '20px',
                fontSize: '0.8rem',
                fontWeight: 800,
                cursor: reconnecting ? 'wait' : 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                flexShrink: 0,
                transition: 'all 0.2s ease',
                opacity: reconnecting ? 0.8 : 1
              }}
            >
              {reconnecting ? (
                <>
                  <RefreshCw size={14} style={{ animation: 'spin 1s linear infinite' }} /> Checking Connection...
                </>
              ) : isOnline ? (
                <>
                  <Home size={14} /> Return to Homepage
                </>
              ) : (
                <>
                  <RefreshCw size={14} /> Try Reconnecting
                </>
              )}
            </button>
          </div>
          
          {/* Back Nav & Header */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '24px', flexWrap: 'wrap', gap: '16px' }}>
            <Link 
              href="/"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '8px',
                padding: '8px 18px',
                borderRadius: '30px',
                background: 'rgba(255, 255, 255, 0.05)',
                border: '1px solid rgba(255, 255, 255, 0.1)',
                color: '#94a3b8',
                fontSize: '0.88rem',
                fontWeight: 600,
                textDecoration: 'none'
              }}
            >
              <ArrowLeft size={16} /> Return to Home
            </Link>

            {downloads.length > 0 && (
              <button
                onClick={handleClearAll}
                style={{
                  background: 'rgba(239, 68, 68, 0.15)',
                  border: '1px solid rgba(239, 68, 68, 0.3)',
                  color: '#ef4444',
                  padding: '7px 16px',
                  borderRadius: '20px',
                  fontSize: '0.8rem',
                  fontWeight: 800,
                  cursor: 'pointer'
                }}
              >
                <Trash2 size={14} style={{ display: 'inline', marginRight: '6px', verticalAlign: 'middle' }} />
                Clear All Offline Downloads ({downloads.length})
              </button>
            )}
          </div>

          {/* EMBEDDED OFFLINE VIDEO PLAYER */}
          {activeItem && (
            <div 
              ref={playerContainerRef}
              style={{
                background: '#000',
                borderRadius: '20px',
                overflow: 'hidden',
                border: '1px solid rgba(242, 100, 34, 0.4)',
                boxShadow: '0 15px 50px rgba(0, 0, 0, 0.8)',
                marginBottom: '36px'
              }}
            >
              {(activeMediaKind === 'pdf' || activeMediaKind === 'flipbook') && activeBlobUrl && !videoError ? (
                <div style={{ position: 'relative', width: '100%', height: '78vh', minHeight: '520px', background: '#111827' }}>
                  <iframe
                    src={activeMediaKind === 'pdf' ? `${activeBlobUrl}#toolbar=0` : activeBlobUrl}
                    title={getCleanTitles(activeItem).title}
                    style={{ width: '100%', height: '100%', border: 'none', background: '#fff' }}
                  />
                </div>
              ) : (
                <div style={{ position: 'relative', width: '100%', aspectRatio: '16/9', background: '#000' }}>
                  <video
                    ref={videoRef}
                    src={activeBlobUrl || undefined}
                    controls
                    playsInline
                    preload="auto"
                    controlsList="nodownload"
                    style={{ width: '100%', height: '100%', objectFit: 'contain' }}
                    onPlay={() => setIsPlaying(true)}
                    onPause={() => setIsPlaying(false)}
                    onEnded={handleEnded}
                    onLoadedMetadata={(e) => {
                      const dur = e.currentTarget.duration;
                      if (!isNaN(dur) && dur > 0) {
                        const mins = Math.floor(dur / 60);
                        const secs = Math.floor(dur % 60);
                        setVideoDurationStr(`${mins}:${secs < 10 ? '0' : ''}${secs}`);
                      }
                    }}
                    onError={(e) => {
                      console.error('Offline player playback error:', e);
                      setVideoError(true);
                    }}
                  />

                  {/* Big Center Play Button Overlay */}
                  {!isPlaying && !videoError && (
                    <button
                      onClick={togglePlayPause}
                      aria-label="Play Lesson"
                      style={{
                        position: 'absolute',
                        top: '50%',
                        left: '50%',
                        transform: 'translate(-50%, -50%)',
                        width: '76px',
                        height: '76px',
                        borderRadius: '50%',
                        background: 'linear-gradient(135deg, rgba(242, 100, 34, 0.95) 0%, rgba(255, 126, 66, 0.9) 100%)',
                        border: '3px solid rgba(255, 255, 255, 0.4)',
                        color: '#fff',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontSize: '2rem',
                        cursor: 'pointer',
                        boxShadow: '0 10px 30px rgba(0, 0, 0, 0.7), 0 0 35px rgba(242, 100, 34, 0.6)',
                        zIndex: 5,
                        paddingLeft: '4px'
                      }}
                    >
                      <Play size={32} fill="#fff" />
                    </button>
                  )}

                  {/* Offline Video/E-Book Not Found Error Overlay */}
                  {videoError && (
                    <div style={{
                      position: 'absolute',
                      inset: 0,
                      background: 'rgba(10, 14, 26, 0.94)',
                      backdropFilter: 'blur(8px)',
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      justifyContent: 'center',
                      padding: '24px',
                      textAlign: 'center',
                      zIndex: 10
                    }}>
                      <AlertTriangle size={48} color="#ef4444" style={{ marginBottom: '12px' }} />
                      <div style={{ fontSize: '1.2rem', fontWeight: 800, color: '#fff', marginBottom: '6px' }}>
                        {(activeMediaKind === 'pdf' || activeMediaKind === 'flipbook') ? 'Offline E-Book File Not Found' : 'Offline Video File Not Found'}
                      </div>
                      <div style={{ fontSize: '0.88rem', color: '#94a3b8', maxWidth: '400px', marginBottom: '18px', lineHeight: 1.5 }}>
                        This item could not be loaded from offline storage. Please check your internet connection to stream or re-download.
                      </div>
                      <button
                        onClick={handleReconnect}
                        style={{
                          background: '#ffffff',
                          color: '#000000',
                          border: 'none',
                          padding: '8px 18px',
                          borderRadius: '20px',
                          fontSize: '0.82rem',
                          fontWeight: 800,
                          cursor: 'pointer',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '6px'
                        }}
                      >
                        <RefreshCw size={14} /> Check Connection
                      </button>
                    </div>
                  )}
                </div>
              )}

              <div style={{
                padding: '18px 24px',
                background: '#0d1322',
                borderTop: '1px solid rgba(255, 255, 255, 0.08)',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: '16px'
              }}>
                <div>
                  <div style={{ fontSize: '1.2rem', fontWeight: 900, color: '#fff' }}>
                    {getCleanTitles(activeItem).title}
                  </div>
                  <div style={{ fontSize: '0.85rem', color: '#94a3b8', marginTop: '4px' }}>
                    📅 Downloaded: <strong style={{ color: '#fff' }}>{formatDownloadDate(activeItem.downloadedAt)}</strong> &bull; ⏱️ <strong style={{ color: '#22c55e' }}>{getRemainingDays(activeItem.expiresAt)} days left</strong> &bull; Stored locally{videoDurationStr ? ` • ⏱️ Duration: ${videoDurationStr}` : ''}
                  </div>
                </div>

                {(activeMediaKind === 'pdf' || activeMediaKind === 'flipbook') ? (
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                    <span style={{
                      background: 'rgba(56, 189, 248, 0.14)',
                      border: '1px solid rgba(56, 189, 248, 0.35)',
                      color: '#38bdf8',
                      padding: '6px 12px',
                      borderRadius: '8px',
                      fontSize: '0.78rem',
                      fontWeight: 800,
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '6px'
                    }}>
                      <BookOpen size={14} /> IN-APP E-BOOK READER
                    </span>
                    {activeBlobUrl && (
                      <a
                        href={activeBlobUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        style={{
                          background: 'rgba(255, 255, 255, 0.08)',
                          border: '1px solid rgba(255, 255, 255, 0.16)',
                          color: '#fff',
                          padding: '6px 12px',
                          borderRadius: '8px',
                          fontSize: '0.78rem',
                          fontWeight: 700,
                          textDecoration: 'none',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '6px'
                        }}
                      >
                        <ExternalLink size={13} /> Open Full View
                      </a>
                    )}
                  </div>
                ) : (
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <span style={{ fontSize: '0.78rem', color: '#94a3b8', fontWeight: 700 }}>Playback Speed:</span>
                    {[0.75, 1, 1.25, 1.5, 2].map((rate) => (
                      <button
                        key={rate}
                        onClick={() => handleSpeedChange(rate)}
                        style={{
                          background: playbackRate === rate ? 'var(--primary)' : 'rgba(255, 255, 255, 0.08)',
                          border: `1px solid ${playbackRate === rate ? 'var(--primary)' : 'rgba(255, 255, 255, 0.15)'}`,
                          color: '#fff',
                          padding: '4px 10px',
                          borderRadius: '6px',
                          fontSize: '0.75rem',
                          fontWeight: 700,
                          cursor: 'pointer'
                        }}
                      >
                        {rate}x
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Section Heading */}
          <div style={{ marginBottom: '20px' }}>
            <h1 style={{ fontSize: '1.8rem', fontWeight: 900, color: '#fff', display: 'flex', alignItems: 'center', gap: '10px', margin: 0 }}>
              <HardDrive size={24} color="#f26422" /> Downloaded Courses &amp; Lessons ({downloads.length})
            </h1>
            <p style={{ color: '#94a3b8', fontSize: '0.9rem', marginTop: '6px' }}>
              Saved directly on your device. Watch offline for up to 30 days without internet access or cellular data.
            </p>
            {downloads.length > 0 && (
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px', marginTop: '12px' }}>
                <span style={{ color: '#cbd5e1', fontSize: '0.85rem' }}>
                  {activeItem ? 'Pick another lesson below to switch.' : 'Choose a lesson below and press Play to start watching.'}
                </span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={autoplay}
                  onClick={toggleAutoplay}
                  title={autoplay ? 'Autoplay is on: lessons start by themselves and the next one plays when a lesson ends' : 'Autoplay is off: lessons play only when you press Play'}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: '10px', background: 'rgba(255, 255, 255, 0.05)', border: '1px solid rgba(255, 255, 255, 0.12)', color: '#fff', padding: '6px 12px', borderRadius: '20px', fontSize: '0.8rem', fontWeight: 700, cursor: 'pointer' }}
                >
                  <span>Autoplay</span>
                  <span style={{ position: 'relative', width: '34px', height: '18px', borderRadius: '9px', background: autoplay ? '#f26422' : 'rgba(255, 255, 255, 0.2)', transition: 'background 0.2s' }}>
                    <span style={{ position: 'absolute', top: '2px', left: autoplay ? '18px' : '2px', width: '14px', height: '14px', borderRadius: '50%', background: '#fff', transition: 'left 0.2s' }} />
                  </span>
                  <span style={{ color: autoplay ? '#f26422' : '#94a3b8', minWidth: '24px' }}>{autoplay ? 'On' : 'Off'}</span>
                </button>
              </div>
            )}
          </div>

          {/* Loading Indicator */}
          {loading ? (
            <div style={{ background: '#0d1322', borderRadius: '16px', padding: '40px', textAlign: 'center', color: '#94a3b8' }}>
              Loading your offline library...
            </div>
          ) : downloads.length === 0 ? (
            /* Empty State */
            <div style={{
              textAlign: 'center',
              padding: '60px 24px',
              background: '#0d1322',
              borderRadius: '20px',
              border: '2px dashed rgba(255, 255, 255, 0.1)'
            }}>
              <div style={{ fontSize: '3rem', marginBottom: '12px' }}>📲</div>
              <h3 style={{ fontSize: '1.3rem', fontWeight: 800, color: '#fff', marginBottom: '8px' }}>
                No Offline Downloads Stored
              </h3>
              <p style={{ color: '#94a3b8', fontSize: '0.9rem', maxWidth: '520px', margin: '0 auto 24px', lineHeight: 1.6 }}>
                You have not downloaded any courses on this device yet. When connected to the internet, open any course or episode and click the <strong style={{ color: '#4ade80' }}>&ldquo;⬇ Download Offline&rdquo;</strong> button to save it for 30-day offline study.
              </p>
              <Link
                href="/"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '8px',
                  background: 'linear-gradient(135deg, #f26422 0%, #ff8c53 100%)',
                  color: '#fff',
                  padding: '10px 22px',
                  borderRadius: '10px',
                  fontWeight: 800,
                  fontSize: '0.9rem',
                  textDecoration: 'none'
                }}
              >
                Browse Live Courses &rarr;
              </Link>
            </div>
          ) : (
            /* Downloads Grid */
            <div style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))',
              gap: '24px'
            }}>
              {downloads.map((item) => {
                const daysLeft = getRemainingDays(item.expiresAt);
                const progressWidth = Math.min(100, (daysLeft / 30) * 100);
                const isCurrentlyPlaying = activeItem?.url === item.url;
                const isEbookItem =
                  item.mediaKind === 'pdf' ||
                  item.mediaKind === 'flipbook' ||
                  isPdfMediaUrl(item.url) ||
                  item.url.includes('/offline-ebook/');

                return (
                  <div
                    key={item.url}
                    style={{
                      background: '#101726',
                      border: `1px solid ${isCurrentlyPlaying ? '#f26422' : 'rgba(255, 255, 255, 0.08)'}`,
                      borderRadius: '18px',
                      overflow: 'hidden',
                      display: 'flex',
                      flexDirection: 'column',
                      boxShadow: isCurrentlyPlaying ? '0 0 25px rgba(242, 100, 34, 0.3)' : 'none',
                      transition: 'transform 0.2s ease, border-color 0.2s ease'
                    }}
                  >
                    {/* Thumbnail */}
                    <div style={{ position: 'relative', width: '100%', height: '165px', background: '#000' }}>
                      {/* Cover saved with the download; if it can't load offline, show a clean placeholder, not a broken image */}
                      <div aria-hidden="true" style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'linear-gradient(135deg, #1f2937 0%, #0b1220 100%)', color: '#f26422', fontSize: '2.4rem', fontWeight: 800, letterSpacing: '1px' }}>
                        {(item.courseTitle || 'V').trim().charAt(0).toUpperCase()}
                      </div>
                      {item.thumbnailUrl && (
                        <img
                          src={item.thumbnailUrl}
                          alt={item.courseTitle}
                          onError={(e) => { e.currentTarget.style.display = 'none'; }}
                          style={{ position: 'relative', width: '100%', height: '100%', objectFit: 'cover', opacity: 0.85 }}
                        />
                      )}
                      <div style={{
                        position: 'absolute',
                        top: '10px',
                        right: '10px',
                        background: isEbookItem
                          ? 'linear-gradient(135deg, #38bdf8 0%, #0284c7 100%)'
                          : 'linear-gradient(135deg, #4ade80 0%, #22c55e 50%, #16a34a 100%)',
                        color: isEbookItem ? '#fff' : '#000',
                        fontSize: '0.65rem',
                        fontWeight: 900,
                        padding: '3px 8px',
                        borderRadius: '6px',
                        border: isEbookItem ? '1px solid rgba(125, 211, 252, 0.7)' : '1px solid rgba(134, 239, 172, 0.7)'
                      }}>
                        {isEbookItem ? '📖 E-BOOK OFFLINE' : '✓ OFFLINE READY'}
                      </div>
                    </div>

                    {/* Metadata & Actions */}
                    <div style={{ padding: '18px', flex: 1, display: 'flex', flexDirection: 'column' }}>
                      <h4 style={{
                        margin: '0 0 6px 0',
                        fontSize: '1rem',
                        fontWeight: 800,
                        color: '#fff',
                        lineHeight: 1.35
                      }}>
                        {getCleanTitles(item).title}
                      </h4>
                      <div style={{ fontSize: '0.8rem', color: '#94a3b8', marginBottom: '8px' }}>
                        {getCleanTitles(item).subtitle}
                      </div>

                      <div style={{ fontSize: '0.74rem', color: '#cbd5e1', marginBottom: '14px', display: 'flex', alignItems: 'center', gap: '5px' }}>
                        <span>📅</span> Downloaded: <strong style={{ color: '#fff' }}>{formatDownloadDate(item.downloadedAt)}</strong>
                      </div>

                      {/* Expiry Bar */}
                      <div style={{ marginTop: 'auto', marginBottom: '16px' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.74rem', fontWeight: 700, color: '#94a3b8', marginBottom: '5px' }}>
                          <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                            <Clock size={12} /> Offline Expiry:
                          </span>
                          <span style={{ color: daysLeft <= 5 ? '#ef4444' : '#22c55e' }}>
                            {daysLeft} days left
                          </span>
                        </div>
                        <div style={{ height: '4px', background: 'rgba(255, 255, 255, 0.1)', borderRadius: '2px', overflow: 'hidden' }}>
                          <div style={{
                            height: '100%',
                            width: `${progressWidth}%`,
                            background: daysLeft <= 5 ? '#ef4444' : 'linear-gradient(90deg, #4ade80, #22c55e)'
                          }} />
                        </div>
                      </div>

                      {/* Action Buttons */}
                      <div style={{ display: 'flex', gap: '10px' }}>
                        <button
                          onClick={() => playItem(item)}
                          style={{
                            flex: 1,
                            background: isCurrentlyPlaying 
                              ? '#22c55e' 
                              : 'linear-gradient(135deg, #f26422 0%, #ff8c53 100%)',
                            color: '#fff',
                            border: 'none',
                            padding: '11px',
                            borderRadius: '10px',
                            fontWeight: 800,
                            fontSize: '0.84rem',
                            cursor: 'pointer',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            gap: '6px'
                          }}
                        >
                          {isEbookItem ? <BookOpen size={14} /> : <Play size={14} fill="#fff" />}
                          {isCurrentlyPlaying
                            ? (isEbookItem ? 'NOW READING' : 'NOW PLAYING')
                            : (isEbookItem ? 'READ E-BOOK' : 'PLAY LESSON')}
                        </button>

                        <button
                          onClick={() => handleDelete(item.url, getCleanTitles(item).title)}
                          style={{
                            background: 'rgba(255, 255, 255, 0.06)',
                            border: '1px solid rgba(255, 255, 255, 0.1)',
                            color: '#cbd5e1',
                            padding: '11px 14px',
                            borderRadius: '10px',
                            cursor: 'pointer',
                            transition: 'all 0.2s'
                          }}
                          title="Delete downloaded lesson"
                        >
                          <Trash2 size={16} />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

        </div>

        {/* CLEAR OFFLINE DOWNLOAD CONFIRMATION MODAL (shared with per-video DownloadButton) */}
        <OfflineClearModal
          open={confirmModal.open}
          title={confirmModal.title}
          message={confirmModal.description}
          confirmText={confirmModal.confirmText}
          onConfirm={confirmModal.onConfirm}
          onCancel={() => setConfirmModal(prev => ({ ...prev, open: false }))}
        />
      </main>
      {isOnline && <Footer />}
    </>
  );
}

export default function OfflinePage() {
  return (
    <Suspense fallback={
      <div style={{ minHeight: '100vh', background: '#080c16', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        Loading Offline Library...
      </div>
    }>
      <OfflinePlayerContent />
    </Suspense>
  );
}

/** Header shown while offline: the logo and the connection state, nothing that needs the server. */
function OfflineHeader({ checking }: { checking: boolean }) {
  return (
    <header style={{
      position: 'sticky', top: 0, zIndex: 50, display: 'flex', alignItems: 'center', justifyContent: 'space-between',
      gap: '16px', padding: '14px 4%', background: 'rgba(8, 12, 22, 0.95)', borderBottom: '1px solid rgba(255,255,255,0.06)'
    }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/assets/logo-200-x-70-px.png" alt="Vyoma" style={{ height: '40px', width: 'auto' }} />
      <span style={{
        display: 'inline-flex', alignItems: 'center', gap: '8px', padding: '6px 14px', borderRadius: '999px',
        fontSize: '0.8rem', fontWeight: 800,
        color: checking ? '#cbd5e1' : '#fca5a5',
        background: checking ? 'rgba(255,255,255,0.06)' : 'rgba(239, 68, 68, 0.12)',
        border: checking ? '1px solid rgba(255,255,255,0.15)' : '1px solid rgba(239, 68, 68, 0.4)'
      }}>
        {checking ? <RefreshCw size={14} /> : <WifiOff size={14} />}
        {checking ? 'Checking connection…' : 'Offline mode'}
      </span>
    </header>
  );
}
