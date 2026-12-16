"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { NotebookPen, Bookmark, Download, Clock, Trash2, Check, CloudOff, Loader2, AlertTriangle, Plus } from 'lucide-react';
import { useGlobalPlayer } from './GlobalPlayerProvider';
import { formatTimestamp, parseTimestamp, seekToTimestamp, TIMESTAMP_REGEX } from '@/lib/timestamps';
import { shouldShowVideoBookmarks, supportsMediaTimestamps, WatchMediaKind } from '@/lib/watch-media';
import { useViewerKind } from './useAuthStatus';
import ui from './watch-ui.module.css';

interface Moment { id: string; time: number; text: string }

interface WatchNotesManagerProps {
  courseId: string;
  courseTitle?: string;
  initialNote?: string;
  mediaKind?: WatchMediaKind;
  isLoggedIn?: boolean;
}

type SaveState = 'idle' | 'saving' | 'saved' | 'local' | 'error';

const AUTOSAVE_MS = 1200;

/**
 * Notes for a course, beside the player.
 * - Notes: typed text, kept in this browser straight away and, when signed in, saved to the
 *   account automatically a moment after you stop typing (no Save button to forget).
 *   "Add time" inserts the current play time, e.g. [02:15]; times in the note become jump links.
 * - Bookmarks (video/audio): named points in the lesson you can jump back to (kept in this browser).
 */
