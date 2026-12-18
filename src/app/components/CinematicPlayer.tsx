"use client";

import React, { useRef, useEffect, useState } from 'react';
import { useGlobalPlayer } from './GlobalPlayerProvider';
import { askAiAgent } from '@/app/actions/ai-agent';
import Hls from 'hls.js';
import { useRouter } from 'next/navigation';
import { showVyomaAlert } from '@/lib/app-dialog';
import { 
  addFlashcard, 
  createStudyRoom, 
  pollStudyRoom, 
  updateStudyRoomState, 
  sendStudyRoomMessage, 
  getClientUser 
} from '@/app/actions/learning-ott';
import { parseTimestamp, formatTimestamp } from '@/lib/timestamps';
import { cleanMediaUrl, detectMediaKind } from '@/lib/media-kind';
import { WatchMediaKind } from '@/lib/watch-media';

/** Records a playback event (see /api/events). Fire-and-forget; never blocks playback. */
function sendPlaybackEvent(eventType: 'PLAYBACK_START' | 'PLAYBACK_ERROR', episodeId: string | undefined, metadata: Record<string, unknown>) {
  try {
    fetch('/api/events', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ eventType, sourceId: episodeId || 'unknown', metadata }),
      keepalive: true,
    }).catch(() => {});
  } catch {}
}

/** User-facing message for a failed stream (FR-066). */
function playbackErrorMessage(kind: 'network' | 'denied' | 'unsupported' | 'unknown'): string {
  switch (kind) {
    case 'denied':
      return 'This video could not be opened. The secure link may have expired: reload the page. If it still fails, this episode may not be included in your plan.';
    case 'network':
      return 'The video stopped loading. Check your internet connection and try again.';
    case 'unsupported':
      return 'This video could not be played in this browser, or its link has expired. Reload the page, or try another browser.';
    default:
      return 'Something went wrong while playing this video. Please try again.';
  }
}

interface SubtitleCue {
  startTime: number;
  endTime: number;
  text: string;
}

function parsePayload(payload: string) {
  try {
    return JSON.parse(payload);
  } catch (e) {
    return payload;
  }
}

function parseVtt(vttText: string): SubtitleCue[] {
  const cues: SubtitleCue[] = [];
  const lines = vttText.split(/\r?\n/);
  
  let currentCue: Partial<SubtitleCue> | null = null;
  const timeRegex = /([0-9]{2}:[0-9]{2}:[0-9]{2}\.[0-9]{3}|[0-9]{2}:[0-9]{2}\.[0-9]{3})\s*-->\s*([0-9]{2}:[0-9]{2}:[0-9]{2}\.[0-9]{3}|[0-9]{2}:[0-9]{2}\.[0-9]{3})/;
  
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) continue;
    
    const match = line.match(timeRegex);
    if (match) {
      const startTime = parseVttTime(match[1]);
      const endTime = parseVttTime(match[2]);
      currentCue = { startTime, endTime, text: '' };
    } else if (currentCue && !line.startsWith('WEBVTT') && !line.match(/^[0-9]+$/)) {
      if (currentCue.text) {
        currentCue.text += ' ' + line;
      } else {
        currentCue.text = line;
      }
      
      const nextLine = lines[i + 1]?.trim();
      if (!nextLine || nextLine.match(timeRegex) || nextLine.match(/^[0-9]+$/)) {
        cues.push({
          startTime: currentCue.startTime!,
          endTime: currentCue.endTime!,
          text: currentCue.text.replace(/<[^>]*>/g, '')
        });
        currentCue = null;
      }
    }
  }
  return cues;
}

function parseVttTime(timeStr: string): number {
  const parts = timeStr.split(':');
  if (parts.length === 2) {
    const minutes = parseInt(parts[0], 10);
    const secondsParts = parts[1].split('.');
    const seconds = parseInt(secondsParts[0], 10);
    const ms = parseInt(secondsParts[1], 10) || 0;
    return minutes * 60 + seconds + ms / 1000;
  } else {
    const hours = parseInt(parts[0], 10);
    const minutes = parseInt(parts[1], 10);
    const secondsParts = parts[2].split('.');
    const seconds = parseInt(secondsParts[0], 10);
    const ms = parseInt(secondsParts[1], 10) || 0;
    return hours * 3600 + minutes * 60 + seconds + ms / 1000;
  }
}

