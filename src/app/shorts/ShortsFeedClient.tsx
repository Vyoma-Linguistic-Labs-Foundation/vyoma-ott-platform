"use client";

import { useCallback, useEffect, useRef, useState } from 'react';
import { Play, Pause, Volume2, VolumeX, Heart, Bookmark, BookmarkCheck, Share2, ChevronUp, ChevronDown } from 'lucide-react';
import { rateCourse, toggleWatchlist } from '@/app/actions/ott';
import { RATING } from '@/lib/ratings';
import { loginUrlForAction } from '@/lib/pending-action';
import styles from './ShortsFeed.module.css';

interface Short {
  id: string;
  title: string;
  description: string;
  videoUrl: string;
  thumbnailUrl: string;
  likes: number;
  liked: boolean;
  saved: boolean;
}

const fmtCount = (n: number) => (n >= 1000 ? `${(n / 1000).toFixed(n >= 10000 ? 0 : 1)}K` : String(n));

export default function ShortsFeedClient({ shorts, signedIn }: { shorts: Short[]; signedIn: boolean }) {
  const feedRef = useRef<HTMLDivElement>(null);
  const videoRefs = useRef<(HTMLVideoElement | null)[]>([]);
  const [activeIdx, setActiveIdx] = useState(0);
  const [paused, setPaused] = useState(false);
  const [muted, setMuted] = useState(true); // browsers only autoplay muted video
  const [flash, setFlash] = useState<'play' | 'pause' | null>(null);
  const [progress, setProgress] = useState(0);
  const [state, setState] = useState(() => Object.fromEntries(shorts.map(s => [s.id, { likes: s.likes, liked: s.liked, saved: s.saved }])));
  const [toast, setToast] = useState<string | null>(null);

  const scrollTo = useCallback((idx: number) => {
    const el = feedRef.current?.children[idx] as HTMLElement | undefined;
    el?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
  }, []);

  // Play the clip that is on screen, pause the others
  useEffect(() => {
    const observer = new IntersectionObserver(entries => {
      entries.forEach(entry => {
        const idx = Number((entry.target as HTMLElement).dataset.index);
        const video = videoRefs.current[idx];
        if (!video) return;
        if (entry.isIntersecting) {
          setActiveIdx(idx);
          setPaused(false);
          setProgress(0);
          video.currentTime = 0;
          video.play().catch(() => setPaused(true));
          if (window.location.hash !== `#${shorts[idx].id}`) history.replaceState(null, '', `#${shorts[idx].id}`);
        } else {
          video.pause();
        }
      });
    }, { threshold: 0.6 });
    Array.from(feedRef.current?.children ?? []).forEach(c => observer.observe(c));
    return () => observer.disconnect();
  }, [shorts]);

  // Open a shared link (/shorts#<id>) at that clip
  useEffect(() => {
    const id = decodeURIComponent(window.location.hash.slice(1));
    const idx = shorts.findIndex(s => s.id === id);
    if (idx > 0) requestAnimationFrame(() => scrollTo(idx));
  }, [shorts, scrollTo]);

  useEffect(() => { videoRefs.current.forEach(v => { if (v) v.muted = muted; }); }, [muted, activeIdx]);

  const togglePlay = useCallback(() => {
    const v = videoRefs.current[activeIdx];
    if (!v) return;
    if (v.paused) { v.play().catch(() => {}); setPaused(false); setFlash('play'); }
    else { v.pause(); setPaused(true); setFlash('pause'); }
  }, [activeIdx]);

  useEffect(() => {
    if (!flash) return;
    const t = setTimeout(() => setFlash(null), 600);
    return () => clearTimeout(t);
  }, [flash]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2200);
    return () => clearTimeout(t);
  }, [toast]);

  // Keyboard: Space/K play-pause, M mute, arrows next/previous
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || (e.target as HTMLElement)?.isContentEditable) return;
      if (e.key === ' ' || e.key === 'k') { e.preventDefault(); togglePlay(); }
      else if (e.key === 'm') setMuted(m => !m);
      else if (e.key === 'ArrowDown') { e.preventDefault(); scrollTo(Math.min(activeIdx + 1, shorts.length - 1)); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); scrollTo(Math.max(activeIdx - 1, 0)); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [togglePlay, scrollTo, activeIdx, shorts.length]);

  function goSignIn(action: Parameters<typeof loginUrlForAction>[1]) {
    window.location.assign(loginUrlForAction(`/shorts#${action.courseId}`, action));
  }

  async function like(s: Short) {
    if (!signedIn) return goSignIn({ type: 'rate', courseId: s.id, rating: RATING.LIKE });
    const prev = state[s.id];
    const liked = !prev.liked;
    setState(st => ({ ...st, [s.id]: { ...prev, liked, likes: Math.max(0, prev.likes + (liked ? 1 : -1)) } }));
    const res = await rateCourse(s.id, RATING.LIKE).catch(() => null);
    if (res && res.success && 'likesCount' in res) {
      setState(st => ({ ...st, [s.id]: { ...st[s.id], liked: res.rating === RATING.LIKE || res.rating === RATING.LOVE, likes: res.likesCount ?? st[s.id].likes } }));
    } else if (!res?.success) {
      setState(st => ({ ...st, [s.id]: prev }));
    }
  }

  async function save(s: Short) {
    if (!signedIn) return goSignIn({ type: 'save', courseId: s.id });
    const prev = state[s.id];
    setState(st => ({ ...st, [s.id]: { ...prev, saved: !prev.saved } }));
    const res = await toggleWatchlist(s.id).catch(() => null);
    if (res && res.success) {
      setState(st => ({ ...st, [s.id]: { ...st[s.id], saved: Boolean(res.isAdded) } }));
      setToast(res.isAdded ? 'Saved to My List' : 'Removed from My List');
    } else {
      setState(st => ({ ...st, [s.id]: prev }));
    }
  }

  async function share(s: Short) {
    const url = `${window.location.origin}/shorts#${encodeURIComponent(s.id)}`;
    try {
      if (navigator.share) { await navigator.share({ title: s.title, url }); return; }
      await navigator.clipboard.writeText(url);
      setToast('Link copied');
    } catch { /* share sheet closed */ }
  }

  function seek(e: React.PointerEvent<HTMLDivElement>) {
    const v = videoRefs.current[activeIdx];
    if (!v || !v.duration) return;
    const rect = e.currentTarget.getBoundingClientRect();
    v.currentTime = Math.min(Math.max((e.clientX - rect.left) / rect.width, 0), 1) * v.duration;
  }

  return (
    <div className={styles.wrap}>
      <div ref={feedRef} className={styles.feed} aria-label="Micro Learning clips">
        {shorts.map((s, idx) => {
          const st = state[s.id];
          const near = Math.abs(idx - activeIdx) <= 1;
          return (
            <section key={s.id} id={s.id} data-index={idx} className={styles.slide} aria-label={`${s.title}, clip ${idx + 1} of ${shorts.length}`}>
              <div className={styles.stage}>
                <video
                  ref={el => { videoRefs.current[idx] = el; }}
                  src={near ? s.videoUrl : undefined}
                  poster={s.thumbnailUrl || undefined}
                  className={styles.video}
                  loop
                  playsInline
                  muted={muted}
                  preload={near ? 'auto' : 'none'}
                  onClick={togglePlay}
                  onTimeUpdate={e => { if (idx === activeIdx && e.currentTarget.duration) setProgress(e.currentTarget.currentTime / e.currentTarget.duration); }}
                />

                {/* Tap feedback and paused state */}
                {idx === activeIdx && (flash || paused) && (
                  <div className={`${styles.centerIcon} ${flash ? styles.flash : ''}`} aria-hidden="true">
                    {(flash ?? (paused ? 'pause' : 'play')) === 'pause' ? <Pause size={34} fill="#fff" /> : <Play size={34} fill="#fff" />}
                  </div>
                )}

                <div className={styles.topBar}>
                  <span className={styles.counter}>{idx + 1} / {shorts.length}</span>
                  <div className={styles.topButtons}>
                    <button type="button" className={styles.roundBtn} onClick={togglePlay} aria-label={idx === activeIdx && paused ? 'Play' : 'Pause'}>
                      {idx === activeIdx && paused ? <Play size={18} fill="currentColor" aria-hidden="true" /> : <Pause size={18} fill="currentColor" aria-hidden="true" />}
                    </button>
                    <button type="button" className={styles.roundBtn} onClick={() => setMuted(m => !m)} aria-label={muted ? 'Unmute' : 'Mute'} aria-pressed={!muted}>
                      {muted ? <VolumeX size={18} aria-hidden="true" /> : <Volume2 size={18} aria-hidden="true" />}
                    </button>
                  </div>
                </div>

                {idx === activeIdx && muted && !paused && (
                  <button type="button" className={styles.unmuteHint} onClick={() => setMuted(false)}>
                    <VolumeX size={15} aria-hidden="true" /> Tap for sound
                  </button>
                )}

                <div className={styles.info}>
                  <h2 className={styles.title}>{s.title}</h2>
                  {s.description && <p className={styles.desc}>{s.description}</p>}
                </div>

                <div
                  className={styles.progress}
                  role="slider"
                  aria-label="Seek"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={idx === activeIdx ? Math.round(progress * 100) : 0}
                  tabIndex={-1}
                  onPointerDown={seek}
                >
                  <div style={{ transform: `scaleX(${idx === activeIdx ? progress : 0})` }} />
                </div>
              </div>

              <div className={styles.rail}>
                <button type="button" className={`${styles.railBtn} ${st.liked ? styles.liked : ''}`} onClick={() => like(s)} aria-pressed={st.liked} aria-label={st.liked ? 'Unlike' : 'Like'}>
                  <span><Heart size={24} fill={st.liked ? 'currentColor' : 'none'} aria-hidden="true" /></span>
                  <small>{st.likes > 0 ? fmtCount(st.likes) : 'Like'}</small>
                </button>
                <button type="button" className={`${styles.railBtn} ${st.saved ? styles.saved : ''}`} onClick={() => save(s)} aria-pressed={st.saved} aria-label={st.saved ? 'Remove from My List' : 'Save to My List'}>
                  <span>{st.saved ? <BookmarkCheck size={24} aria-hidden="true" /> : <Bookmark size={24} aria-hidden="true" />}</span>
                  <small>{st.saved ? 'Saved' : 'Save'}</small>
                </button>
                <button type="button" className={styles.railBtn} onClick={() => share(s)} aria-label="Share">
                  <span><Share2 size={22} aria-hidden="true" /></span>
                  <small>Share</small>
                </button>
              </div>
            </section>
          );
        })}
      </div>

      <div className={styles.navArrows}>
        <button type="button" className={styles.roundBtn} onClick={() => scrollTo(Math.max(activeIdx - 1, 0))} disabled={activeIdx === 0} aria-label="Previous clip">
          <ChevronUp size={22} aria-hidden="true" />
        </button>
        <button type="button" className={styles.roundBtn} onClick={() => scrollTo(Math.min(activeIdx + 1, shorts.length - 1))} disabled={activeIdx === shorts.length - 1} aria-label="Next clip">
          <ChevronDown size={22} aria-hidden="true" />
        </button>
      </div>

      {toast && <div className={styles.toast} role="status">{toast}</div>}
    </div>
  );
}