export default function WatchNotesManager({ courseId, courseTitle, initialNote, mediaKind = 'VIDEO', isLoggedIn }: WatchNotesManagerProps) {
  const viewer = useViewerKind();
  const signedIn = typeof isLoggedIn === 'boolean' ? isLoggedIn : viewer !== 'guest' && viewer !== null;
  const { currentTime } = useGlobalPlayer();
  const showMoments = shouldShowVideoBookmarks(mediaKind);
  const timeTools = supportsMediaTimestamps(mediaKind);

  const [tab, setTab] = useState<'notes' | 'moments'>('notes');
  const [note, setNote] = useState(initialNote || '');
  const [saveState, setSaveState] = useState<SaveState>('idle');
  const [savedAt, setSavedAt] = useState<string>('');
  const [videoTime, setVideoTime] = useState(0);
  const [moments, setMoments] = useState<Moment[]>([]);
  const [momentName, setMomentName] = useState('');
  const textRef = useRef<HTMLTextAreaElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastSaved = useRef(initialNote || '');

  const noteKey = `note_backup_${courseId}`;
  const momentsKey = `bookmarks_${courseId}`;
  const now = Math.floor(currentTime || videoTime || 0);

  // Restore a newer draft from this browser, and saved moments
  useEffect(() => {
    try {
      const draft = localStorage.getItem(noteKey);
      if (draft && draft.trim() && draft !== initialNote) setNote(draft);
      const raw = localStorage.getItem(momentsKey);
      setMoments(raw ? JSON.parse(raw) : []);
    } catch { /* storage blocked */ }
  }, [noteKey, momentsKey, initialNote]);

  useEffect(() => {
    const onTime = (e: Event) => {
      const t = (e as CustomEvent).detail?.time;
      if (typeof t === 'number') setVideoTime(t);
    };
    window.addEventListener('video-time-update', onTime);
    return () => window.removeEventListener('video-time-update', onTime);
  }, []);

  const saveToAccount = useCallback(async (content: string) => {
    if (!signedIn) { setSaveState('local'); return; }
    if (content === lastSaved.current) { setSaveState('saved'); return; }
    setSaveState('saving');
    try {
      const res = await fetch('/api/notes', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ courseId, content }),
      });
      const data = await res.json().catch(() => null);
      if (res.status === 401) { setSaveState('local'); return; }
      if (!res.ok || data?.success === false) { setSaveState('error'); return; }
      lastSaved.current = content;
      setSavedAt(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
      setSaveState('saved');
    } catch {
      setSaveState('error');
    }
  }, [courseId, signedIn]);

  function onChange(value: string) {
    setNote(value);
    try { localStorage.setItem(noteKey, value); } catch { /* storage blocked */ }
    if (timer.current) clearTimeout(timer.current);
    if (!signedIn) { setSaveState('local'); return; }
    setSaveState('idle');
    timer.current = setTimeout(() => saveToAccount(value), AUTOSAVE_MS);
  }

  // Save straight away when leaving the page or the box
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);
  function flush() {
    if (timer.current) { clearTimeout(timer.current); timer.current = null; saveToAccount(note); }
  }

  function addTime() {
    const stamp = `[${formatTimestamp(now)}] `;
    const el = textRef.current;
    const start = el?.selectionStart ?? note.length;
    const end = el?.selectionEnd ?? note.length;
    const prefix = start > 0 && note[start - 1] !== '\n' ? '\n' : '';
    const next = note.slice(0, start) + prefix + stamp + note.slice(end);
    onChange(next);
    requestAnimationFrame(() => {
      if (!el) return;
      const pos = start + prefix.length + stamp.length;
      el.focus();
      el.setSelectionRange(pos, pos);
    });
  }

  function jump(seconds: number) {
    seekToTimestamp(seconds);
    window.dispatchEvent(new CustomEvent('video-seek-request', { detail: { time: seconds } }));
  }

  // Times written in the note, as jump links
  const noteTimes = useMemo(() => {
    if (!timeTools) return [] as { label: string; seconds: number }[];
    const seen = new Set<string>();
    const out: { label: string; seconds: number }[] = [];
    for (const m of note.matchAll(new RegExp(TIMESTAMP_REGEX.source, 'g'))) {
      const label = m[1];
      const seconds = parseTimestamp(label);
      if (seconds !== null && !seen.has(label)) { seen.add(label); out.push({ label, seconds }); }
    }
    return out.slice(0, 12);
  }, [note, timeTools]);

  function persistMoments(list: Moment[]) {
    setMoments(list);
    try { localStorage.setItem(momentsKey, JSON.stringify(list)); } catch { /* storage blocked */ }
  }
  function addMoment() {
    const text = momentName.trim() || `Bookmark at ${formatTimestamp(now)}`;
    persistMoments([...moments, { id: String(Date.now()), time: now, text }].sort((a, b) => a.time - b.time));
    setMomentName('');
  }

  function download() {
    const name = (courseTitle || courseId).replace(/&amp;/g, '&').trim();
    let md = `# ${name}: my notes\n_Downloaded ${new Date().toLocaleDateString()} from Vyoma_\n\n## Notes\n${note.trim() || '_No notes yet._'}\n`;
    if (showMoments && moments.length) md += `\n## Bookmarks\n${moments.map(m => `- [${formatTimestamp(m.time)}] ${m.text}`).join('\n')}\n`;
    const url = URL.createObjectURL(new Blob([md], { type: 'text/markdown;charset=utf-8' }));
    const a = Object.assign(document.createElement('a'), { href: url, download: `${name.replace(/[^\w-]+/g, '-').slice(0, 60) || 'notes'}-notes.md` });
    document.body.appendChild(a); a.click(); a.remove();
    URL.revokeObjectURL(url);
  }

  const signInHref = typeof window !== 'undefined'
    ? `/login?redirect=${encodeURIComponent(window.location.pathname + window.location.search)}`
    : '/login';

  const status = (() => {
    if (!signedIn) return <span className={`${ui.status} ${ui.statusWarn}`}><CloudOff size={13} aria-hidden="true" /> On this device only</span>;
    switch (saveState) {
      case 'saving': return <span className={ui.status}><Loader2 size={13} className="spin-icon" aria-hidden="true" /> Saving…</span>;
      case 'saved': return <span className={`${ui.status} ${ui.statusOk}`}><Check size={13} aria-hidden="true" /> Saved{savedAt ? ` ${savedAt}` : ''}</span>;
      case 'error': return (
        <span className={`${ui.status} ${ui.statusErr}`}>
          <AlertTriangle size={13} aria-hidden="true" /> Couldn&apos;t save.{' '}
          <button type="button" className={ui.link} style={{ background: 'none', border: 'none', padding: 0, cursor: 'pointer', font: 'inherit' }} onClick={() => saveToAccount(note)}>Try again</button>
        </span>
      );
      default: return <span className={ui.status}>Saves automatically</span>;
    }
  })();

  const placeholder = mediaKind === 'EBOOK'
    ? 'Write a note… a verse or page to come back to'
    : mediaKind === 'GAME'
      ? 'Write a note… new words from this game'
      : 'Write a note… use "Add time" to mark where you are';

  return (
    <section className={ui.panel} aria-labelledby="notes-title">
      <div className={ui.panelHead}>
        <h2 id="notes-title" className={ui.panelTitle}><NotebookPen size={18} aria-hidden="true" /> My notes</h2>
        <button type="button" className={ui.iconBtn} onClick={download} title="Download notes" aria-label="Download notes">
          <Download size={17} aria-hidden="true" />
        </button>
      </div>

      {showMoments && (
        <div className={ui.tabs} role="tablist" aria-label="Notes and bookmarks" style={{ marginBottom: 12 }}>
          <button type="button" role="tab" className={ui.tab} aria-selected={tab === 'notes'} onClick={() => setTab('notes')}>Notes</button>
          <button type="button" role="tab" className={ui.tab} aria-selected={tab === 'moments'} onClick={() => setTab('moments')}>
            Bookmarks{moments.length ? ` (${moments.length})` : ''}
          </button>
        </div>
      )}

      {(!showMoments || tab === 'notes') ? (
        <div role={showMoments ? 'tabpanel' : undefined}>
          <textarea
            ref={textRef}
            className={ui.textarea}
            value={note}
            onChange={e => onChange(e.target.value)}
            onBlur={flush}
            placeholder={placeholder}
            aria-label="Your notes for this course"
          />
          <div className={ui.row} style={{ justifyContent: 'space-between', marginTop: 8 }}>
            {status}
            {timeTools && (
              <button type="button" className={`${ui.btn} ${ui.btnSmall}`} onClick={addTime} title="Insert the current play time">
                <Clock size={14} aria-hidden="true" /> Add time {formatTimestamp(now)}
              </button>
            )}
          </div>
          {noteTimes.length > 0 && (
            <div className={ui.row} style={{ marginTop: 10, gap: 6 }} aria-label="Jump to a time from your notes">
              {noteTimes.map(t => (
                <button key={t.label} type="button" className={ui.chip} onClick={() => jump(t.seconds)} title={`Jump to ${t.label}`}>{t.label}</button>
              ))}
            </div>
          )}
          {!signedIn && (
            <p className={ui.hint} style={{ marginTop: 10 }}>
              Notes stay in this browser. <a className={ui.link} href={signInHref}>Sign in</a> to keep them on every device.
            </p>
          )}
        </div>
      ) : (
        <div role="tabpanel">
          <div className={ui.row} style={{ flexWrap: 'nowrap', marginBottom: 10 }}>
            <input
              className={ui.input}
              value={momentName}
              onChange={e => setMomentName(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter') addMoment(); }}
              placeholder="Name this bookmark"
              aria-label="Bookmark name"
            />
            <button type="button" className={`${ui.btn} ${ui.btnSmall} ${ui.btnPrimary}`} onClick={addMoment}>
              <Plus size={14} aria-hidden="true" /> {formatTimestamp(now)}
            </button>
          </div>
          {moments.length === 0 ? (
            <div className={ui.empty}>
              <Bookmark size={20} aria-hidden="true" style={{ marginBottom: 6 }} /><br />
              Mark important points in the lesson and jump back to them later.
            </div>
          ) : (
            <ul className={ui.list}>
              {moments.map(m => (
                <li key={m.id} className={ui.listItem}>
                  <button type="button" className={ui.chip} onClick={() => jump(m.time)} title={`Jump to ${formatTimestamp(m.time)}`}>{formatTimestamp(m.time)}</button>
                  <span className={ui.listText}>{m.text}</span>
                  <button type="button" className={ui.iconBtn} onClick={() => persistMoments(moments.filter(x => x.id !== m.id))} aria-label={`Delete bookmark ${m.text}`}>
                    <Trash2 size={15} aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          )}
          <p className={ui.hint} style={{ marginTop: 10 }}>Bookmarks are kept in this browser.</p>
        </div>
      )}
    </section>
  );
}
