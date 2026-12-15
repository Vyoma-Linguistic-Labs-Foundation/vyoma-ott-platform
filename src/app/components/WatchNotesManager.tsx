"use client";

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { FileText, Bookmark, Download, Cloud } from 'lucide-react';
import { useGlobalPlayer } from './GlobalPlayerProvider';
import { formatTimestamp, seekToTimestamp } from '@/lib/timestamps';
import {
  shouldShowVideoBookmarks,
  supportsMediaTimestamps,
  WatchMediaKind,
} from '@/lib/watch-media';
import { showVyomaConfirm } from '@/lib/app-dialog';
import { useViewerKind } from './useAuthStatus';
import InteractiveTimestampText from './InteractiveTimestampText';

interface Bookmark {
  id: string;
  time: number;
  text: string;
}

interface WatchNotesManagerProps {
  courseId: string;
  courseTitle?: string;
  initialNote?: string;
  mediaKind?: WatchMediaKind;
  isLoggedIn?: boolean;
}

export default function WatchNotesManager({
  courseId,
  courseTitle,
  initialNote,
  mediaKind = 'VIDEO',
  isLoggedIn,
}: WatchNotesManagerProps) {
  const router = useRouter();
  const viewer = useViewerKind();
  const signedIn = typeof isLoggedIn === 'boolean' ? isLoggedIn : viewer !== 'guest' && viewer !== null;
  const { currentTime } = useGlobalPlayer();
  const showVideoBookmarks = shouldShowVideoBookmarks(mediaKind);
  const showTimestampTools = supportsMediaTimestamps(mediaKind);
  const [activeTab, setActiveTab] = useState<'notes' | 'bookmarks'>('notes');
  const effectiveTab = showVideoBookmarks ? activeTab : 'notes';
  const [note, setNote] = useState(initialNote || '');
  const [saving, setSaving] = useState(false);
  const [syncStatus, setSyncStatus] = useState<{ text: string; tone: 'info' | 'success' | 'warn' | 'error' } | null>(null);
  
  // Real-time video time synchronization
  const [videoTime, setVideoTime] = useState<number>(0);
  const [bookmarks, setBookmarks] = useState<Bookmark[]>([]);
  const [newBookmarkText, setNewBookmarkText] = useState('');

  // 1. Load notes backup and bookmarks from LocalStorage
  useEffect(() => {
    try {
      const localDraft = localStorage.getItem(`note_backup_${courseId}`);
      if (localDraft && localDraft !== initialNote && localDraft.trim().length > 0) {
        setNote(localDraft);
        setSyncStatus({ text: '🔄 Recovered local draft', tone: 'info' });
      } else {
        setNote(initialNote || '');
      }

      const savedBookmarks = localStorage.getItem(`bookmarks_${courseId}`);
      if (savedBookmarks) {
        setBookmarks(JSON.parse(savedBookmarks));
      } else {
        setBookmarks([]);
      }
    } catch (e) {}
  }, [courseId, initialNote]);

  // 2. Synchronize current playback time from AdaptivePlayer
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleTimeUpdate = (e: Event) => {
      const customEvent = e as CustomEvent;
      if (typeof customEvent.detail?.time === 'number') {
        setVideoTime(customEvent.detail.time);
      }
    };
    window.addEventListener('video-time-update', handleTimeUpdate);
    return () => window.removeEventListener('video-time-update', handleTimeUpdate);
  }, []);

  // Save text note to DB (when signed in) & LocalStorage (always)
  async function saveNote() {
    try {
      localStorage.setItem(`note_backup_${courseId}`, note);
    } catch (e) {}

    if (!signedIn) {
      setSyncStatus({ text: 'Saved locally • Sign in to cloud sync', tone: 'warn' });
      const goLogin = await showVyomaConfirm({
        title: 'Sign In to Cloud Sync',
        message: 'Your study notes are autosaved in this browser. Sign in to sync them to your account across devices.',
        confirmLabel: 'Sign In',
        cancelLabel: 'Keep Local',
      });
      if (goLogin && typeof window !== 'undefined') {
        const redirectPath = `${window.location.pathname}${window.location.search}`;
        window.location.href = `/login?callbackUrl=${encodeURIComponent(redirectPath)}`;
      }
      return;
    }

    setSaving(true);
    setSyncStatus(null);
    try {
      const res = await fetch('/api/notes', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ courseId, content: note })
      });

      if (res.status === 401) {
        setSyncStatus({ text: 'Session expired • Sign in to sync', tone: 'warn' });
        const goLogin = await showVyomaConfirm({
          title: 'Session Expired',
          message: 'Your notes are saved safely on this device. Please sign in again to sync them to the cloud.',
          confirmLabel: 'Sign In',
          cancelLabel: 'Later',
        });
        if (goLogin && typeof window !== 'undefined') {
          const redirectPath = `${window.location.pathname}${window.location.search}`;
          window.location.href = `/login?callbackUrl=${encodeURIComponent(redirectPath)}`;
        }
        return;
      }

      const data = await res.json().catch(() => null);
      if (!res.ok || data?.success === false) {
        setSyncStatus({ text: 'Sync unavailable • Saved locally', tone: 'error' });
        return;
      }

      const timeStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
      setSyncStatus({ text: `✓ Synced ${timeStr}`, tone: 'success' });
      router.refresh();
    } catch {
      setSyncStatus({ text: 'Network error • Saved locally', tone: 'error' });
    } finally {
      setSaving(false);
    }
  }

  function handleNoteChange(val: string) {
    setNote(val);
    try {
      localStorage.setItem(`note_backup_${courseId}`, val);
    } catch (e) {}
  }

  // Manage Bookmarks
  const addBookmark = () => {
    const text = newBookmarkText.trim() || `Bookmark at ${formatTime(videoTime)}`;
    const newBookmark: Bookmark = {
      id: Date.now().toString(),
      time: Math.floor(videoTime),
      text
    };
    const updated = [...bookmarks, newBookmark].sort((a, b) => a.time - b.time);
    setBookmarks(updated);
    localStorage.setItem(`bookmarks_${courseId}`, JSON.stringify(updated));
    setNewBookmarkText('');
  };

  const deleteBookmark = (id: string) => {
    const updated = bookmarks.filter(b => b.id !== id);
    setBookmarks(updated);
    localStorage.setItem(`bookmarks_${courseId}`, JSON.stringify(updated));
  };

  const seekToBookmark = (time: number) => {
    seekToTimestamp(time);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('video-seek-request', { detail: { time } }));
    }
  };

  // Exporter to download styled Markdown Study Cheat Sheet (works anytime, even as a starter template)
  const exportStudyGuide = () => {
    const cleanTitle = (courseTitle || courseId).replace(/&amp;/g, '&').trim();
    const header = `# Vyoma Sanskrit Study Guide & Notes\nCourse: ${cleanTitle}\nExported: ${new Date().toLocaleDateString()}\n\n`;
    const notesSection = `## 📝 General Study Notes\n${note.trim() || "*No notes recorded yet — add your study notes on the course watch page anytime.*"}\n\n`;
    
    let bookmarksSection = '';
    if (showVideoBookmarks) {
      bookmarksSection = `## 🔖 Timestamped Lesson Bookmarks\n`;
      if (bookmarks.length === 0) {
        bookmarksSection += `*No bookmarks saved for this course.*`;
      } else {
        bookmarks.forEach(b => {
          bookmarksSection += `- **[${formatTime(b.time)}]**: ${b.text}\n`;
        });
      }
    }

    const fullMarkdown = `${header}${notesSection}${bookmarksSection}`;
    
    const blob = new Blob([fullMarkdown], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Sanskrit_Study_Guide_${courseId}.md`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    setSyncStatus({ text: hasStudyEntries ? '📄 Study guide exported' : '📄 Starter guide exported', tone: 'success' });
  };

  // Helper to format seconds
  const formatTime = (timeInSeconds: number) => {
    const m = Math.floor(timeInSeconds / 60);
    const s = Math.floor(timeInSeconds % 60);
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  const hasStudyEntries = Boolean(note.trim()) || (showVideoBookmarks && bookmarks.length > 0);
  const notePlaceholder =
    mediaKind === 'EBOOK'
      ? 'Jot down reading notes, page references, shloka verses, or key takeaways from this e-book here...'
      : mediaKind === 'GAME'
        ? 'Jot down activity notes, Sanskrit words, or key takeaways from this interactive game here...'
        : mediaKind === 'AUDIO'
          ? 'Jot down notes, shloka highlights, or key takeaways from this audio lesson here... You can use timestamps like [02:15]!'
          : 'Jot down notes, grammar formulas, or shloka highlights from this class module here... You can use timestamps like [02:15] to create clickable bookmarks!';

  return (
    <div style={{
      background: 'rgba(11, 18, 30, 0.65)',
      backdropFilter: 'blur(30px)',
      border: '1px solid rgba(255, 255, 255, 0.08)',
      borderRadius: '20px',
      padding: '25px',
      boxShadow: '0 20px 50px rgba(0, 0, 0, 0.4)',
      width: '100%',
      marginBottom: '30px'
    }}>
      {/* Tab Switcher Headers */}
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', borderBottom: '1px solid rgba(255, 255, 255, 0.1)', paddingBottom: '12px', marginBottom: '20px', gap: '8px 12px' }}>
        <button
          type="button"
          onClick={() => setActiveTab('notes')}
          style={{
            background: 'transparent',
            border: 'none',
            color: effectiveTab === 'notes' ? '#f26422' : '#8f98a9',
            fontSize: '0.9rem',
            fontWeight: 800,
            cursor: 'pointer',
            padding: '4px 6px',
            whiteSpace: 'nowrap',
            borderBottom: effectiveTab === 'notes' ? '2px solid #f26422' : '2px solid transparent',
            transition: 'all 0.2s'
          }}
        >
          <FileText size={15} style={{ display: 'inline-block', verticalAlign: 'text-bottom', marginRight: '4px' }} /> Study Notes
        </button>
        {showVideoBookmarks && (
          <button
            type="button"
            onClick={() => setActiveTab('bookmarks')}
            style={{
              background: 'transparent',
              border: 'none',
              color: effectiveTab === 'bookmarks' ? '#f26422' : '#8f98a9',
              fontSize: '0.9rem',
              fontWeight: 800,
              cursor: 'pointer',
              padding: '4px 6px',
              whiteSpace: 'nowrap',
              borderBottom: effectiveTab === 'bookmarks' ? '2px solid #f26422' : '2px solid transparent',
              transition: 'all 0.2s'
            }}
          >
            <Bookmark size={15} style={{ display: 'inline-block', verticalAlign: 'text-bottom', marginRight: '4px' }} /> Video Bookmarks ({bookmarks.length})
          </button>
        )}

        <button 
          type="button"
          onClick={exportStudyGuide}
          style={{
            marginLeft: 'auto',
            background: hasStudyEntries ? 'rgba(242, 100, 34, 0.16)' : 'rgba(255, 255, 255, 0.08)',
            border: hasStudyEntries ? '1px solid rgba(242, 100, 34, 0.45)' : '1px solid rgba(255,255,255,0.16)',
            color: '#fff',
            padding: '5px 12px',
            borderRadius: '12px',
            fontSize: '0.75rem',
            fontWeight: 800,
            whiteSpace: 'nowrap',
            cursor: 'pointer',
            transition: 'all 0.2s',
          }}
          title={hasStudyEntries ? 'Export your study guide to Markdown (.md)' : 'Download a starter Study Guide (.md)'}
        >
          <Download size={14} style={{ display: 'inline-block', verticalAlign: 'text-bottom', marginRight: '4px' }} /> Export guide
        </button>
      </div>

      {/* TAB CONTENT: NOTES */}
      {effectiveTab === 'notes' && (
        <div>
          <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '8px 12px', marginBottom: '12px' }}>
            <span style={{ fontSize: '0.75rem', color: '#8f98a9', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.5px', whiteSpace: 'nowrap' }}>
              Notebook desk
            </span>
            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px 10px' }}>
              {showTimestampTools && (
                <button
                  type="button"
                  onClick={() => {
                    const currentSec = Math.floor(currentTime || videoTime || 0);
                    const stamp = `[${formatTimestamp(currentSec)}] `;
                    const updated = note ? `${note}\n${stamp}` : stamp;
                    handleNoteChange(updated);
                  }}
                  style={{
                    background: 'rgba(242, 100, 34, 0.15)',
                    border: '1px solid rgba(242, 100, 34, 0.4)',
                    color: '#f26422',
                    padding: '4px 10px',
                    borderRadius: '6px',
                    fontSize: '0.72rem',
                    fontWeight: 800,
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '4px',
                    whiteSpace: 'nowrap',
                    transition: 'all 0.2s'
                  }}
                  title={
                    mediaKind === 'AUDIO'
                      ? 'Insert current audio timestamp into note'
                      : 'Insert current video timestamp into note'
                  }
                >
                  ⏱️ + Stamp ({formatTimestamp(currentTime || videoTime || 0)})
                </button>
              )}
              <span
                style={{
                  fontSize: '0.72rem',
                  fontWeight: 700,
                  whiteSpace: 'nowrap',
                  color:
                    syncStatus?.tone === 'success'
                      ? '#4ade80'
                      : syncStatus?.tone === 'warn'
                        ? '#fbbf24'
                        : syncStatus?.tone === 'error'
                          ? '#f87171'
                          : '#94a3b8',
                }}
              >
                {saving ? 'Syncing...' : syncStatus ? syncStatus.text : 'Autosaved locally'}
              </span>
            </div>
          </div>

          <textarea
            value={note}
            onChange={(e) => handleNoteChange(e.target.value)}
            placeholder={notePlaceholder}
            style={{
              width: '100%',
              minHeight: '200px',
              background: 'rgba(0, 0, 0, 0.25)',
              border: '1px solid rgba(255, 255, 255, 0.05)',
              borderRadius: '12px',
              color: '#fff',
              padding: '15px',
              fontFamily: 'inherit',
              fontSize: '0.9rem',
              lineHeight: '1.6',
              outline: 'none',
              resize: 'vertical'
            }}
          />

          <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '15px' }}>
            <button
              type="button"
              onClick={saveNote}
              disabled={saving}
              style={{
                background: 'linear-gradient(135deg, #f26422 0%, #ff8c53 100%)',
                color: '#fff',
                border: 'none',
                padding: '8px 20px',
                borderRadius: '8px',
                fontSize: '0.8rem',
                fontWeight: 900,
                cursor: saving ? 'wait' : 'pointer',
                whiteSpace: 'nowrap',
                boxShadow: '0 4px 15px rgba(242,100,34,0.3)'
              }}
            >
              <Cloud size={14} style={{ display: 'inline-block', verticalAlign: 'text-bottom', marginRight: '6px' }} />
              {saving ? 'Syncing…' : signedIn ? 'Cloud Sync' : 'Sign in to Cloud Sync'}
            </button>
          </div>

          {showTimestampTools && note && /(?:\d{1,2}:\d{2})/.test(note) && (
            <div style={{
              marginTop: '15px',
              padding: '12px',
              background: 'rgba(255, 255, 255, 0.02)',
              borderRadius: '8px',
              border: '1px solid rgba(255, 255, 255, 0.05)'
            }}>
              <div style={{ fontSize: '0.75rem', color: '#aaa', fontWeight: 800, marginBottom: '8px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                <span>🎯 Interactive Timestamp Review:</span>
              </div>
              <InteractiveTimestampText text={note} style={{ fontSize: '0.85rem', color: '#ccc' }} />
            </div>
          )}
        </div>
      )}

      {/* TAB CONTENT: BOOKMARKS */}
      {showVideoBookmarks && effectiveTab === 'bookmarks' && (
        <div>
          {/* Add Bookmark form */}
          <div style={{ display: 'flex', gap: '10px', marginBottom: '20px' }}>
            <div style={{ 
              background: 'rgba(0,0,0,0.3)', 
              border: '1px solid rgba(255,255,255,0.06)',
              borderRadius: '8px',
              padding: '8px 12px',
              fontSize: '0.85rem',
              color: '#ffd700',
              fontWeight: 'bold',
              fontFamily: 'monospace',
              display: 'flex',
              alignItems: 'center'
            }}>
              {formatTime(videoTime)}
            </div>
            
            <input
              type="text"
              value={newBookmarkText}
              onChange={(e) => setNewBookmarkText(e.target.value)}
              placeholder="Tag this moment (e.g. Word Meanings start)..."
              style={{
                flex: 1,
                background: 'rgba(0,0,0,0.25)',
                border: '1px solid rgba(255,255,255,0.05)',
                borderRadius: '8px',
                color: '#fff',
                padding: '8px 14px',
                fontSize: '0.85rem',
                outline: 'none'
              }}
            />
            
            <button
              onClick={addBookmark}
              style={{
                background: '#ffd700',
                color: '#000',
                border: 'none',
                borderRadius: '8px',
                padding: '0 16px',
                fontWeight: 950,
                fontSize: '0.8rem',
                cursor: 'pointer',
                boxShadow: '0 4px 10px rgba(255,215,0,0.2)'
              }}
            >
              + Tag
            </button>
          </div>

          {/* Bookmarks list */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', maxHeight: '240px', overflowY: 'auto', paddingRight: '5px' }}>
            {bookmarks.length === 0 ? (
              <div style={{ textAlign: 'center', color: '#555', padding: '20px' }}>
                <span style={{ display: 'block', marginBottom: '8px', opacity: 0.5 }}><Bookmark size={32} /></span>
                <p style={{ margin: 0, fontSize: '0.8rem' }}>No bookmarks saved. Type above and click "+ Tag" to save timestamp bookmarks.</p>
              </div>
            ) : (
              bookmarks.map(b => (
                <div 
                  key={b.id} 
                  style={{ 
                    display: 'flex', 
                    justifyContent: 'space-between', 
                    alignItems: 'center', 
                    background: 'rgba(255,255,255,0.02)',
                    border: '1px solid rgba(255,255,255,0.04)',
                    borderRadius: '10px',
                    padding: '8px 12px',
                    fontSize: '0.85rem',
                    transition: 'all 0.2s'
                  }}
                >
                  <button
                    onClick={() => seekToBookmark(b.time)}
                    style={{
                      background: 'transparent',
                      border: 'none',
                      color: '#fff',
                      textAlign: 'left',
                      cursor: 'pointer',
                      flex: 1,
                      display: 'flex',
                      alignItems: 'center',
                      gap: '10px'
                    }}
                  >
                    <span style={{ color: '#ffd700', fontFamily: 'monospace', fontWeight: 800 }}>[{formatTime(b.time)}]</span>
                    <span style={{ opacity: 0.9 }}>{b.text}</span>
                  </button>

                  <button
                    onClick={() => deleteBookmark(b.id)}
                    style={{
                      background: 'transparent',
                      border: 'none',
                      color: '#ff4444',
                      cursor: 'pointer',
                      fontSize: '0.9rem',
                      padding: '4px'
                    }}
                    title="Delete bookmark"
                  >
                    🗑️
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