function calculateSimilarity(str1: string, str2: string): number {
  const s1 = str1.toLowerCase().trim().replace(/[.,\/#!$%\^&\*;:{}=\-_`~()]/g,"");
  const s2 = str2.toLowerCase().trim().replace(/[.,\/#!$%\^&\*;:{}=\-_`~()]/g,"");
  
  if (s1 === s2) return 100;
  if (!s1 || !s2) return 0;
  
  const words1 = s1.split(/\s+/);
  const words2 = s2.split(/\s+/);
  
  let matches = 0;
  words1.forEach(w => {
    if (words2.includes(w)) matches++;
  });
  
  const wordScore = (matches / Math.max(words1.length, words2.length)) * 100;
  
  const track = Array(s2.length + 1).fill(null).map(() => Array(s1.length + 1).fill(null));
  for (let i = 0; i <= s1.length; i += 1) track[0][i] = i;
  for (let j = 0; j <= s2.length; j += 1) track[j][0] = j;
  for (let j = 1; j <= s2.length; j += 1) {
    for (let i = 1; i <= s1.length; i += 1) {
      const indicator = s1[i - 1] === s2[j - 1] ? 0 : 1;
      track[j][i] = Math.min(
        track[j][i - 1] + 1,
        track[j - 1][i] + 1,
        track[j - 1][i - 1] + indicator
      );
    }
  }
  const distance = track[s2.length][s1.length];
  const charScore = (1 - distance / Math.max(s1.length, s2.length)) * 100;
  
  return Math.round((wordScore + charScore) / 2);
}

interface Marker {
  id: string;
  timestamp: number;
  type: string;
  payload: string;
}

function getYouTubeEmbedUrl(url: string): string {
  if (url.includes('youtube.com/embed/')) return url;
  let videoId = '';
  if (url.includes('youtube.com/watch')) {
    try {
      const parts = url.split('?')[1];
      const params = new URLSearchParams(parts);
      videoId = params.get('v') || '';
    } catch (e) {}
  } else if (url.includes('youtu.be/')) {
    videoId = url.split('youtu.be/')[1]?.split('?')[0] || '';
  }
  return videoId ? `https://www.youtube.com/embed/${videoId}?autoplay=1&rel=0` : url;
}

function getVimeoEmbedUrl(url: string): string {
  if (url.includes('player.vimeo.com/video/')) return url;
  const match = url.match(/vimeo\.com\/(\d+)/);
  const videoId = match ? match[1] : '';
  return videoId ? `https://player.vimeo.com/video/${videoId}?autoplay=1` : url;
}

export default function CinematicPlayer({ 
  url, 
  poster, 
  episodeId, 
  courseId,
  markers = [],
  nextEpisodeUrl,
  nextEpisodeTitle,
  initialPosition,
  subtitleUrl,
  autoPlay = false,
  mediaKind = 'VIDEO'
}: { 
  url: string, 
  poster?: string, 
  episodeId?: string, 
  courseId?: string,
  markers?: Marker[],
  nextEpisodeUrl?: string,
  nextEpisodeTitle?: string,
  initialPosition?: number,
  subtitleUrl?: string,
  /** Start playing as soon as the media is attached (home banner "Play" button) */
  autoPlay?: boolean,
  mediaKind?: WatchMediaKind
}) {
  const { playEpisode, isMinimized, setPlaying, isPlaying, updateTime, videoRef, activeEpisodeId: globalEpisodeId, currentTime: globalTime, isMuted, volume, setMuted, setVolume } = useGlobalPlayer();
  // Coming back from the mini player for the same episode: resume where the mini player was
  // (it is newer than the server-saved progress). Captured once on mount.
  const [resumePosition] = useState(() =>
    globalEpisodeId === episodeId && globalTime > 0 ? globalTime : initialPosition
  );
  // ...and keep playing if it was playing in the mini player (consumed once, after the source is attached)
  // A "Play" link (?play=1) also starts playback on arrival.
  const resumePlayingRef = useRef(autoPlay || (globalEpisodeId === episodeId && globalTime > 0 && isPlaying));
  // Latest values for the progress heartbeat interval
  const isMinimizedRef = useRef(isMinimized);
  isMinimizedRef.current = isMinimized;
  const heartbeatUsesLocalTimeRef = useRef(false);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const playerContainerRef = useRef<HTMLDivElement>(null);
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const chatScrollContainerRef = useRef<HTMLDivElement>(null);
  const prevChatCountRef = useRef<number>(0);
  const prevSidebarOpenRef = useRef<boolean>(false);
  const router = useRouter();
  
  // Format Detection & Iframe Extraction (shared with /api/progress so both pick the same completion rule)
  const cleanUrl = cleanMediaUrl(url);
  const { lowerUrl, isPdf, isAudioFormat, isYouTube, isEmbedVideo, isHtml, isNonNativeVideo } = detectMediaKind(cleanUrl);

  const [docControlsMode, setDocControlsMode] = useState(false);
  const [iframeUrl, setIframeUrl] = useState(cleanUrl);

  useEffect(() => {
    setDocControlsMode(false);
    if (isPdf) {
      setIframeUrl(`${cleanUrl}#toolbar=0`);
    } else {
      setIframeUrl(cleanUrl);
    }
  }, [cleanUrl, isPdf]);

  // Sync iframe Url with timeline jumps
  const navigateIframeToTime = (timestamp: number) => {
    // Estimate page based on timestamp (e.g. 1 page per 30 seconds) or marker payload
    const marker = markers.find(m => m.timestamp === timestamp);
    let pageNum = Math.floor(timestamp / 30) + 1;
    if (marker) {
      const payload = parsePayload(marker.payload);
      if (payload && typeof payload === 'object' && payload.page) {
        pageNum = payload.page;
      }
    }
    
    // Check if the URL already has a hash/query and update/append it
    let baseUrl = cleanUrl;
    const hashIndex = baseUrl.indexOf('#');
    if (hashIndex !== -1) {
      baseUrl = baseUrl.substring(0, hashIndex);
    }
    const queryIndex = baseUrl.indexOf('?');
    if (queryIndex !== -1) {
      baseUrl = baseUrl.substring(0, queryIndex);
    }

    if (isPdf) {
      setIframeUrl(`${baseUrl}#toolbar=0&page=${pageNum}`);
    } else {
      setIframeUrl(`${baseUrl}?page=${pageNum}#page=${pageNum}`);
    }
  };


  // Interactive state
  const [activeQuiz, setActiveQuiz] = useState<any>(null);
  const [activeXray, setActiveXray] = useState<any>(null);
  const [lastProcessedTime, setLastProcessedTime] = useState<number>(-1);

  // Smart Learning Features States
  const [hoveredMarker, setHoveredMarker] = useState<Marker | null>(null);
  const [subtitles, setSubtitles] = useState<SubtitleCue[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [showSearch, setShowSearch] = useState(false);
  const [searchResults, setSearchResults] = useState<{ timestamp: number; text: string; type: 'subtitle' | 'chapter' }[]>([]);
  
  // Chant-Along State
  const [activeChant, setActiveChant] = useState<any>(null);
  const [chantStatus, setChantStatus] = useState<'idle' | 'listening'>('idle');
  const [chantTranscript, setChantTranscript] = useState('');
  const [chantScore, setChantScore] = useState<number | null>(null);
  const [chantError, setChantError] = useState<string | null>(null);
  
  // Branching State
  const [activeBranch, setActiveBranch] = useState<any>(null);
  
  // Study Room State
  const [studyRoomId, setStudyRoomId] = useState<string | null>(null);
  const [studyRoom, setStudyRoom] = useState<any>(null);
  const [showStudyRoomSidebar, setShowStudyRoomSidebar] = useState(false);
  const [chatMessages, setChatMessages] = useState<any[]>([]);
  const [chatInput, setChatInput] = useState('');
  
  // AI Tutor State
  const [showAiTutorSidebar, setShowAiTutorSidebar] = useState(false);
  const aiTutorSubject =
    mediaKind === 'EBOOK'
      ? 'e-book'
      : mediaKind === 'GAME'
        ? 'activity'
        : mediaKind === 'AUDIO'
          ? 'audio lesson'
          : 'video';
  const [aiChatMessages, setAiChatMessages] = useState<any[]>([
    { role: 'model', content: `Namaste! 🙏 I am Vyoma Guru, your AI Tutor for this specific ${aiTutorSubject}. I have full context of what you are currently studying.\n\nAsk me to explain concepts, translate terms, or elaborate on the content of this lesson!` }
  ]);
  const [aiChatInput, setAiChatInput] = useState('');
  const [isAiLoading, setIsAiLoading] = useState(false);
  const aiChatEndRef = useRef<HTMLDivElement>(null);
  const [isHost, setIsHost] = useState(false);
  const [currentUser, setCurrentUser] = useState<any>(null);
  const [flashcardStatus, setFlashcardStatus] = useState<string | null>(null);

  const finalNextUrl = nextEpisodeUrl ? (studyRoomId ? `${nextEpisodeUrl}&room=${studyRoomId}` : nextEpisodeUrl) : undefined;

  // Custom Controls State
  const [showControls, setShowControls] = useState(true);
  const [duration, setDuration] = useState(0);
  // Buffering spinner and playback error overlay (FR-065 / FR-066); bump reloadKey to reattach the source
  const [isBuffering, setIsBuffering] = useState(false);
  const [playbackError, setPlaybackError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const loadStartedAtRef = useRef<number | null>(null);
  const [playbackRate, setPlaybackRate] = useState(1);
  
  // UI state for menus
  const [showSpeedMenu, setShowSpeedMenu] = useState(false);
  const [isLightsOut, setIsLightsOut] = useState(false);
  const [showQualityMenu, setShowQualityMenu] = useState(false);
  const [audioMode, setAudioMode] = useState(false);
  const [subtitlesEnabled, setSubtitlesEnabled] = useState(false);
  const isAudio = audioMode || isAudioFormat;

  // Scroll only inside the AI Tutor container (never scroll the outer page)
  useEffect(() => {
    const endEl = aiChatEndRef.current;
    const container = endEl?.parentElement;
    if (container) {
      container.scrollTo({ top: container.scrollHeight, behavior: 'smooth' });
    }
  }, [aiChatMessages, isAiLoading, showAiTutorSidebar]);

  const [localTime, setLocalTime] = useState<number>(0);
  const currentPosition = isNonNativeVideo && !isAudioFormat ? localTime : (videoRef.current?.currentTime || 0);
  heartbeatUsesLocalTimeRef.current = isNonNativeVideo && !isAudioFormat;
  
  const controlsTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  // HLS Adaptive State
  const hlsRef = useRef<Hls | null>(null);
  const [qualityLevels, setQualityLevels] = useState<{ index: number; height: number; bitrate: number }[]>([]);
  const [currentQuality, setCurrentQuality] = useState<number>(-1);
  const [activeResolution, setActiveResolution] = useState<string>('');

  // Auto-play State
  const [showCountdown, setShowCountdown] = useState(false);
  const [count, setCount] = useState(6);
  const timerRef = useRef<NodeJS.Timeout | null>(null);

  // Progress State
  const [hasSetInitialPosition, setHasSetInitialPosition] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const lastUpdateRef = useRef<number>(0);

  // Time spent (profile "Total Time Spent"): counts real seconds while this lesson plays or is being
  // read and the page is visible. It used to be derived from position jumps of 10s past the last
  // report, so resuming, seeking back or a new episode often added nothing (iPhone QA saw 0 sec).
  useEffect(() => {
    if (!isPlaying || !episodeId) return;
    let pending = 0;
    const flush = (preferBeacon = false) => {
      const seconds = Math.min(60, Math.floor(pending));
      pending = 0;
      if (seconds < 1) return;
      const payload = JSON.stringify({ seconds });
      if (preferBeacon && typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function') {
        const sent = navigator.sendBeacon('/api/telemetry', new Blob([payload], { type: 'application/json' }));
        if (sent) return;
      }
      fetch('/api/telemetry', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: payload,
        keepalive: true,
        credentials: 'same-origin',
      }).catch(() => {});
    };
    const tick = setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      pending += 1;
      if (pending >= 5) flush();
    }, 1000);
    const onHide = () => { if (document.visibilityState === 'hidden') flush(true); };
    const onPageHide = () => flush(true);
    document.addEventListener('visibilitychange', onHide);
    window.addEventListener('pagehide', onPageHide);
    return () => {
      clearInterval(tick);
      document.removeEventListener('visibilitychange', onHide);
      window.removeEventListener('pagehide', onPageHide);
      flush(true); // paused, next episode, or left the page
    };
  }, [isPlaying, episodeId]);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const handleFullscreenChange = () => {
      setIsFullscreen(!!document.fullscreenElement);
    };
    document.addEventListener('fullscreenchange', handleFullscreenChange);
    setIsFullscreen(!!document.fullscreenElement);
    return () => {
      document.removeEventListener('fullscreenchange', handleFullscreenChange);
    };
  }, []);

  const [copiedTimeToast, setCopiedTimeToast] = useState<string | null>(null);

  const copyLinkAtCurrentTime = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (typeof window === 'undefined') return;
    const currentSecs = Math.floor(videoRef.current?.currentTime || localTime || 0);
    const urlObj = new URL(window.location.href);
    urlObj.searchParams.set('t', String(currentSecs));
    navigator.clipboard.writeText(urlObj.toString());
    const formatted = formatTimestamp(currentSecs);
    setCopiedTimeToast(`Link copied at ${formatted}!`);
    setTimeout(() => setCopiedTimeToast(null), 3000);
  };

  // External YouTube-style seek listener (triggers from descriptions, chapters panel, notes)
  useEffect(() => {
    const handleCustomSeek = (e: any) => {
      const time = e.detail?.time;
      if (typeof time !== 'number' || isNaN(time)) return;

      if (isNonNativeVideo && !isAudioFormat) {
        setLocalTime(time);
        updateTime(time);
        navigateIframeToTime(time);
      } else if (videoRef.current) {
        videoRef.current.currentTime = time;
        updateTime(time);
        if (e.detail?.play !== false) {
          videoRef.current.play().catch(() => {});
          setPlaying(true);
        }
      }
    };

    window.addEventListener('vyoma:seek' as any, handleCustomSeek);
    return () => {
      window.removeEventListener('vyoma:seek' as any, handleCustomSeek);
    };
  }, [isNonNativeVideo, isAudioFormat]);

  // Format time (seconds to MM:SS)
  const formatTime = (seconds: number) => {
    if (isNaN(seconds)) return "00:00";
    const m = Math.floor(seconds / 60);
    const s = Math.floor(seconds % 60);
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  // Mouse move idle detection for controls
  const handleMouseMove = () => {
    setShowControls(true);
    if (controlsTimeoutRef.current) clearTimeout(controlsTimeoutRef.current);
    controlsTimeoutRef.current = setTimeout(() => {
      if (isPlaying && !showQualityMenu) setShowControls(false);
    }, 3000);
  };

  const skip = (seconds: number) => {
    if (isNonNativeVideo && !isAudioFormat) {
      setLocalTime(prev => {
        const next = Math.max(0, Math.min(duration, prev + seconds));
        updateTime(next);
        return next;
      });
    } else if (videoRef.current) {
      videoRef.current.currentTime += seconds;
      updateTime(videoRef.current.currentTime);
    }
  };

  const handleSpeedChange = (s: number) => {
    if (videoRef.current) {
      videoRef.current.playbackRate = s;
    }
    setPlaybackRate(s);
  };

  // Sync volume, mute, and play/pause state to same-origin iframe elements (Dual Control Sync)
  const syncIframeMedia = () => {
    if (!isHtml || !iframeRef.current) return;
    try {
      const iframe = iframeRef.current;
      const iframeDoc = iframe.contentDocument || iframe.contentWindow?.document;
      if (!iframeDoc) return;

      const audios = iframeDoc.querySelectorAll('audio');
      const videos = iframeDoc.querySelectorAll('video');
      const mediaElements = [...Array.from(audios), ...Array.from(videos)];

      mediaElements.forEach((media: any) => {
        media.volume = volume;
        media.muted = isMuted;

        if (isPlaying) {
          if (media.__wasPlaying) {
            media.play().catch(() => {});
            delete media.__wasPlaying;
          }
        } else {
          if (!media.paused) {
            media.__wasPlaying = true;
            media.pause();
          }
        }
      });
    } catch (e) {
      // Cross-origin iframe, ignore gracefully
    }
  };

  // Sync state changes to iframe
  useEffect(() => {
    syncIframeMedia();
  }, [isPlaying, volume, isMuted, isHtml]);

  // Attach event propagation when same-origin iframe loads
  const handleIframeLoad = () => {
    if (!isHtml || !iframeRef.current) return;
    try {
      const iframe = iframeRef.current;
      const iframeDoc = iframe.contentDocument || iframe.contentWindow?.document;
      if (!iframeDoc) return;

      const resetTimer = () => {
        handleMouseMove();
      };

      iframeDoc.addEventListener('mousemove', resetTimer);
      iframeDoc.addEventListener('click', resetTimer);
      iframeDoc.addEventListener('keydown', resetTimer);

      // Perform initial media synchronization
      syncIframeMedia();
    } catch (e) {
      console.error("Iframe event delegation blocked (cross-origin):", e);
    }
  };

  // Core Media Initialization
  // Global heartbeat telemetry to ensure CohortIndicator always tracks presence accurately 
  // (especially important for non-native HTML study rooms where video time doesn't update)
  useEffect(() => {
    if (!episodeId) return;
    const interval = setInterval(() => {
      // localTime only advances for non-native (iframe/embed) players; native <video> keeps the real
      // position on the element. Sending localTime for native video used to overwrite progress with 0.
      if (isMinimizedRef.current) return; // the mini player owns progress while minimized
      const position = heartbeatUsesLocalTimeRef.current
        ? localTimeRef.current
        : (videoRef.current?.currentTime || 0);
      if (!position || position <= 0) return; // unknown position: don't clobber saved progress
      fetch('/api/progress', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ 
          episodeId, 
          position: Math.floor(position)
          // Do not send completed: false in heartbeat so completed lessons are never demoted (Bug #41 fix)
        }),
        keepalive: true
      }).catch(() => {});
    }, 15000); // Ping every 15 seconds to keep "updatedAt" fresh in the DB
    return () => clearInterval(interval);
  }, [episodeId]);

  useEffect(() => {
    // Only video/audio go to the floating mini player; e-books, PDFs and games can't play there
    if (episodeId && courseId && !isHtml && !isPdf) {
      playEpisode(episodeId, courseId, cleanUrl, resumePosition || 0, poster);
    }
    
    let finalUrl = cleanUrl;
    if (cleanUrl.startsWith('https://d3a8qbwm8iliew.cloudfront.net/')) {
      finalUrl = cleanUrl.replace('https://d3a8qbwm8iliew.cloudfront.net/', '/video-proxy/');
    }

    // Interactive content (games, eBooks, PDFs, embeds) is never completed by a timer: the learner
    // presses "Mark as completed" once the minimum time has passed (see the effect further down).
    if (isNonNativeVideo) return;

    // While the global mini player is still showing, videoRef points at the mini player's
    // <video> and this component renders only a placeholder. Wait until it un-minimizes
    // (this effect re-runs on isMinimized) so the source is attached to our own <video>.
    if (isMinimized) return;

    const video = videoRef.current;
    if (!video) return;

    setPlaybackError(null);
    setIsBuffering(false);
    loadStartedAtRef.current = performance.now();

    const isHls = lowerUrl.includes('m3u8') || lowerUrl.includes('mpegurl');

    if (!isAudioFormat && isHls) {
      if (Hls.isSupported()) {
        const hls = new Hls({ capLevelToPlayerSize: true, autoStartLoad: true });
        hlsRef.current = hls;
        
        hls.loadSource(finalUrl);
        hls.attachMedia(video);

        hls.on(Hls.Events.MANIFEST_PARSED, () => {
          const levels = hls.levels.map((level, idx) => ({
            index: idx, height: level.height, bitrate: level.bitrate
          }));
          setQualityLevels(levels);
        });

        hls.on(Hls.Events.LEVEL_SWITCHED, (event, data) => {
          const activeLevel = hls.levels[data.level];
          if (activeLevel) setActiveResolution(`${activeLevel.height}p`);
        });

        // Recover from fatal network/media errors a couple of times, then tell the user
        let recoveries = 0;
        hls.on(Hls.Events.ERROR, (_event, data) => {
          if (!data.fatal) return;
          const status = (data as any).response?.code as number | undefined;
          if (status === 401 || status === 403) {
            setPlaybackError(playbackErrorMessage('denied'));
          } else if (data.type === Hls.ErrorTypes.NETWORK_ERROR && recoveries < 2) {
            recoveries++;
            hls.startLoad();
            return;
          } else if (data.type === Hls.ErrorTypes.MEDIA_ERROR && recoveries < 2) {
            recoveries++;
            hls.recoverMediaError();
            return;
          } else {
            setPlaybackError(playbackErrorMessage(data.type === Hls.ErrorTypes.NETWORK_ERROR ? 'network' : 'unknown'));
          }
          setIsBuffering(false);
          sendPlaybackEvent('PLAYBACK_ERROR', episodeId, { source: 'hls', type: data.type, details: data.details, status });
          hls.destroy();
          hlsRef.current = null;
        });
      } else if (video.canPlayType('application/vnd.apple.mpegurl')) {
        video.src = finalUrl;
      }
    } else {
      video.src = finalUrl;
    }

    if (resumePlayingRef.current) {
      resumePlayingRef.current = false;
      video.play().catch(() => setPlaying(false));
    }

    return () => {
      if (hlsRef.current) {
        hlsRef.current.destroy();
        hlsRef.current = null;
      }
    };
  }, [episodeId, courseId, cleanUrl, isMinimized, reloadKey]);

  // Load subtitles and parse WebVTT
  useEffect(() => {
    if (!subtitleUrl) return;
    
    fetch(subtitleUrl)
      .then(res => res.text())
      .then(text => {
        const parsed = parseVtt(text);
        setSubtitles(parsed);
      })
      .catch(err => console.error("Error fetching subtitles:", err));
  }, [subtitleUrl]);

  // Retrieve current user and check URL query parameters for Study Room ID
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const room = params.get('room');
    if (room) {
      setStudyRoomId(room);
      setShowStudyRoomSidebar(true);
    }

    // Support YouTube-style deep link timestamp: ?t=120 or ?t=2m00s
    const tParam = params.get('t');
    if (tParam) {
      const parsedSeconds = parseTimestamp(tParam);
      if (parsedSeconds && parsedSeconds > 0) {
        setTimeout(() => {
          if (videoRef.current) {
            videoRef.current.currentTime = parsedSeconds;
            updateTime(parsedSeconds);
            videoRef.current.play().catch(() => {});
            setPlaying(true);
          } else {
            setLocalTime(parsedSeconds);
            updateTime(parsedSeconds);
          }
        }, 600);
      }
    }
    
    getClientUser()
      .then(user => {
        if (user) {
          setCurrentUser(user);
        } else {
          // Fallback guest user to allow anonymous co-watching
          setCurrentUser({
            id: 'guest-' + Math.random().toString(36).substring(2, 9),
            name: 'Guest_' + Math.floor(1000 + Math.random() * 9000),
            email: 'guest@vyoma-ott.org',
            plan: 'FREE'
          });
        }
      })
      .catch(e => console.error("Error fetching client user details", e));
  }, []);

  // Poll Study Room state and synchronize playhead / playback status
  const isPlayingRef = useRef(isPlaying);
  const localTimeRef = useRef(localTime);
  
  useEffect(() => {
    isPlayingRef.current = isPlaying;
  }, [isPlaying]);

  useEffect(() => {
    localTimeRef.current = localTime;
  }, [localTime]);

  // Scroll only inside the Study Room chat box when opened or new messages arrive (never scroll the page)
  useEffect(() => {
    const justOpened = showStudyRoomSidebar && !prevSidebarOpenRef.current;
    const hasNewMessages = chatMessages.length > prevChatCountRef.current;
    prevSidebarOpenRef.current = showStudyRoomSidebar;
    prevChatCountRef.current = chatMessages.length;

    if (showStudyRoomSidebar && (justOpened || hasNewMessages) && chatScrollContainerRef.current) {
      const box = chatScrollContainerRef.current;
      box.scrollTo({ top: box.scrollHeight, behavior: justOpened ? 'auto' : 'smooth' });
    }
  }, [chatMessages.length, showStudyRoomSidebar]);

  useEffect(() => {
    if (!studyRoomId || !currentUser) return;

    const interval = setInterval(async () => {
      try {
        const room = await pollStudyRoom(studyRoomId);
        if (!room) return;

        setStudyRoom(room);
        setChatMessages(room.messages || []);

        const isUserHost = currentUser.id === room.hostId;
        setIsHost(isUserHost);

        if (isUserHost) {
          const pos = isNonNativeVideo && !isAudioFormat 
            ? localTimeRef.current 
            : (videoRef.current?.currentTime || 0);
          await updateStudyRoomState(studyRoomId, isPlayingRef.current, pos, episodeId || "none");
        } else {
          // If the host is on a different episode, redirect the participant
          const currentEp = episodeId || "none";
          const hostEp = room.episodeId || "none";
          if (hostEp !== currentEp) {
            const destUrl = hostEp === "none"
              ? `/watch/${courseId}?room=${studyRoomId}`
              : `/watch/${courseId}?ep=${hostEp}&room=${studyRoomId}`;
            window.location.href = destUrl;
            return;
          }

          if (isNonNativeVideo && !isAudioFormat) {
            if (Math.abs(localTimeRef.current - room.position) > 4) {
              setLocalTime(room.position);
            }
            if (room.isPlaying !== isPlayingRef.current) {
              setPlaying(room.isPlaying);
            }
          } else if (videoRef.current) {
            const timeDiff = Math.abs(videoRef.current.currentTime - room.position);
            if (timeDiff > 4) {
              videoRef.current.currentTime = room.position;
            }
            if (room.isPlaying && videoRef.current.paused) {
              videoRef.current.play().catch(() => {});
              setPlaying(true);
            } else if (!room.isPlaying && !videoRef.current.paused) {
              videoRef.current.pause();
              setPlaying(false);
            }
          }
        }
      } catch (e) {
        console.error("Study Room polling error:", e);
      }
    }, 2000);

    return () => clearInterval(interval);
  }, [studyRoomId, currentUser, episodeId, courseId]);

  // "Mark as completed" for interactive content. The server decides when it is allowed (minimum time
  // since the item was first opened) and tells us how long is left.
  const [interactiveDone, setInteractiveDone] = useState(false);
  const [completeReadyAt, setCompleteReadyAt] = useState<number | null>(null);
  const [markingComplete, setMarkingComplete] = useState(false);
  const [, setCompletionTick] = useState(0);

  const applyCompletionState = (d: any) => {
    if (!d || d.success !== true) return;
    if (d.isCompleted) setInteractiveDone(true);
    // Checkpoint packages complete through their checkpoints, so no "Mark as completed" countdown
    else if (!d.checkpoints && typeof d.waitSeconds === 'number') setCompleteReadyAt(Date.now() + d.waitSeconds * 1000);
  };

  useEffect(() => {
    setInteractiveDone(false);
    setCompleteReadyAt(null);
    if (!isNonNativeVideo || !episodeId) return;
    let cancelled = false;
    fetch('/api/progress', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ episodeId, opened: true })
    })
      .then(r => r.json())
      .then(d => { if (!cancelled) applyCompletionState(d); })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [episodeId, isNonNativeVideo]);

  // Re-render once a second while the "Mark as completed" countdown runs
  useEffect(() => {
    if (!completeReadyAt || interactiveDone) return;
    const t = setInterval(() => {
      setCompletionTick(n => n + 1);
      if (Date.now() >= completeReadyAt) clearInterval(t);
    }, 1000);
    return () => clearInterval(t);
  }, [completeReadyAt, interactiveDone]);

  // Checkpoints reported by the bridge script inside eBook/game packages (public/vyoma-progress.js).
  // When a package reports, its checkpoints decide completion instead of "Mark as completed".
  const [checkpointStatus, setCheckpointStatus] = useState<any>(null);
  const checkpointBusyRef = useRef(false);

  useEffect(() => {
    setCheckpointStatus(null);
    if (!isHtml || !episodeId) return;
    const onMessage = (e: MessageEvent) => {
      const data: any = e.data;
      if (!data || data.source !== 'vyoma-progress' || data.v !== 1) return;
      if (!iframeRef.current || e.source !== iframeRef.current.contentWindow) return;
      if (checkpointBusyRef.current) return; // one request at a time; the bridge repeats every 10 s
      checkpointBusyRef.current = true;
      const { source: _source, v: _v, ...report } = data;
      fetch('/api/checkpoints', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...report, episodeId })
      })
        .then(r => r.json())
        .then(d => {
          if (!d?.success || !d.tracked) return;
          setCheckpointStatus(d);
          if (d.isCompleted) {
            setInteractiveDone(prev => {
              if (!prev) router.refresh();
              return true;
            });
          }
        })
        .catch(() => {})
        .finally(() => { checkpointBusyRef.current = false; });
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [episodeId, isHtml]);

  const completeWaitSeconds = completeReadyAt ? Math.max(0, Math.ceil((completeReadyAt - Date.now()) / 1000)) : 0;

  const markInteractiveComplete = async () => {
    if (!episodeId || markingComplete) return;
    setMarkingComplete(true);
    try {
      const res = await fetch('/api/progress', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ episodeId, completed: true, markComplete: true })
      });
      const d = await res.json();
      applyCompletionState(d);
      if (d?.success && d.isCompleted) router.refresh();
    } catch {
      showVyomaAlert('Could not save. Please check your connection and try again.');
    } finally {
      setMarkingComplete(false);
    }
  };

  // Set default simulated duration for non-native files
  useEffect(() => {
    if (isNonNativeVideo && !isAudioFormat) {
      setDuration(600); // 10 minutes simulated
    }
  }, [isNonNativeVideo, isAudioFormat]);

  // Simulated Timer for Non-Native Formats (PDF, HTML, Embeds)
  useEffect(() => {
    if (!isNonNativeVideo || isAudioFormat) return;

    let timer: NodeJS.Timeout | null = null;
    if (isPlaying) {
      timer = setInterval(() => {
        setLocalTime(prev => {
          const next = prev + 1 * playbackRate;
          if (next >= duration) {
            if (timer) clearInterval(timer);
            handleEnded();
            return duration;
          }
          return next;
        });
      }, 1000);
    }

    return () => {
      if (timer) clearInterval(timer);
    };
  }, [isPlaying, isNonNativeVideo, isAudioFormat, duration, playbackRate]);

  // Handle markers & progress updates for Non-Native Formats
  useEffect(() => {
    if (!isNonNativeVideo || isAudioFormat) return;
    const current = Math.floor(localTime);
    updateTime(localTime);

    // Initial Position Resume
    if (!hasSetInitialPosition && resumePosition && resumePosition > 0) {
      setLocalTime(resumePosition);
      setHasSetInitialPosition(true);
    } else if (!hasSetInitialPosition && current > 2) {
      setHasSetInitialPosition(true);
    }

    // Telemetry Sync every 10 seconds (position only, for resume: the simulated clock never completes)
    if (episodeId && current > 0 && current - lastUpdateRef.current >= 10) {
      lastUpdateRef.current = current;

      fetch('/api/progress', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          episodeId: episodeId,
          position: current
        }),
        keepalive: true
      }).catch(err => console.error("Progress save error", err));

    }

    // Interactive Marker Polling
    if (current !== lastProcessedTime) {
      setLastProcessedTime(current);
      
      const marker = markers.find(m => Math.floor(m.timestamp) === current);
      if (marker) {
        if (marker.type === 'QUIZ_PROMPT') {
          setPlaying(false);
          setActiveQuiz(parsePayload(marker.payload));
        } else if (marker.type === 'CHANT_PROMPT') {
          setPlaying(false);
          setActiveChant(parsePayload(marker.payload));
        } else if (marker.type === 'BRANCH_PROMPT') {
          setPlaying(false);
          setActiveBranch(parsePayload(marker.payload));
        }
      }
    }
  }, [localTime, isNonNativeVideo, isAudioFormat, duration, episodeId, resumePosition, markers, lastProcessedTime, hasSetInitialPosition]);

  // Handle X-Ray glossary for Non-Native Formats on pause
  useEffect(() => {
    if (!isNonNativeVideo || isAudioFormat) return;
    
    if (!isPlaying) {
      const current = Math.floor(localTime);
      const marker = markers.find(m => m.type === 'XRAY_GLOSSARY' && Math.abs(m.timestamp - current) < 30);
      if (marker) {
        setActiveXray(JSON.parse(marker.payload));
      }
    } else {
      setActiveXray(null);
    }
  }, [isPlaying, isNonNativeVideo, isAudioFormat, localTime, markers]);

  // In-Video Search matching effect
  useEffect(() => {
    if (!searchQuery.trim()) {
      setSearchResults([]);
      return;
    }
    const query = searchQuery.toLowerCase();
    const results: { timestamp: number; text: string; type: 'subtitle' | 'chapter' }[] = [];

    // 1. Search chapters
    markers.filter(m => m.type === 'CHAPTER').forEach(m => {
      const chapterData = parsePayload(m.payload);
      const title = typeof chapterData === 'object' ? chapterData.title : chapterData;
      if (title && String(title).toLowerCase().includes(query)) {
        results.push({
          timestamp: m.timestamp,
          text: `Chapter: ${title}`,
          type: 'chapter'
        });
      }
    });

    // 2. Search subtitles
    subtitles.forEach(cue => {
      if (cue.text.toLowerCase().includes(query)) {
        results.push({
          timestamp: cue.startTime,
          text: cue.text,
          type: 'subtitle'
        });
      }
    });

    setSearchResults(results.slice(0, 30));
  }, [searchQuery, subtitles, markers]);

  // Flashcard Deck addition from X-Ray Glossary
  const handleAddToFlashcard = async () => {
    if (!activeXray) return;
    setFlashcardStatus("Adding...");
    try {
      const res = await addFlashcard(activeXray.title, activeXray.description);
      if (res.success) {
        setFlashcardStatus(res.message);
      } else {
        setFlashcardStatus("Failed to add.");
      }
    } catch (err: any) {
      setFlashcardStatus(err.message || "Error adding flashcard");
    }
    setTimeout(() => setFlashcardStatus(null), 3000);
  };

  // AI Chant Recording with Web Speech API
  const startChantRecording = () => {
    const SpeechRecognition = typeof window !== 'undefined'
      ? ((window as any).SpeechRecognition || (window as any).webkitSpeechRecognition)
      : null;

    if (!SpeechRecognition) {
      // Fallback simulating speech recognition (helpful for unsupported environments or server rendering)
      setChantStatus('listening');
      setChantTranscript('');
      setChantError("Speech recognition not supported in this browser. Fallback simulator active.");
      
      setTimeout(() => {
        const targetStr = activeChant?.transliteration || activeChant?.text || "";
        setChantTranscript(targetStr);
        const score = calculateSimilarity(targetStr, targetStr);
        setChantScore(score);
        setChantStatus('idle');
      }, 2000);
      return;
    }

    try {
      const recognition = new SpeechRecognition();
      recognition.continuous = false;
      recognition.interimResults = false;
      recognition.lang = 'sa-IN';

      recognition.onstart = () => {
        setChantStatus('listening');
        setChantTranscript('');
        setChantScore(null);
        setChantError(null);
      };

      recognition.onerror = (event: any) => {
        console.error("Speech recognition error", event);
        setChantError(event.error || "Speech recognition error");
        setChantStatus('idle');
      };

      recognition.onend = () => {
        setChantStatus('idle');
      };

      recognition.onresult = (event: any) => {
        const resultText = event.results[0][0].transcript;
        setChantTranscript(resultText);
        const target = activeChant?.transliteration || activeChant?.text || "";
        const score = calculateSimilarity(resultText, target);
        setChantScore(score);
      };

      recognition.start();
    } catch (e: any) {
      setChantError("Microphone access failed.");
      setChantStatus('idle');
    }
  };

  // Ambilight Engine (Only active for standard video)
  useEffect(() => {
    let animationFrameId: number;
    let lastDrawTime = 0;

    const drawCanvas = (time: number) => {
      if (time - lastDrawTime > 60) {
        if (videoRef.current && canvasRef.current && isPlaying && !isMinimized && !isAudio && !isNonNativeVideo) {
          const video = videoRef.current;
          const canvas = canvasRef.current;
          if (video.videoWidth > 0 && video.videoHeight > 0) {
            canvas.width = video.videoWidth;
            canvas.height = video.videoHeight;
            const ctx = canvas.getContext('2d');
            if (ctx) {
              ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
            }
          }
        }
        lastDrawTime = time;
      }
      animationFrameId = requestAnimationFrame(drawCanvas);
    };

    if (isPlaying && !isMinimized && !isAudio && !isNonNativeVideo) {
      animationFrameId = requestAnimationFrame(drawCanvas);
    }

    return () => cancelAnimationFrame(animationFrameId);
  }, [isPlaying, isMinimized, videoRef, isAudio, isNonNativeVideo]);

  const handleTimeUpdate = (e: any) => {
    const current = Math.floor(e.target.currentTime);
    updateTime(e.target.currentTime);
    
    // Initial Position Resume
    if (!hasSetInitialPosition && resumePosition && resumePosition > 0 && e.target.duration > 0) {
      if (Math.abs(current - resumePosition) > 2 && current < 5) {
        e.target.currentTime = resumePosition;
        setHasSetInitialPosition(true);
      }
    } else if (!hasSetInitialPosition && current > 2) {
      setHasSetInitialPosition(true);
    }

    // Telemetry Sync every 10 seconds
    if (episodeId && current > 0 && current - lastUpdateRef.current >= 10) {
      lastUpdateRef.current = current;
      // Media time, so it already includes the playback speed (1x, 1.25x, 2x...). The server checks
      // the position against the real length and the real time since the episode was opened.
      const mediaDuration = e.target.duration;
      const knownDuration = Number.isFinite(mediaDuration) && mediaDuration > 0 ? mediaDuration : 0;
      const isComplete = knownDuration > 0 && current >= knownDuration * 0.95;

      fetch('/api/progress', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          episodeId: episodeId,
          position: current,
          duration: knownDuration || undefined,
          completed: isComplete
        }),
        keepalive: true
      }).catch(err => console.error("Progress save error", err));

    }

    // Interactive Marker Polling
    if (current !== lastProcessedTime) {
      setLastProcessedTime(current);
      
      const marker = markers.find(m => Math.floor(m.timestamp) === current);
      if (marker) {
        if (marker.type === 'QUIZ_PROMPT') {
          videoRef.current?.pause();
          setPlaying(false);
          setActiveQuiz(parsePayload(marker.payload));
        } else if (marker.type === 'CHANT_PROMPT') {
          videoRef.current?.pause();
          setPlaying(false);
          setActiveChant(parsePayload(marker.payload));
        } else if (marker.type === 'BRANCH_PROMPT') {
          videoRef.current?.pause();
          setPlaying(false);
          setActiveBranch(parsePayload(marker.payload));
        }
      }
    }
  };

  const handleLoadedMetadata = () => {
    if (videoRef.current) {
      setDuration(videoRef.current.duration);
      videoRef.current.volume = volume;
      videoRef.current.muted = isMuted || volume === 0;
    }
  };

  const handleEnded = () => {
    setPlaying(false);
    // Interactive content reaches here when its simulated clock runs out; that is not completion.
    if (episodeId && !isNonNativeVideo) {
      const mediaDuration = videoRef.current?.duration;
      const endPosition = mediaDuration && Number.isFinite(mediaDuration) ? mediaDuration : duration;
      if (endPosition > 0) {
        fetch('/api/progress', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ episodeId, position: Math.floor(endPosition), duration: endPosition, completed: true }),
          keepalive: true
        }).catch(() => {});
      }
    }

    if (finalNextUrl) {
      setShowCountdown(true);
      setCount(5);
      timerRef.current = setInterval(() => {
        setCount(prev => {
          if (prev <= 1) {
            if (timerRef.current) clearInterval(timerRef.current);
            window.location.href = finalNextUrl;
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
    }
  };

  const handlePause = () => {
    setPlaying(false);
    if (!videoRef.current) return;
    
    const current = Math.floor(videoRef.current.currentTime);
    const marker = markers.find(m => m.type === 'XRAY_GLOSSARY' && Math.abs(m.timestamp - current) < 30);
    if (marker) {
      setActiveXray(JSON.parse(marker.payload));
    }
  };

  const handlePlay = () => {
    setPlaying(true);
    setActiveXray(null);
  };

  const closeQuiz = () => {
    setActiveQuiz(null);
    videoRef.current?.play();
    setPlaying(true);
  };

  const toggleMute = () => {
    const currentlyMuted = isMuted || volume === 0;
    const nextMuted = !currentlyMuted;
    setMuted(nextMuted);
    if (!nextMuted && volume === 0) {
      setVolume(1);
    }
  };

  const handleVolumeChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = parseFloat(e.target.value);
    setVolume(val);
    setMuted(val === 0);
  };

  const changeSpeed = () => {
    if (videoRef.current) {
      const rates = [0.5, 1, 1.25, 1.5, 2];
      const nextIdx = (rates.indexOf(playbackRate) + 1) % rates.length;
      const nextRate = rates[nextIdx];
      videoRef.current.playbackRate = nextRate;
      setPlaybackRate(nextRate);
    }
  };

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      playerContainerRef.current?.requestFullscreen().catch(err => console.error(err));
    } else {
      document.exitFullscreen();
    }
  };

  const handleSeek = (e: React.ChangeEvent<HTMLInputElement>) => {
    const time = parseFloat(e.target.value);
    if (isNonNativeVideo && !isAudioFormat) {
      setLocalTime(time);
      updateTime(time);
      navigateIframeToTime(time);
    } else if (videoRef.current) {
      videoRef.current.currentTime = time;
      updateTime(time);
    }
  };

  const changeQuality = (levelIndex: number) => {
    setCurrentQuality(levelIndex);
    if (hlsRef.current) {
      hlsRef.current.currentLevel = levelIndex;
    }
    setShowQualityMenu(false);
  };

  // If this item is the one floating in the corner mini player (another item's mini player
  // must not replace this page's own player)
  if (isMinimized && globalEpisodeId === episodeId && !isHtml && !isPdf) {
    return (
      <div style={{ padding: '40px', background: 'rgba(255,255,255,0.02)', borderRadius: '16px', border: '1px dashed rgba(255,255,255,0.2)', textAlign: 'center' }}>
        <h3 style={{ color: '#aaa', margin: 0 }}>Playing in Picture-in-Picture mode</h3>
        <p style={{ fontSize: '0.8rem', color: '#666', marginTop: '10px' }}>The video is currently floating in the corner of your screen.</p>
      </div>
    );
  }

  // Non-Native early return removed to allow full player control overlays to render

  return (
    <>
      {isLightsOut && (
        <div 
          onClick={() => setIsLightsOut(false)}
          style={{
            position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
            background: 'rgba(0,0,0,0.95)', zIndex: 9998, cursor: 'pointer',
            transition: 'opacity 0.5s ease', backdropFilter: 'blur(10px)'
          }}
        />
      )}
      <div 
        ref={playerContainerRef}
        className="cinematic-player-shell"
        onMouseMove={handleMouseMove}
        onMouseLeave={() => isPlaying && setShowControls(false)}
        style={{ 
          position: 'relative', 
          width: '100%', 
          maxWidth: '100%',
          minWidth: 0,
          aspectRatio: '16/9', 
          borderRadius: '12px', 
          overflow: 'hidden', 
          background: '#000',
          display: 'flex',
          flexDirection: 'row',
          zIndex: isLightsOut ? 9999 : 1,
          boxShadow: isLightsOut ? '0 0 100px rgba(0,0,0,1)' : 'none',
          transition: 'z-index 0.5s, box-shadow 0.5s'
        }}
      >
      {/* 1. Main Video & Overlays Area */}
      <div className="cinematic-player-stage" style={{ position: 'relative', flex: '1 1 0%', minWidth: 0, height: '100%', overflow: 'hidden', display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
        
        {/* Background Canvas for Ambilight */}
        {!isAudio && (
          <canvas 
            ref={canvasRef} 
            style={{
              position: 'absolute',
              top: '-10%', left: '-10%',
              width: '120%', height: '120%',
              filter: 'blur(60px) saturate(200%) brightness(0.8)',
              opacity: isPlaying ? 1 : 0.5,
              transition: 'opacity 0.5s',
              zIndex: 0,
              pointerEvents: 'none'
            }}
          />
        )}

        {/* Audio Mode Poster Fallback & CD Animation */}
        {isAudio && (
           <div style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, zIndex: 1, background: `url(${poster || '/default-poster.jpg'}) center/cover no-repeat` }}>
              <div style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, background: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(10px)' }} />
              
              {/* Spinning Vinyl Record */}
              <div style={{ position: 'absolute', top: '50%', left: '50%', transform: 'translate(-50%, -50%)', display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                 <div style={{
                   width: '180px', height: '180px',
                   borderRadius: '50%',
                   background: '#111',
                   border: '8px solid #222',
                   boxShadow: '0 0 40px rgba(0,0,0,0.8), inset 0 0 20px #000',
                   display: 'flex', alignItems: 'center', justifyContent: 'center',
                   animationName: 'spinVinyl',
                   animationDuration: '3s',
                   animationTimingFunction: 'linear',
                   animationIterationCount: 'infinite',
                   animationPlayState: isPlaying ? 'running' : 'paused',
                   position: 'relative'
                 }}>
                    {/* CD Grooves */}
                    <div style={{ position: 'absolute', width: '140px', height: '140px', borderRadius: '50%', border: '1px solid rgba(255,255,255,0.05)' }} />
                    <div style={{ position: 'absolute', width: '100px', height: '100px', borderRadius: '50%', border: '1px solid rgba(255,255,255,0.05)' }} />
                    
                    {/* CD Center Label */}
                    <div style={{
                       width: '60px', height: '60px', borderRadius: '50%',
                       background: `url(${poster || '/default-poster.jpg'}) center/cover`,
                       border: '2px solid #f26422',
                       display: 'flex', alignItems: 'center', justifyContent: 'center'
                    }}>
                       <div style={{ width: '12px', height: '12px', borderRadius: '50%', background: '#fff', boxShadow: 'inset 0 0 4px #000' }} />
                    </div>
                 </div>
                 
                 <h3 style={{ color: '#fff', margin: '20px 0 5px 0', fontSize: '1.2rem', fontWeight: 800, textShadow: '0 2px 10px rgba(0,0,0,0.8)' }}>
                   Audio Mode Active
                 </h3>
                 <p style={{ color: '#aaa', fontSize: '0.8rem', margin: 0 }}>Video is disabled to save bandwidth</p>
              </div>
           </div>
        )}
        
        {/* Primary Video Player / Embed Frame */}
        {isNonNativeVideo && !isAudioFormat ? (
          <div style={{
            position: 'relative',
            width: '100%',
            height: (isHtml || isPdf) && !docControlsMode ? 'calc(100% - 60px)' : '100%',
            zIndex: 1,
            boxShadow: '0 0 50px rgba(0,0,0,0.8)'
          }}>
            {isEmbedVideo ? (
              <iframe src={isYouTube ? getYouTubeEmbedUrl(cleanUrl) : getVimeoEmbedUrl(cleanUrl)} style={{ width: '100%', height: '100%', border: 'none' }} allow="autoplay; fullscreen" allowFullScreen />
            ) : isPdf ? (
              <iframe src={iframeUrl} style={{ width: '100%', height: '100%', border: 'none' }} allow="fullscreen *" allowFullScreen />
            ) : isHtml ? (
              <iframe 
                ref={iframeRef}
                src={iframeUrl} 
                onLoad={handleIframeLoad}
                // The book's / game's own full-screen button needs this
                // "*": the book loads through /media and is redirected to the media domain, so the
                // permission must not be limited to this page's own address
                allow="fullscreen *; autoplay *"
                allowFullScreen
                style={{ width: '100%', height: '100%', border: 'none', background: '#fff' }} 
              />
            ) : null}
          </div>
        ) : (
          <video
            ref={videoRef}
            poster={isAudio ? undefined : poster}
            muted={isMuted || volume === 0}
            onTimeUpdate={handleTimeUpdate}
            onLoadedMetadata={handleLoadedMetadata}
            onVolumeChange={(e) => {
              const el = e.currentTarget;
              if (el.volume !== volume) setVolume(el.volume);
              if (el.muted !== isMuted) setMuted(el.muted);
            }}
            onPlay={handlePlay}
            onPause={handlePause}
            onEnded={handleEnded}
            onWaiting={() => setIsBuffering(true)}
            onStalled={() => setIsBuffering(true)}
            onCanPlay={() => setIsBuffering(false)}
            onPlaying={() => {
              setIsBuffering(false);
              // Time to first frame for this source (NFR-004), reported once per load
              if (loadStartedAtRef.current !== null) {
                const ttffMs = Math.round(performance.now() - loadStartedAtRef.current);
                loadStartedAtRef.current = null;
                sendPlaybackEvent('PLAYBACK_START', episodeId, { ttffMs, hls: Boolean(hlsRef.current) });
              }
            }}
            onError={(e) => {
              // hls.js reports its own errors above; this covers MP4/audio and native HLS (Safari)
              if (hlsRef.current) return;
              const code = (e.currentTarget as HTMLVideoElement).error?.code;
              const kind = code === 2 ? 'network' : code === 4 ? 'unsupported' : 'unknown';
              setIsBuffering(false);
              setPlaybackError(playbackErrorMessage(kind));
              sendPlaybackEvent('PLAYBACK_ERROR', episodeId, { source: 'video', code });
            }}
            onClick={() => setPlaying(!isPlaying)}
            style={{
              position: 'relative',
              width: '100%',
              height: '100%',
              // Always show the whole picture: when the Study Group panel opens the stage gets
              // narrower, and 'cover' cropped the sides of the video instead of shrinking it.
              objectFit: 'contain',
              zIndex: isAudio ? 0 : 1,
              boxShadow: '0 0 50px rgba(0,0,0,0.8)',
              cursor: 'pointer',
              opacity: isAudio ? 0 : 1
            }}
          >
            {subtitleUrl && subtitlesEnabled && (
              <track kind="subtitles" src={subtitleUrl} srcLang="en" label="English" default />
            )}
          </video>
        )}

        {/* Buffering spinner (FR-065) */}
        {!isNonNativeVideo && isBuffering && !playbackError && (
          <div role="status" aria-label="Loading video" style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 40, pointerEvents: 'none' }}>
            <div style={{ width: '56px', height: '56px', borderRadius: '50%', border: '4px solid rgba(255,255,255,0.25)', borderTopColor: '#f26422', animation: 'vyoma-player-spin 0.9s linear infinite' }} />
            <style>{'@keyframes vyoma-player-spin { to { transform: rotate(360deg); } }'}</style>
          </div>
        )}

        {/* Playback error (FR-066) */}
        {!isNonNativeVideo && playbackError && (
          <div role="alert" style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 120, background: 'rgba(0,0,0,0.82)', padding: '20px' }}>
            <div style={{ maxWidth: '460px', textAlign: 'center', color: '#fff' }}>
              <div style={{ fontSize: '2rem', marginBottom: '10px' }}>⚠️</div>
              <p style={{ margin: '0 0 18px', fontSize: '0.95rem', lineHeight: 1.5, color: '#ddd' }}>{playbackError}</p>
              <div style={{ display: 'flex', gap: '10px', justifyContent: 'center', flexWrap: 'wrap' }}>
                <button
                  onClick={() => { setPlaybackError(null); setReloadKey(k => k + 1); }}
                  style={{ background: '#f26422', color: '#fff', border: 'none', borderRadius: '8px', padding: '10px 18px', fontWeight: 700, cursor: 'pointer' }}
                >
                  Try again
                </button>
                <button
                  onClick={() => window.location.reload()}
                  style={{ background: 'transparent', color: '#fff', border: '1px solid #555', borderRadius: '8px', padding: '10px 18px', fontWeight: 700, cursor: 'pointer' }}
                >
                  Reload page
                </button>
              </div>
            </div>
          </div>
        )}

        {/* CUSTOM THEATER SHIELD (CONTROL OVERLAYS) */}
        {isHtml && docControlsMode && (
          <button
            onClick={() => setDocControlsMode(false)}
            style={{
              position: 'absolute',
              top: '20px',
              right: '20px',
              zIndex: 100,
              background: 'linear-gradient(135deg, #f26422 0%, #ff8c53 100%)',
              color: '#fff',
              border: 'none',
              borderRadius: '20px',
              padding: '8px 16px',
              fontSize: '0.8rem',
              fontWeight: 900,
              cursor: 'pointer',
              boxShadow: '0 4px 15px rgba(242,100,34,0.4)',
              pointerEvents: 'auto'
            }}
          >
            🖥️ Player controls
          </button>
        )}

        <div style={{
          position: (isHtml || isPdf) && !docControlsMode ? 'relative' : 'absolute',
          top: (isHtml || isPdf) && !docControlsMode ? undefined : 0,
          left: 0, right: 0,
          bottom: 0,
          minHeight: (isHtml || isPdf) && !docControlsMode ? '56px' : undefined,
          background: (isHtml || isPdf) && !docControlsMode 
            ? 'linear-gradient(to top, #0f172a 0%, #1e293b 100%)' 
            : showControls ? 'linear-gradient(to top, rgba(0,0,0,0.7) 0%, rgba(0,0,0,0.2) 20%, rgba(0,0,0,0) 40%, rgba(0,0,0,0.2) 85%, rgba(0,0,0,0.6) 100%)' : 'transparent',
          display: docControlsMode ? 'none' : 'flex',
          flexDirection: 'column',
          justifyContent: (isHtml || isPdf) && !docControlsMode ? 'center' : 'space-between',
          pointerEvents: (isHtml || isPdf) && !docControlsMode ? 'auto' : 'none',
          opacity: (isHtml || isPdf) && !docControlsMode ? 1 : (showControls ? 1 : 0),
          transition: 'opacity 0.3s ease',
          zIndex: 10
        }}>

          {/* Top Info Tray */}
          {!(isHtml || isPdf) && (
            <div style={{ padding: '20px 25px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', pointerEvents: showControls ? 'auto' : 'none', width: '100%' }}>
              <div>
                {isFullscreen && (
                  <div style={{ color: '#fff', textShadow: '0 2px 10px rgba(0,0,0,0.8)' }}>
                    <h3 style={{ fontSize: '1.3rem', fontWeight: 700, margin: 0 }}>Now Streaming</h3>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Middle Play Trigger (Visual Feedback) */}
          {!(isHtml || isPdf) && (
            <div 
              onClick={(e) => {
                e.stopPropagation();
                if (isHtml || isPdf) return;
                setPlaying(!isPlaying);
                if (isPlaying) videoRef.current?.pause();
                else videoRef.current?.play();
              }}
              style={{ 
                display: 'flex', 
                flex: 1, 
                alignItems: 'center', 
                justifyContent: 'center',
                cursor: (isHtml || isPdf) ? 'default' : 'pointer',
                pointerEvents: (isHtml || isPdf) ? 'none' : 'auto'
              }}
            >
              {!isPlaying && !(isHtml || isPdf) && (
                <div style={{
                  width: '80px',
                  height: '80px',
                  borderRadius: '50%',
                  background: 'rgba(0, 0, 0, 0.6)',
                  border: '2px solid rgba(255, 255, 255, 0.8)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  boxShadow: '0 8px 32px rgba(0,0,0,0.5)',
                  backdropFilter: 'blur(4px)',
                  transition: 'all 0.2s ease',
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.transform = 'scale(1.1)';
                  e.currentTarget.style.background = '#f26422';
                  e.currentTarget.style.borderColor = '#fff';
                  e.currentTarget.style.boxShadow = '0 0 20px rgba(242, 100, 34, 0.6)';
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.transform = 'scale(1)';
                  e.currentTarget.style.background = 'rgba(0, 0, 0, 0.6)';
                  e.currentTarget.style.borderColor = 'rgba(255, 255, 255, 0.8)';
                  e.currentTarget.style.boxShadow = '0 8px 32px rgba(0,0,0,0.5)';
                }}
                >
                  <svg width="36" height="36" viewBox="0 0 24 24" fill="currentColor" style={{ marginLeft: '4px', color: '#fff' }}>
                    <path d="M8 5v14l11-7z"/>
                  </svg>
                </div>
              )}
            </div>
          )}

          {/* Bottom Complex Console */}
          <div 
            className="player-console-bottom" 
            style={{ 
              padding: (isHtml || isPdf) ? '10px 25px' : '0 25px 25px 25px', 
              pointerEvents: (isHtml || isPdf) ? 'auto' : (showControls ? 'auto' : 'none'),
              width: '100%'
            }}
          >
            
            {/* Glowing Slider Track */}
            {!(isHtml || isPdf) && (
              <div style={{ position: 'relative', display: 'flex', alignItems: 'center', marginBottom: '15px', width: '100%' }}>
                <input 
                  type="range"
                  min={0}
                  max={duration || 100}
                  step={0.1}
                  value={currentPosition}
                  onChange={handleSeek}
                  style={{
                    width: '100%',
                    height: '6px',
                    borderRadius: '4px',
                    background: `linear-gradient(to right, var(--primary, #f26422) 0%, var(--primary, #f26422) ${(currentPosition / (duration || 100)) * 100}%, rgba(255,255,255,0.2) ${(currentPosition / (duration || 100)) * 100}%, rgba(255,255,255,0.2) 100%)`,
                    appearance: 'none',
                    cursor: 'pointer',
                    margin: 0,
                    outline: 'none',
                    zIndex: 10
                  }}
                />
                
                {/* Smart Chapter Ticks */}
                {duration > 0 && markers.filter(m => m.type === 'CHAPTER').map((m) => {
                  const leftPercent = (m.timestamp / duration) * 100;
                  return (
                    <div 
                      key={m.id}
                      style={{
                        position: 'absolute',
                        left: `${leftPercent}%`,
                        width: '10px',
                        height: '10px',
                        borderRadius: '50%',
                        background: '#fff',
                        border: '2px solid #f26422',
                        transform: 'translate(-50%, -2px)',
                        cursor: 'pointer',
                        zIndex: 15
                      }}
                      onClick={(e) => {
                        e.stopPropagation();
                        if (isNonNativeVideo && !isAudioFormat) {
                          setLocalTime(m.timestamp);
                          updateTime(m.timestamp);
                          navigateIframeToTime(m.timestamp);
                        } else if (videoRef.current) {
                          videoRef.current.currentTime = m.timestamp;
                          updateTime(m.timestamp);
                        }
                      }}
                      onMouseEnter={() => setHoveredMarker(m)}
                      onMouseLeave={() => setHoveredMarker(null)}
                    />
                  );
                })}

                
                {/* Hover tooltip for Chapters */}
                {hoveredMarker && duration > 0 && (
                  <div style={{
                    position: 'absolute',
                    bottom: '140%',
                    left: `${(hoveredMarker.timestamp / duration) * 100}%`,
                    transform: 'translateX(-50%)',
                    background: 'rgba(15,22,36,0.95)',
                    border: '1px solid rgba(255,255,255,0.1)',
                    padding: '8px 12px',
                    borderRadius: '8px',
                    color: '#fff',
                    fontSize: '0.75rem',
                    whiteSpace: 'nowrap',
                    zIndex: 100,
                    pointerEvents: 'none',
                    boxShadow: '0 4px 12px rgba(0,0,0,0.5)',
                    backdropFilter: 'blur(5px)'
                  }}>
                    <span style={{ fontWeight: 800, color: '#f26422', marginRight: '5px' }}>
                      [{formatTime(hoveredMarker.timestamp)}]
                    </span>
                    {typeof parsePayload(hoveredMarker.payload) === 'object' ? parsePayload(hoveredMarker.payload).title : parsePayload(hoveredMarker.payload)}
                  </div>
                )}

                <style>{`
                  input[type=range]::-webkit-slider-thumb {
                    appearance: none;
                    width: 14px;
                    height: 14px;
                    border-radius: 50%;
                    background: var(--primary, #f26422);
                    cursor: pointer;
                    border: 2px solid #fff;
                    box-shadow: 0 0 10px rgba(242,100,34,0.8);
                    transition: transform 0.1s ease;
                    z-index: 20;
                    position: relative;
                  }
                  input[type=range]:hover::-webkit-slider-thumb {
                    transform: scale(1.3);
                  }
                  input[type=range]::-moz-range-thumb {
                    width: 14px;
                    height: 14px;
                    border-radius: 50%;
                    background: var(--primary, #f26422);
                    cursor: pointer;
                    border: 2px solid #fff;
                    box-shadow: 0 0 10px rgba(242,100,34,0.8);
                    transition: transform 0.1s ease;
                  }
                  input[type=range]:hover::-moz-range-thumb {
                    transform: scale(1.3);
                  }
                  input.volume-slider::-moz-range-progress {
                    background: var(--primary, #f26422);
                    height: 4px;
                    border-radius: 2px;
                  }
                `}</style>
              </div>
            )}

            {/* Control Trays */}
            <div className="player-controls-container" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px 12px', minWidth: 0 }}>
              
              {/* LEFT: Main Actions */}
              <div className="player-controls-left" style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap', minWidth: 0 }}>
                
                {/* Play/Pause & Skip buttons (only for native videos/audio) */}
                {!(isHtml || isPdf) && (
                  <>
                    {/* Play/Pause */}
                    <button onClick={() => { setPlaying(!isPlaying); if (isPlaying) videoRef.current?.pause(); else videoRef.current?.play(); }} style={btnStyle}>
                      {isPlaying ? (
                        <svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor"><path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z"/></svg>
                      ) : (
                        <svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>
                      )}
                    </button>

                    {/* Skip Back 10 */}
                    <button onClick={() => skip(-10)} style={btnStyle} title="Back 10 seconds" aria-label="Back 10 seconds">
                       <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor"><path d="M12 5V1L7 6l5 5V7c3.31 0 6 2.69 6 6s-2.69 6-6 6-6-2.69-6-6H4c0 4.42 3.58 8 8 8s8-3.58 8-8-3.58-8-8-8zm-1.33 9.24h-.93v-3.06h-.03l-1 .7v-.7l1-.7h.96v3.76zm2.93-3.82c.67 0 1.19.53 1.19 1.89s-.52 1.93-1.19 1.93-1.2-.55-1.2-1.93.53-1.89 1.2-1.89zm0 .52c-.32 0-.54.36-.54 1.37s.21 1.41.54 1.41.53-.36.53-1.41-.22-1.37-.53-1.37z"/></svg>
                    </button>

                    {/* Skip Fwd 10 */}
                    <button onClick={() => skip(10)} style={btnStyle} title="Forward 10 seconds" aria-label="Forward 10 seconds">
                       <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor"><path d="M4 13c0 4.42 3.58 8 8 8s8-3.58 8-8h-2c0 3.31-2.69 6-6 6s-6-2.69-6-6 2.69-6 6-6v4l5-5-5-5v4c-4.42 0-8 3.58-8 8zm8.67 1.24h-.93v-3.06h-.03l-1 .7v-.7l1-.7h.96v3.76zm2.93-3.82c.67 0 1.19.53 1.19 1.89s-.52 1.93-1.19 1.93-1.2-.55-1.2-1.93.53-1.89 1.2-1.89zm0 .52c-.32 0-.54.36-.54 1.37s.21 1.41.54 1.41.53-.36.53-1.41-.22-1.37-.53-1.37z"/></svg>
                    </button>
                  </>
                )}

                {/* Volume Mixer (native video / audio only; iframes handle audio internally) */}
                {!(isHtml || isPdf) && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px', position: 'relative' }} className="volume-mixer">
                    <button onClick={toggleMute} style={btnStyle}>
                      {isMuted || volume === 0 ? (
                        <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor"><path d="M16.5 12c0-1.77-1.02-3.29-2.5-4.03v2.21l2.45 2.45c.03-.21.05-.42.05-.63zm2.5 0c0 .94-.2 1.82-.54 2.64l1.51 1.51C20.63 14.91 21 13.5 21 12c0-4.28-2.99-7.86-7-8.77v2.06c2.89.86 5 3.54 5 6.71zM4.27 3L3 4.27 7.73 9H3v6h4l5 5v-6.73l4.25 4.25c-.67.52-1.42.93-2.25 1.18v2.06c1.38-.31 2.63-.95 3.69-1.81L19.73 21 21 19.73l-9-9L4.27 3zM12 4L9.91 6.09 12 8.18V4z"/></svg>
                      ) : volume < 0.5 ? (
                        <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor"><path d="M18.5 12c0-1.77-1.02-3.29-2.5-4.03v8.05c1.48-.73 2.5-2.25 2.5-4.02zM5 9v6h4l5 5V4L9 9H5z"/></svg>
                      ) : (
                        <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor"><path d="M14 3.23v2.06c2.89.86 5 3.54 5 6.71s-2.11 5.85-5 6.71v2.06c4.01-.91 7-4.49 7-8.77s-2.99-7.86-7-8.77zm-2 16.77l-5-5H3V9h4l5-5v16zM16.5 12c0-1.77-1.02-3.29-2.5-4.03v8.05c1.48-.73 2.5-2.25 2.5-4.02z"/></svg>
                      )}
                    </button>
                    {(() => {
                      const activeVolume = isMuted ? 0 : volume;
                      const volumePercent = Math.round(Math.max(0, Math.min(1, activeVolume)) * 100);
                      return (
                        <input
                          className="volume-slider"
                          aria-label="Volume"
                          type="range"
                          min={0}
                          max={1}
                          step={0.05}
                          value={activeVolume}
                          onChange={handleVolumeChange}
                          style={{
                            width: '70px',
                            height: '4px',
                            background: `linear-gradient(to right, var(--primary, #f26422) 0%, var(--primary, #f26422) ${volumePercent}%, rgba(255,255,255,0.25) ${volumePercent}%, rgba(255,255,255,0.25) 100%)`,
                            borderRadius: '2px',
                            WebkitAppearance: 'none',
                            appearance: 'none',
                            outline: 'none',
                            cursor: 'pointer'
                          }}
                        />
                      );
                    })()}
                  </div>
                )}

                {/* Time Readout (only for video/audio playback, not static E-books/Games) */}
                {!(isHtml || isPdf) ? (
                  <div className="time-readout" style={{ color: '#fff', fontSize: '0.82rem', fontFamily: 'monospace', letterSpacing: '0.5px', whiteSpace: 'nowrap' }}>
                    {formatTime(currentPosition)} <span style={{ color: 'rgba(255,255,255,0.4)' }}>/</span> {formatTime(duration)}
                  </div>
                ) : (
                  <div style={{ color: 'rgba(255,255,255,0.75)', fontSize: '0.8rem', fontWeight: 700, whiteSpace: 'nowrap' }}>
                    {mediaKind === 'EBOOK' || isPdf ? 'E-book' : 'Game'}
                  </div>
                )}

              </div>

              {/* RIGHT: Dynamic Speed Controls + Screen */}
              <div className="player-controls-right" style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap', justifyContent: 'flex-end', position: 'relative', minWidth: 0 }}>
                
                {/* Checkpoints reported by the eBook/game package */}
                {isNonNativeVideo && checkpointStatus && (
                  <div
                    title={checkpointStatus.kind === 'pages'
                      ? `${checkpointStatus.pagesRead} of ${checkpointStatus.pagesNeeded} pages read (a page counts after some time on it)`
                      : 'Clear every level to complete this lesson'}
                    style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}
                  >
                    {checkpointStatus.checkpoints.map((c: any, i: number) => (
                      <span
                        key={i}
                        style={{
                          padding: '4px 10px',
                          borderRadius: '20px',
                          fontSize: '0.75rem',
                          fontWeight: 800,
                          whiteSpace: 'nowrap',
                          background: c.cleared ? 'rgba(70,211,105,0.15)' : 'rgba(255,255,255,0.06)',
                          border: c.cleared ? '1px solid #46d369' : '1px solid rgba(255,255,255,0.2)',
                          color: c.cleared ? '#46d369' : 'rgba(255,255,255,0.7)'
                        }}
                      >
                        {c.cleared ? '✓ ' : ''}{c.label}
                      </span>
                    ))}
                    {interactiveDone && (
                      <span style={{ color: '#46d369', fontSize: '0.8rem', fontWeight: 900, whiteSpace: 'nowrap' }}>Completed</span>
                    )}
                  </div>
                )}

                {/* ✓ Mark as completed (PDFs, embeds, and packages without the progress bridge) */}
                {isNonNativeVideo && !checkpointStatus && (interactiveDone || completeReadyAt !== null) && (
                  <button
                    onClick={markInteractiveComplete}
                    disabled={interactiveDone || markingComplete || completeWaitSeconds > 0}
                    title={interactiveDone
                      ? 'You have completed this lesson'
                      : completeWaitSeconds > 0
                        ? 'Spend a little more time on this lesson before marking it complete'
                        : 'Mark this lesson as completed'}
                    style={{
                      background: interactiveDone ? 'rgba(70,211,105,0.15)' : completeWaitSeconds > 0 ? 'rgba(255,255,255,0.06)' : 'linear-gradient(135deg, #f26422 0%, #ff8c53 100%)',
                      border: interactiveDone ? '1px solid #46d369' : '1px solid rgba(255,255,255,0.2)',
                      color: interactiveDone ? '#46d369' : completeWaitSeconds > 0 ? 'rgba(255,255,255,0.6)' : '#fff',
                      padding: '5px 12px',
                      borderRadius: '20px',
                      fontSize: '0.8rem',
                      fontWeight: 900,
                      cursor: interactiveDone || completeWaitSeconds > 0 ? 'default' : 'pointer',
                      whiteSpace: 'nowrap'
                    }}
                  >
                    {interactiveDone
                      ? '✓ Completed'
                      : markingComplete
                        ? 'Saving…'
                        : completeWaitSeconds > 0
                          ? `Mark as completed (${formatTime(completeWaitSeconds)})`
                          : '✓ Mark as completed'}
                  </button>
                )}

                {/* 🖥️ Doc Controls Button for HTML games (flipbooks keep their own toolbar visible, so it would only duplicate it) */}
                {isHtml && mediaKind !== 'EBOOK' && (
                  <button 
                    onClick={() => setDocControlsMode(true)} 
                    style={{
                      background: 'rgba(255,255,255,0.1)',
                      border: '1px solid rgba(255,255,255,0.2)',
                      color: '#fff',
                      padding: '5px 10px',
                      borderRadius: '20px',
                      fontSize: '0.78rem',
                      fontWeight: 900,
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '5px',
                      whiteSpace: 'nowrap',
                      backdropFilter: 'blur(5px)'
                    }}
                    title="Use the game's own controls"
                  >
                    🖥️ Game controls
                  </button>
                )}


                {/* 👥 Study Room Toggle / Session Launcher */}
                <button 
                  onClick={async () => {
                    if (!studyRoomId) {
                      if (courseId) {
                        try {
                          const res = await createStudyRoom(courseId, episodeId || "none");
                          if (res.success && res.roomId) {
                            setStudyRoomId(res.roomId);
                            setIsHost(true);
                            setShowStudyRoomSidebar(true);
                            const newUrl = `${window.location.pathname}?room=${res.roomId}`;
                            window.history.pushState({ path: newUrl }, '', newUrl);
                          }
                        } catch (err) {
                          showVyomaAlert({
                            title: 'Sign In Required',
                            message: 'Sign in to start a study group.',
                            variant: 'warning',
                          });
                          console.error("Failed to create study room", err);
                        }
                      }
                    } else {
                      setShowStudyRoomSidebar(!showStudyRoomSidebar);
                    }
                  }}
                  style={{
                    background: studyRoomId ? 'rgba(242,100,34,0.2)' : 'rgba(255,255,255,0.1)',
                    border: studyRoomId ? '1px solid rgba(242,100,34,0.4)' : '1px solid rgba(255,255,255,0.2)',
                    color: studyRoomId ? '#f26422' : '#fff',
                    padding: '5px 10px',
                    borderRadius: '20px',
                    fontSize: '0.78rem',
                    fontWeight: 900,
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '5px',
                    whiteSpace: 'nowrap',
                    backdropFilter: 'blur(5px)'
                  }}
                  title={studyRoomId ? "Study group is on" : "Start a study group"}
                >
                  👥 {studyRoomId ? 'Study group on' : 'Study group'}
                </button>



                {/* Audio/Video mode switcher */}
                {!isAudioFormat && !(isHtml || isPdf) && (
                  <button 
                    onClick={() => setAudioMode(!audioMode)} 
                    style={{
                      background: audioMode ? 'rgba(242,100,34,0.2)' : 'rgba(255,255,255,0.1)',
                      border: audioMode ? '1px solid rgba(242,100,34,0.4)' : '1px solid rgba(255,255,255,0.2)',
                      color: audioMode ? '#f26422' : '#fff',
                      padding: '5px 12px',
                      borderRadius: '20px',
                      fontSize: '0.8rem',
                      fontWeight: 900,
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '6px',
                      backdropFilter: 'blur(5px)'
                    }}
                  >
                    📻 Audio only
                  </button>
                )}

                {/* CC Subtitles */}
                {subtitleUrl && !(isHtml || isPdf) && (
                  <button 
                    onClick={() => setSubtitlesEnabled(!subtitlesEnabled)}
                    style={{
                      background: subtitlesEnabled ? 'rgba(70,211,105,0.2)' : 'rgba(255,255,255,0.1)',
                      border: subtitlesEnabled ? '1px solid rgba(70,211,105,0.4)' : '1px solid rgba(255,255,255,0.2)',
                      color: subtitlesEnabled ? '#46d369' : '#fff',
                      padding: '5px 12px',
                      borderRadius: '20px',
                      fontSize: '0.8rem',
                      fontWeight: 900,
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '6px',
                      backdropFilter: 'blur(5px)'
                    }}
                  >
                    💬 Subtitles{subtitlesEnabled ? ' on' : ''}
                  </button>
                )}

                {/* Advanced Speed Selector */}
                {!(isHtml || isPdf) && (
                  <div style={{ position: 'relative' }}>
                     <button 
                       onClick={() => setShowSpeedMenu(!showSpeedMenu)} 
                       style={{
                         background: 'rgba(255,255,255,0.1)', border: '1px solid rgba(255,255,255,0.2)', color: '#fff',
                         padding: '5px 12px', borderRadius: '20px', fontSize: '0.8rem', fontWeight: 900,
                         cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '4px', backdropFilter: 'blur(5px)'
                       }}
                     >
                       ⚡ Speed {playbackRate}×
                     </button>

                     {showSpeedMenu && (
                       <div 
                         id="speed-menu"
                         onMouseLeave={() => setShowSpeedMenu(false)}
                         style={{
                           position: 'absolute', bottom: '120%', right: 0,
                           background: 'rgba(15,22,36,0.95)', border: '1px solid rgba(255,255,255,0.1)',
                           borderRadius: '8px', padding: '8px 0', width: '120px', boxShadow: '0 10px 30px rgba(0,0,0,0.5)',
                           zIndex: 50, display: 'flex', flexDirection: 'column', backdropFilter: 'blur(10px)'
                         }}
                       >
                         {[0.5, 0.75, 1, 1.25, 1.5, 2, 3, 4].map((s) => (
                           <button
                             key={s}
                             onClick={() => { handleSpeedChange(s); setShowSpeedMenu(false); }}
                             style={{
                               background: 'transparent', border: 'none', color: playbackRate === s ? '#f26422' : '#fff',
                               padding: '8px 16px', textAlign: 'left', fontWeight: playbackRate === s ? 900 : 600,
                               fontSize: '0.85rem', cursor: 'pointer'
                             }}
                             onMouseEnter={(e) => (e.currentTarget.style.background = 'rgba(255,255,255,0.05)')}
                             onMouseLeave={(e) => (e.currentTarget.style.background = 'transparent')}
                           >
                             {s === 1 ? '1.0x (Normal)' : `${s}x`}
                           </button>
                         ))}
                       </div>
                     )}
                  </div>
                )}
                
                {/* Quality Selector */}
                {qualityLevels.length > 0 && (
                  <div style={{ position: 'relative' }}>
                     <button 
                       onClick={() => setShowQualityMenu(!showQualityMenu)} 
                       style={{
                         background: 'rgba(255,255,255,0.1)', border: '1px solid rgba(255,255,255,0.2)', color: '#fff',
                         padding: '5px 12px', borderRadius: '20px', fontSize: '0.8rem', fontWeight: 900,
                         cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '6px', backdropFilter: 'blur(5px)'
                       }}
                     >
                       ⚙️ {currentQuality === -1 ? `Auto (${activeResolution || '...'})` : `${qualityLevels[currentQuality]?.height}p`}
                     </button>
                     {showQualityMenu && (
                       <div style={{ position: 'absolute', bottom: '120%', right: 0, background: 'rgba(15,22,36,0.95)', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '8px', padding: '8px 0', width: '150px', boxShadow: '0 10px 30px rgba(0,0,0,0.5)', zIndex: 50, display: 'flex', flexDirection: 'column', backdropFilter: 'blur(10px)' }}>
                         <button onClick={() => changeQuality(-1)} style={{ padding: '10px 20px', background: currentQuality === -1 ? 'rgba(242,100,34,0.2)' : 'transparent', border: 'none', color: currentQuality === -1 ? '#f26422' : '#fff', cursor: 'pointer', textAlign: 'left', fontSize: '0.8rem', fontWeight: 700 }}>
                           Auto
                         </button>
                         {qualityLevels.map((lvl, idx) => (
                           <button key={idx} onClick={() => changeQuality(idx)} style={{ padding: '10px 20px', background: currentQuality === idx ? 'rgba(242,100,34,0.2)' : 'transparent', border: 'none', color: currentQuality === idx ? '#f26422' : '#fff', cursor: 'pointer', textAlign: 'left', fontSize: '0.8rem', fontWeight: 700 }}>
                             {lvl.height}p
                           </button>
                         ))}
                       </div>
                     )}
                  </div>
                )}

                {/* Lights Out Toggle */}
                <button
                  onClick={() => setIsLightsOut(!isLightsOut)}
                  style={{...btnStyle, color: isLightsOut ? '#f26422' : '#fff'}}
                  title="Focus: dim everything except the player" aria-label="Focus" aria-pressed={isLightsOut}
                >
                  <svg width="22" height="22" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2">
                     <path strokeLinecap="round" strokeLinejoin="round" d="M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.548.547A3.374 3.374 0 0014 18.469V19a2 2 0 11-4 0v-.531c0-.895-.356-1.754-.988-2.386l-.548-.547z"/>
                  </svg>
                </button>

                {/* Picture-in-Picture Toggle */}
                {!(isHtml || isPdf) && (
                  <button
                    onClick={() => {
                      if (document.pictureInPictureElement) {
                        document.exitPictureInPicture();
                      } else if (videoRef.current) {
                        videoRef.current.requestPictureInPicture().catch(() => {});
                      }
                    }}
                    style={btnStyle}
                    title="Picture in picture" aria-label="Picture in picture"
                  >
                    <svg width="22" height="22" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M19 11V9a2 2 0 00-2-2H7a2 2 0 00-2 2v10a2 2 0 002 2h4m6-8v4m-4-2h8"/>
                    </svg>
                  </button>
                )}

                {/* ⏱️ YouTube-style Copy Link at Current Timestamp (only for video/audio playback) */}
                {!(isHtml || isPdf) && (
                  <button
                    onClick={copyLinkAtCurrentTime}
                    style={{ ...btnStyle, position: 'relative' }}
                    title={mediaKind === 'AUDIO' ? 'Copy audio link at current timestamp' : 'Copy video link at current timestamp'}
                  >
                    <svg width="20" height="20" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                    </svg>
                    {copiedTimeToast && (
                      <span style={{
                        position: 'absolute',
                        bottom: '140%',
                        right: 0,
                        background: '#f26422',
                        color: '#fff',
                        padding: '6px 12px',
                        borderRadius: '8px',
                        fontSize: '0.75rem',
                        fontWeight: 800,
                        whiteSpace: 'nowrap',
                        boxShadow: '0 4px 15px rgba(242,100,34,0.4)',
                        zIndex: 100,
                        pointerEvents: 'none'
                      }}>
                        ✓ {copiedTimeToast}
                      </span>
                    )}
                  </button>
                )}

                {/* Fullscreen Trigger */}
                {/* HTML e-books have their own full-screen button in the book's toolbar */}
                {!(isHtml && mediaKind === 'EBOOK') && (
                <button onClick={toggleFullscreen} style={btnStyle} title="Full screen" aria-label="Full screen">
                  {!isFullscreen ? (
                    <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor"><path d="M7 14H5v5h5v-2H7v-3zm-2-4h2V7h3V5H5v5zm12 7h-3v2h5v-5h-2v3zM14 5v2h3v3h2V5h-5z"/></svg>
                  ) : (
                    <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor"><path d="M5 16h3v3h2v-5H5v2zm3-8H5v2h5V5H8v3zm6 11h2v-3h3v-2h-5v5zm2-11V5h-2v5h5V8h-3z"/></svg>
                  )}
                </button>
                )}

              </div>
            </div>
          </div>
        </div>

        {/* SKIP INTRO BUTTON */}
        {!isNonNativeVideo && localTime > 2 && localTime < 15 && (
          <button
            onClick={() => {
              if (videoRef.current) {
                videoRef.current.currentTime = 15; // Skip first 15 seconds
              }
            }}
            style={{
              position: 'absolute',
              bottom: showControls ? '90px' : '30px',
              right: '30px',
              background: 'rgba(0,0,0,0.7)',
              border: '1px solid rgba(255,255,255,0.2)',
              color: '#fff',
              padding: '10px 20px',
              borderRadius: '8px',
              fontSize: '0.9rem',
              fontWeight: 700,
              cursor: 'pointer',
              zIndex: 30,
              backdropFilter: 'blur(5px)',
              transition: 'all 0.3s ease',
              animation: 'slideInRight 0.5s ease',
              boxShadow: '0 4px 15px rgba(0,0,0,0.5)'
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.background = '#fff';
              e.currentTarget.style.color = '#000';
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.background = 'rgba(0,0,0,0.7)';
              e.currentTarget.style.color = '#fff';
            }}
          >
            Skip Intro ⏭
          </button>
        )}

        {/* Up Next Countdown Overlay */}
        {showCountdown && finalNextUrl && (
          <div style={{
            position: 'absolute', top: 0, left: 0, right: 0, bottom: 0,
            background: 'rgba(0, 0, 0, 0.85)', backdropFilter: 'blur(15px)', zIndex: 10,
            display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
            animation: 'fadeIn 0.4s ease'
          }}>
             <h4 style={{ color: '#aaa', fontSize: '0.9rem', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '2px', marginBottom: '10px' }}>Up Next</h4>
             <h2 style={{ fontSize: '2.2rem', color: '#fff', fontWeight: 900, marginBottom: '30px', textAlign: 'center', maxWidth: '80%' }}>{nextEpisodeTitle}</h2>
             
             <div style={{
              width: '120px', height: '120px', borderRadius: '50%', border: '4px solid rgba(242, 100, 34, 0.2)', borderTopColor: '#f26422',
              display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
              animation: 'spinVinyl 1.5s linear infinite', marginBottom: '35px', position: 'relative'
             }}>
                <div style={{ position: 'absolute', transform: 'rotate(0deg)', color: '#fff', fontSize: '2.5rem', fontWeight: 900, display: 'flex', alignItems: 'center', justifyContent: 'center', width: '100%', height: '100%' }}>
                   <span style={{ animation: 'spinBack 1.5s linear infinite' }}>{count > 0 ? count : '✓'}</span>
                </div>
             </div>

             <div style={{ display: 'flex', gap: '15px' }}>
                <button onClick={() => { if(timerRef.current) clearInterval(timerRef.current); setShowCountdown(false); }} style={{ background: 'rgba(255,255,255,0.1)', border: '1px solid rgba(255,255,255,0.2)', color: '#fff', padding: '12px 30px', borderRadius: '30px', cursor: 'pointer', fontWeight: 800, backdropFilter: 'blur(5px)' }}>
                   ✕ CANCEL
                </button>
                <button onClick={() => { if(timerRef.current) clearInterval(timerRef.current); window.location.href = finalNextUrl!; }} style={{ background: 'linear-gradient(135deg, #f26422 0%, #ff8c53 100%)', border: 'none', color: '#fff', padding: '12px 35px', borderRadius: '30px', cursor: 'pointer', fontWeight: 900, boxShadow: '0 10px 30px rgba(242,100,34,0.3)' }}>
                   ▶ PLAY NOW
                </button>
             </div>
          </div>
        )}

        {/* 🔮 X-Ray Side Panel Overlay */}
        {activeXray && !isPlaying && (
          <div style={{
            position: 'absolute', top: 0, right: 0, bottom: 0, width: 'min(350px, 100%)', maxWidth: '100%',
            background: 'linear-gradient(to right, rgba(0,0,0,0) 0%, rgba(0,0,0,0.8) 20%, rgba(0,0,0,0.95) 100%)',
            zIndex: 5, display: 'flex', flexDirection: 'column', justifyContent: 'center', padding: 'clamp(16px, 3vw, 40px) clamp(16px, 2.5vw, 30px)', boxSizing: 'border-box',
            borderLeft: '1px solid rgba(255,255,255,0.05)',
            backdropFilter: 'blur(10px)',
            animation: 'slideInRight 0.3s cubic-bezier(0.16, 1, 0.3, 1)',
            pointerEvents: 'auto'
          }}>
            <span style={{ color: '#aaa', fontSize: '0.7rem', letterSpacing: '2px', textTransform: 'uppercase', marginBottom: '10px' }}>X-Ray Context</span>
            <h2 style={{ fontSize: '1.5rem', fontWeight: 800, margin: '0 0 15px 0', color: '#fff' }}>{activeXray.title}</h2>
            <p style={{ color: '#ccc', fontSize: '0.9rem', lineHeight: 1.6, flex: 1, maxHeight: '200px', overflowY: 'auto' }}>
              {activeXray.description}
            </p>
            
            {/* ➕ Add to Flashcard Deck Button */}
            <button 
              onClick={handleAddToFlashcard}
              style={{
                width: '100%',
                padding: '10px 20px',
                background: 'linear-gradient(135deg, #f26422 0%, #ff8c53 100%)',
                color: '#fff',
                border: 'none',
                borderRadius: '30px',
                fontSize: '0.8rem',
                fontWeight: 800,
                cursor: 'pointer',
                marginBottom: '15px',
                boxShadow: '0 4px 15px rgba(242,100,34,0.3)',
                transition: 'all 0.2s'
              }}
              onMouseEnter={e => e.currentTarget.style.transform = 'scale(1.02)'}
              onMouseLeave={e => e.currentTarget.style.transform = 'scale(1)'}
            >
              {flashcardStatus || "➕ Add to Flashcard Deck"}
            </button>

            {activeXray.link && (
              <a href={activeXray.link} target="_blank" style={{ display: 'inline-block', textAlign: 'center', padding: '10px 20px', background: 'rgba(255,255,255,0.1)', color: '#fff', textDecoration: 'none', borderRadius: '30px', fontSize: '0.8rem', fontWeight: 800, border: '1px solid rgba(255,255,255,0.2)' }}>
                Download Resource
              </a>
            )}
          </div>
        )}

        {/* 🧠 Interactive Bandersnatch Quiz Overlay */}
        {activeQuiz && (
          <div style={{
            position: 'absolute', top: 0, left: 0, right: 0, bottom: 0,
            background: 'rgba(0,0,0,0.7)', backdropFilter: 'blur(15px)',
            zIndex: 6, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
            animation: 'fadeIn 0.4s ease',
            pointerEvents: 'auto'
          }}>
            <div style={{ background: 'linear-gradient(135deg, rgba(255,255,255,0.05), rgba(255,255,255,0.01))', padding: '40px', borderRadius: '24px', border: '1px solid rgba(255,255,255,0.1)', maxWidth: '600px', width: '90%', textAlign: 'center', boxShadow: '0 20px 60px rgba(0,0,0,0.5)' }}>
              <h2 style={{ fontSize: '2rem', fontWeight: 900, marginBottom: '20px', color: '#fff' }}>{activeQuiz.question}</h2>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '15px' }}>
                {activeQuiz.options.map((opt: string, idx: number) => (
                  <button key={idx} onClick={closeQuiz} style={{ 
                    padding: '15px 20px', background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.1)', 
                    color: '#fff', fontSize: '1rem', borderRadius: '12px', cursor: 'pointer', transition: 'all 0.2s', fontWeight: 600 
                  }}
                  onMouseEnter={e => e.currentTarget.style.background = 'rgba(255,255,255,0.1)'}
                  onMouseLeave={e => e.currentTarget.style.background = 'rgba(255,255,255,0.05)'}
                  >
                    {opt}
                  </button>
                ))}
              </div>
              <p style={{ color: '#888', fontSize: '0.8rem', marginTop: '25px' }}>Select an answer to resume playback.</p>
            </div>
          </div>
        )}


        {/* 🎤 AI Chant-Along Voice Pronunciation Validator Overlay */}
        {activeChant && (
          <div style={{
            position: 'absolute', top: 0, left: 0, right: 0, bottom: 0,
            background: 'rgba(0,0,0,0.85)', backdropFilter: 'blur(15px)',
            zIndex: 100, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
            animation: 'fadeIn 0.4s ease',
            pointerEvents: 'auto'
          }}>
            <div style={{ background: 'linear-gradient(135deg, rgba(15,22,36,0.95), rgba(15,22,36,0.7))', padding: '40px', borderRadius: '24px', border: '1px solid rgba(255,255,255,0.1)', maxWidth: '600px', width: '90%', textAlign: 'center', boxShadow: '0 20px 60px rgba(0,0,0,0.8)' }}>
              <span style={{ color: '#f26422', fontSize: '0.8rem', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '2px' }}>Pronunciation Practice</span>
              <h2 style={{ fontSize: '2rem', fontWeight: 900, margin: '15px 0', color: '#fff', fontFamily: 'serif' }}>{activeChant.text}</h2>
              {activeChant.transliteration && (
                <p style={{ color: '#aaa', fontStyle: 'italic', fontSize: '1.1rem', margin: '-5px 0 15px 0' }}>"{activeChant.transliteration}"</p>
              )}
              {activeChant.translation && (
                <p style={{ color: '#888', fontSize: '0.9rem', margin: '0 auto 25px auto', maxWidth: '85%' }}>{activeChant.translation}</p>
              )}

              {/* Mic / Status Controls */}
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '20px' }}>
                {chantStatus === 'listening' ? (
                  <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                    <div style={{
                      width: '70px', height: '70px', borderRadius: '50%', background: 'rgba(255,75,75,0.2)', border: '2px solid rgb(255,75,75)',
                      display: 'flex', alignItems: 'center', justifyContent: 'center', animation: 'pulse 1.2s infinite'
                    }}>
                      <svg width="30" height="30" viewBox="0 0 24 24" fill="currentColor" style={{ color: 'rgb(255,75,75)' }}>
                        <path d="M12 14c1.66 0 3-1.34 3-3V5c0-1.66-1.34-3-3-3S9 3.34 9 5v6c0 1.66 1.34 3 3 3zm5.3-3c0 3-2.54 5.1-5.3 5.1S6.7 14 6.7 11H5c0 3.41 2.72 6.23 6 6.72V21h2v-3.28c3.28-.48 6-3.3 6-6.72h-1.7z"/>
                      </svg>
                    </div>
                    <span style={{ color: 'rgb(255,75,75)', fontWeight: 800, fontSize: '0.9rem', marginTop: '10px' }}>Listening… say the verse now</span>
                  </div>
                ) : (
                  <button 
                    onClick={startChantRecording}
                    style={{
                      padding: '14px 28px',
                      background: 'linear-gradient(135deg, #f26422 0%, #ff8c53 100%)',
                      color: '#fff',
                      fontSize: '1rem',
                      fontWeight: 900,
                      border: 'none',
                      borderRadius: '30px',
                      cursor: 'pointer',
                      boxShadow: '0 8px 25px rgba(242,100,34,0.4)',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '10px',
                      transition: 'all 0.2s'
                    }}
                  >
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor">
                      <path d="M12 14c1.66 0 3-1.34 3-3V5c0-1.66-1.34-3-3-3S9 3.34 9 5v6c0 1.66 1.34 3 3 3zm5.3-3c0 3-2.54 5.1-5.3 5.1S6.7 14 6.7 11H5c0 3.41 2.72 6.23 6 6.72V21h2v-3.28c3.28-.48 6-3.3 6-6.72h-1.7z"/>
                    </svg>
                    Start
                  </button>
                )}

                {/* Error / Fallback indicator */}
                {chantError && (
                  <div style={{ color: '#c9922a', fontSize: '0.85rem', fontWeight: 600 }}>
                    ⚠️ {chantError}
                  </div>
                )}

                {/* Speech recognition transcription and score */}
                {chantTranscript && (
                  <div style={{ marginTop: '20px', width: '100%', padding: '15px', background: 'rgba(255,255,255,0.02)', borderRadius: '12px', border: '1px solid rgba(255,255,255,0.05)' }}>
                    <div style={{ color: '#888', fontSize: '0.75rem', textTransform: 'uppercase', letterSpacing: '1px' }}>What we heard:</div>
                    <p style={{ color: '#fff', fontSize: '1.1rem', margin: '5px 0 15px 0', fontWeight: 700 }}>"{chantTranscript}"</p>
                    
                    {chantScore !== null && (
                      <div>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '15px' }}>
                          <div style={{
                            fontSize: '2.5rem',
                            fontWeight: 900,
                            color: chantScore >= 80 ? '#46d369' : chantScore >= 50 ? '#c9922a' : '#ff4b4b'
                          }}>{chantScore}%</div>
                          <div style={{ textAlign: 'left' }}>
                            <div style={{ fontWeight: 800, color: '#fff' }}>
                              {chantScore >= 80 ? 'Perfect Pronunciation!' : chantScore >= 50 ? 'Good effort! Try again.' : 'Needs practice!'}
                            </div>
                            <div style={{ fontSize: '0.75rem', color: '#aaa' }}>Pronunciation score</div>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* Fallback keyboard entry for manual testing */}
                <div style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: '8px', borderTop: '1px solid rgba(255,255,255,0.05)', paddingTop: '15px' }}>
                  <span style={{ color: '#888', fontSize: '0.75rem' }}>Or type the verse in English letters to check:</span>
                  <div style={{ display: 'flex', gap: '8px' }}>
                    <input 
                      type="text"
                      placeholder="e.g. om bhur bhuvah svah"
                      style={{ flex: 1, padding: '8px 12px', background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '8px', color: '#fff', fontSize: '0.85rem' }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          const val = e.currentTarget.value;
                          if (val.trim()) {
                            setChantTranscript(val);
                            const target = activeChant.transliteration || activeChant.text || "";
                            const score = calculateSimilarity(val, target);
                            setChantScore(score);
                          }
                        }
                      }}
                    />
                    <button
                      onClick={(e) => {
                        const parent = e.currentTarget.parentElement;
                        const input = parent?.querySelector('input');
                        if (input && input.value.trim()) {
                          setChantTranscript(input.value);
                          const target = activeChant.transliteration || activeChant.text || "";
                          const score = calculateSimilarity(input.value, target);
                          setChantScore(score);
                        }
                      }}
                      style={{ padding: '8px 16px', background: 'rgba(255,255,255,0.1)', color: '#fff', border: '1px solid rgba(255,255,255,0.2)', borderRadius: '8px', fontSize: '0.85rem', cursor: 'pointer' }}
                    >
                      Test
                    </button>
                  </div>
                </div>

                {/* Overlays action button */}
                <div style={{ display: 'flex', gap: '15px', marginTop: '15px' }}>
                  {chantScore !== null && chantScore >= 70 && (
                    <button 
                      onClick={() => {
                        setActiveChant(null);
                        videoRef.current?.play();
                        setPlaying(true);
                      }}
                      style={{ padding: '12px 30px', background: 'rgba(70,211,105,0.2)', border: '1px solid #46d369', color: '#46d369', borderRadius: '30px', cursor: 'pointer', fontWeight: 800 }}
                    >
                      Continue
                    </button>
                  )}
                  <button 
                    onClick={() => {
                      setActiveChant(null);
                      videoRef.current?.play();
                      setPlaying(true);
                    }}
                    style={{ padding: '12px 30px', background: 'rgba(255,255,255,0.1)', border: '1px solid rgba(255,255,255,0.2)', color: '#fff', borderRadius: '30px', cursor: 'pointer', fontWeight: 800 }}
                  >
                    Skip
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* 🌿 Branching Narratives Options Overlay */}
        {activeBranch && (
          <div style={{
            position: 'absolute', top: 0, left: 0, right: 0, bottom: 0,
            background: 'rgba(0,0,0,0.85)', backdropFilter: 'blur(15px)',
            zIndex: 100, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
            animation: 'fadeIn 0.4s ease',
            pointerEvents: 'auto'
          }}>
            <div style={{ background: 'linear-gradient(135deg, rgba(15,22,36,0.95), rgba(15,22,36,0.7))', padding: '45px 40px', borderRadius: '24px', border: '1px solid rgba(255,255,255,0.1)', maxWidth: '650px', width: '90%', textAlign: 'center', boxShadow: '0 20px 60px rgba(0,0,0,0.8)' }}>
              <span style={{ color: '#f26422', fontSize: '0.8rem', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '2px' }}>Choose what happens next</span>
              <h2 style={{ fontSize: '2.2rem', fontWeight: 900, margin: '20px 0 30px 0', color: '#fff', lineHeight: 1.3 }}>{activeBranch.question}</h2>
              
              <div style={{ display: 'flex', flexDirection: 'column', gap: '15px' }}>
                {activeBranch.choices?.map((choice: any, idx: number) => (
                  <button 
                    key={idx} 
                    onClick={() => {
                      if (isNonNativeVideo && !isAudioFormat) {
                        setLocalTime(choice.timestamp);
                        updateTime(choice.timestamp);
                        navigateIframeToTime(choice.timestamp);
                      } else if (videoRef.current) {
                        videoRef.current.currentTime = choice.timestamp;
                        updateTime(choice.timestamp);
                      }
                      setActiveBranch(null);
                      setPlaying(true);
                      videoRef.current?.play();
                    }} 
                    style={{ 
                      padding: '16px 24px', 
                      background: 'rgba(255,255,255,0.05)', 
                      border: '1px solid rgba(255,255,255,0.1)', 
                      color: '#fff', 
                      fontSize: '1.05rem', 
                      borderRadius: '14px', 
                      cursor: 'pointer', 
                      transition: 'all 0.25s', 
                      fontWeight: 700,
                      textAlign: 'left',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center'
                    }}
                    onMouseEnter={e => {
                      e.currentTarget.style.background = 'rgba(242,100,34,0.1)';
                      e.currentTarget.style.borderColor = '#f26422';
                      e.currentTarget.style.boxShadow = '0 0 15px rgba(242,100,34,0.2)';
                    }}
                    onMouseLeave={e => {
                      e.currentTarget.style.background = 'rgba(255,255,255,0.05)';
                      e.currentTarget.style.borderColor = 'rgba(255,255,255,0.1)';
                      e.currentTarget.style.boxShadow = 'none';
                    }}
                  >
                    <span>{choice.text}</span>
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" style={{ color: '#f26422' }}>
                      <line x1="5" y1="12" x2="19" y2="12"></line>
                      <polyline points="12 5 19 12 12 19"></polyline>
                    </svg>
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

      </div> {/* Closes Main Video & Overlays Area */}

      {/* 2. Study Room Sidebar Panel */}
      {showStudyRoomSidebar && (
        <div
          className="study-room-sidebar"
          style={{
            width: 'clamp(250px, 34%, 320px)',
            maxWidth: '100%',
            flexShrink: 0,
            minWidth: 0,
            height: '100%',
            background: '#0a0f1d',
            borderLeft: '1px solid rgba(255,255,255,0.1)',
            display: 'flex',
            flexDirection: 'column',
            overflow: 'hidden',
            zIndex: 20,
            position: 'relative'
          }}
        >
          {/* Header */}
          <div style={{ padding: '20px', borderBottom: '1px solid rgba(255,255,255,0.08)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              <h3 style={{ margin: 0, color: '#fff', fontSize: '1rem', fontWeight: 800 }}>Study Group</h3>
              <span style={{ fontSize: '0.75rem', color: isHost ? '#f26422' : '#46d369' }}>
                {isHost ? "You're hosting" : 'Joined · in sync with host'}
              </span>
            </div>
            <button 
              onClick={() => setShowStudyRoomSidebar(false)}
              style={{ background: 'transparent', border: 'none', color: '#aaa', cursor: 'pointer', fontSize: '1.1rem' }}
            >
              ✕
            </button>
          </div>

          {/* Share Links details */}
          <div style={{ padding: '15px 20px', background: 'rgba(255,255,255,0.02)', borderBottom: '1px solid rgba(255,255,255,0.05)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ color: '#aaa', fontSize: '0.75rem', fontFamily: 'monospace' }}>Room: {studyRoomId?.slice(0, 8)}...</span>
            <button
              onClick={() => {
                if (typeof window !== 'undefined') {
                  navigator.clipboard.writeText(window.location.href);
                  showVyomaAlert({
                    title: 'Invite link copied',
                    message: 'Share it so others can join your study group.',
                    variant: 'success',
                  });
                }
              }}
              style={{
                background: 'rgba(255,255,255,0.05)',
                border: '1px solid rgba(255,255,255,0.1)',
                color: '#fff',
                padding: '4px 10px',
                borderRadius: '6px',
                fontSize: '0.7rem',
                cursor: 'pointer',
                fontWeight: 600
              }}
            >
              Copy Link
            </button>
          </div>

          {/* Chat Messages Log */}
          <div
            ref={chatScrollContainerRef}
            style={{ flex: 1, minHeight: 0, minWidth: 0, padding: '16px', overflowY: 'auto', overflowX: 'hidden', display: 'flex', flexDirection: 'column', gap: '15px' }}
          >
            {chatMessages.length === 0 ? (
              <div style={{ color: '#666', fontSize: '0.85rem', textAlign: 'center', marginTop: '40px' }}>
                No messages yet. Say hello!
              </div>
            ) : (
              <>
                {chatMessages.map((msg: any) => {
                  const isMsgSelf = msg.userId === currentUser?.id;
                  return (
                    <div key={msg.id} style={{ display: 'flex', flexDirection: 'column', alignSelf: isMsgSelf ? 'flex-end' : 'flex-start', maxWidth: '85%', minWidth: 0 }}>
                      <span style={{ fontSize: '0.7rem', color: '#888', marginBottom: '2px', textAlign: isMsgSelf ? 'right' : 'left' }}>
                        {msg.userName}
                      </span>
                      <div style={{
                        padding: '10px 14px',
                        borderRadius: '12px',
                        background: isMsgSelf ? '#f26422' : 'rgba(255,255,255,0.06)',
                        color: '#fff',
                        fontSize: '0.85rem',
                        lineHeight: 1.4,
                        borderTopRightRadius: isMsgSelf ? '2px' : '12px',
                        borderTopLeftRadius: isMsgSelf ? '12px' : '2px',
                        overflowWrap: 'anywhere',
                        wordBreak: 'break-word'
                      }}>
                        {msg.text}
                      </div>
                    </div>
                  );
                })}
              </>
            )}
          </div>

          {/* Chat Form Entry */}
          <div style={{ padding: '12px 14px', borderTop: '1px solid rgba(255,255,255,0.08)', background: '#0a0f1d', minWidth: 0 }}>
            <form 
              onSubmit={async (e) => {
                e.preventDefault();
                if (!chatInput.trim() || !studyRoomId) return;
                const text = chatInput;
                setChatInput('');
                if (typeof window !== 'undefined' && window.scrollX !== 0) {
                  window.scrollTo({ left: 0, top: window.scrollY });
                }
                try {
                  await sendStudyRoomMessage(studyRoomId, text, currentUser?.id, currentUser?.name);
                  setChatMessages(prev => [...prev, {
                    id: 'temp-' + Date.now(),
                    userName: currentUser?.name || currentUser?.email?.split('@')[0] || "Me",
                    userId: currentUser?.id,
                    text: text,
                    createdAt: new Date()
                  }]);
                } catch (err) {
                  console.error("Error sending message", err);
                }
              }}
              style={{ display: 'flex', gap: '8px', minWidth: 0, width: '100%' }}
            >
              <input 
                type="text"
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                placeholder="Message the group…"
                style={{
                  flex: 1,
                  minWidth: 0,
                  width: '100%',
                  background: 'rgba(255,255,255,0.04)',
                  border: '1px solid rgba(255,255,255,0.1)',
                  borderRadius: '20px',
                  padding: '8px 14px',
                  color: '#fff',
                  fontSize: '0.85rem',
                  outline: 'none'
                }}
              />
              <button
                type="submit"
                style={{
                  flexShrink: 0,
                  background: 'linear-gradient(135deg, #f26422 0%, #ff8c53 100%)',
                  border: 'none',
                  color: '#fff',
                  padding: '8px 14px',
                  borderRadius: '20px',
                  fontSize: '0.8rem',
                  fontWeight: 800,
                  cursor: 'pointer'
                }}
              >
                Send
              </button>
            </form>
          </div>
        </div>
      )}



      {/* Styled custom animations */}
      <style dangerouslySetInnerHTML={{__html: `
        @keyframes slideInRight {
          from { transform: translateX(100%); opacity: 0; }
          to { transform: translateX(0); opacity: 1; }
        }
        @keyframes fadeIn {
          from { opacity: 0; transform: scale(0.95); }
          to { opacity: 1; transform: scale(1); }
        }
        @keyframes spinVinyl { 
          0% { transform: rotate(0deg); } 
          100% { transform: rotate(360deg); } 
        }
        @keyframes spinBack { 
          0% { transform: rotate(0deg); } 
          100% { transform: rotate(-360deg); } 
        }
        @keyframes pulse {
          0% { transform: scale(1); box-shadow: 0 0 0 0 rgba(255, 75, 75, 0.4); }
          70% { transform: scale(1.05); box-shadow: 0 0 0 15px rgba(255, 75, 75, 0); }
          100% { transform: scale(1); box-shadow: 0 0 0 0 rgba(255, 75, 75, 0); }
        }
      `}} />
    </div>
    </>
  );
}

// Reusable control button styling
const btnStyle: React.CSSProperties = {
  background: 'transparent',
  border: 'none',
  color: '#fff',
  cursor: 'pointer',
  padding: '5px',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  transition: 'transform 0.1s ease, opacity 0.2s ease',
  opacity: 0.85
};
