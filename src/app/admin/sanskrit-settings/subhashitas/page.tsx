'use client';

import React, { useState, useEffect, useMemo } from 'react';
import {
  getAllSubhashitas,
  deleteSubhashita,
  createSubhashita,
  updateSubhashita,
  updateSubhashitaSchedule,
  toggleSubhashitaStatus,
  uploadSubhashitasCSV,
} from '@/app/actions/subhashitas';
import {
  formatTime12h,
  isSubhashitaLiveAt,
  normalizeScheduledTime,
  normalizeSubhashitaStatus,
  type SubhashitaStatus,
} from '@/lib/subhashita-schedule';
import IstTimePicker from '@/app/admin/components/IstTimePicker';
import SubhashitaCalendar, { type CalendarSubhashitaItem } from './SubhashitaCalendar';
import { showVyomaConfirm } from '@/lib/app-dialog';
import Link from 'next/link';
import EmojiIcon from '@/app/components/EmojiIcon';

interface SubhashitaWord {
  word: string;
  meaning: string;
}

type SubhashitaType = CalendarSubhashitaItem;

export default function SubhashitasPage() {
  const [subhashitas, setSubhashitas] = useState<SubhashitaType[]>([]);
  const [loading, setLoading] = useState(true);
  const [authorized, setAuthorized] = useState<boolean | null>(null);

  const [activeTab, setActiveTab] = useState<'list' | 'add' | 'bulk'>('list');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'PUBLISHED' | 'DRAFT' | 'SCHEDULED'>('ALL');
  const [calendarFilterDate, setCalendarFilterDate] = useState('');

  // Create / Edit Form State
  const [editingId, setEditingId] = useState<string | null>(null);
  const [sanskrit, setSanskrit] = useState('');
  const [transliteration, setTransliteration] = useState('');
  const [translation, setTranslation] = useState('');
  const [source, setSource] = useState('');
  const [status, setStatus] = useState<SubhashitaStatus>('PUBLISHED');
  const [scheduledDate, setScheduledDate] = useState('');
  const [scheduledTime, setScheduledTime] = useState('06:00');
  const [words, setWords] = useState<SubhashitaWord[]>([{ word: '', meaning: '' }]);

  // Bulk Import State
  const [csvText, setCsvText] = useState('');
  const [csvFile, setCsvFile] = useState<File | null>(null);
  const [importing, setImporting] = useState(false);

  const [actionInProgress, setActionInProgress] = useState<string | null>(null);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const todayIst = useMemo(
    () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }),
    []
  );

  const [nowTick, setNowTick] = useState<Date>(() => new Date());

  async function loadData() {
    setLoading(true);
    try {
      const data = await getAllSubhashitas();
      setSubhashitas(data as any);
      setNowTick(new Date());
      setAuthorized(true);
    } catch (err) {
      console.error(err);
      setAuthorized(false);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadData();
    const tick = setInterval(() => {
      setNowTick(new Date());
    }, 15_000);
    return () => clearInterval(tick);
  }, []);

  const resetForm = () => {
    setEditingId(null);
    setSanskrit('');
    setTransliteration('');
    setTranslation('');
    setSource('');
    setStatus('PUBLISHED');
    setScheduledDate('');
    setScheduledTime('06:00');
    setWords([{ word: '', meaning: '' }]);
  };

  const startEdit = (shloka: SubhashitaType) => {
    let parsedWords: SubhashitaWord[] = [];
    try {
      parsedWords = JSON.parse(shloka.wordsJson || '[]');
    } catch {}
    setEditingId(shloka.id);
    setSanskrit(shloka.sanskrit || '');
    setTransliteration(shloka.transliteration || '');
    setTranslation(shloka.translation || '');
    setSource(shloka.source || '');
    setStatus(normalizeSubhashitaStatus(shloka.status));
    setScheduledDate(shloka.scheduledDate || '');
    setScheduledTime(normalizeScheduledTime(shloka.scheduledTime) || '06:00');
    setWords(parsedWords.length > 0 ? parsedWords : [{ word: '', meaning: '' }]);
    setMessage(null);
    setActiveTab('add');
  };

  const handleQuickCreateForDate = (
    dateStr: string,
    defaultStatus: SubhashitaStatus,
    defaultTime: string
  ) => {
    resetForm();
    setStatus(defaultStatus);
    setScheduledDate(dateStr);
    setScheduledTime(defaultTime || '06:00');
    setMessage(null);
    setActiveTab('add');
  };

  const handleUpdateSchedule = async (
    id: string,
    payload: { status: SubhashitaStatus; scheduledDate: string | null; scheduledTime: string | null }
  ) => {
    setActionInProgress(id);
    setMessage(null);
    try {
      const res = await updateSubhashitaSchedule(id, payload);
      if (res.success) {
        setMessage({
          type: 'success',
          text: payload.scheduledDate
            ? `Saved as ${payload.status} for ${payload.scheduledDate}${payload.scheduledTime ? ` at ${formatTime12h(payload.scheduledTime)} IST` : ''}.`
            : 'Removed from calendar and moved to Drafts.',
        });
        await loadData();
      } else {
        setMessage({ type: 'error', text: res.error || 'Failed to update schedule.' });
      }
    } catch (err: any) {
      setMessage({ type: 'error', text: err.message || 'Failed to update schedule.' });
    } finally {
      setActionInProgress(null);
    }
  };

  const addWordRow = () => setWords((prev) => [...prev, { word: '', meaning: '' }]);
  const removeWordRow = (index: number) => setWords((prev) => prev.filter((_, i) => i !== index));
  const handleWordChange = (index: number, field: 'word' | 'meaning', val: string) => {
    setWords((prev) => prev.map((item, i) => (i === index ? { ...item, [field]: val } : item)));
  };

  const handleManualSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sanskrit.trim() || !transliteration.trim() || !translation.trim()) {
      setMessage({ type: 'error', text: 'Sanskrit, transliteration, and translation are required.' });
      return;
    }

    if (status === 'SCHEDULED' && !scheduledDate.trim()) {
      setMessage({ type: 'error', text: 'Please select a Scheduled Publish Date.' });
      return;
    }

    setActionInProgress(editingId ? 'edit' : 'add');
    setMessage(null);

    try {
      const cleanDate = scheduledDate.trim() || null;
      const normalizedTime = normalizeScheduledTime(scheduledTime) || '06:00';
      const payload = {
        sanskrit,
        transliteration,
        translation,
        source,
        words: words.filter((w) => w.word.trim()),
        status,
        scheduledDate: cleanDate,
        scheduledTime: normalizedTime,
      };

      const res = editingId
        ? await updateSubhashita(editingId, payload)
        : await createSubhashita(payload);

      if (res.success) {
        setMessage({
          type: 'success',
          text: editingId
            ? cleanDate
              ? `Shloka updated (${status} for ${cleanDate} at ${formatTime12h(normalizedTime)} IST)!`
              : `Shloka updated (${formatTime12h(normalizedTime)} IST)!`
            : status === 'DRAFT'
            ? 'Shloka saved to Drafts!'
            : status === 'SCHEDULED'
            ? `Shloka scheduled for ${cleanDate} at ${formatTime12h(normalizedTime)} IST!`
            : cleanDate
            ? `Shloka published live for ${cleanDate} at ${formatTime12h(normalizedTime)} IST!`
            : 'Shloka published live!',
        });
        resetForm();
        await loadData();
        setActiveTab('list');
      } else {
        setMessage({ type: 'error', text: res.error || 'Failed to save Shloka.' });
      }
    } catch (err: any) {
      setMessage({ type: 'error', text: err.message || 'An error occurred' });
    } finally {
      setActionInProgress(null);
    }
  };

  const handleToggleStatus = async (shloka: SubhashitaType) => {
    const nextStatus = shloka.status === 'DRAFT' ? 'PUBLISHED' : 'DRAFT';
    setActionInProgress(shloka.id);
    try {
      const res = await toggleSubhashitaStatus(shloka.id, nextStatus);
      if (res.success) {
        setMessage({
          type: 'success',
          text: `Shloka moved to ${nextStatus === 'DRAFT' ? 'Drafts' : 'Published'}.`,
        });
        await loadData();
      } else {
        setMessage({ type: 'error', text: res.error || 'Failed to change status.' });
      }
    } finally {
      setActionInProgress(null);
    }
  };

  const handleBulkSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!csvFile && !csvText.trim()) {
      setMessage({ type: 'error', text: 'Please select a CSV/Word (.docx)/TXT file or paste CSV data.' });
      return;
    }

    setImporting(true);
    setMessage(null);

    try {
      const fd = new FormData();
      if (csvFile) fd.append('csvFile', csvFile);
      if (csvText) fd.append('csvText', csvText);

      const res: any = await uploadSubhashitasCSV(fd);
      if (res.success) {
        let msg = `Successfully imported ${res.count} Shlokas!`;
        if (res.errors && res.errors.length > 0) {
          msg += ` (${res.errors.length} rows skipped)`;
        }
        setMessage({ type: 'success', text: msg });
        setCsvText('');
        setCsvFile(null);
        const fileInput = document.getElementById('csvFileInput') as HTMLInputElement;
        if (fileInput) fileInput.value = '';
        await loadData();
        setActiveTab('list');
      } else {
        setMessage({ type: 'error', text: res.error || 'Import failed.' });
      }
    } catch (err: any) {
      setMessage({ type: 'error', text: err.message || 'Upload error' });
    } finally {
      setImporting(false);
    }
  };

  const handleDelete = async (id: string) => {
    const confirmed = await showVyomaConfirm({
      title: 'Delete Shloka',
      message: 'Are you sure you want to delete this Shloka permanently?',
      variant: 'error',
      confirmLabel: 'Delete',
    });
    if (!confirmed) return;
    setActionInProgress(id);
    try {
      const res = await deleteSubhashita(id);
      if (res.success) {
        setMessage({ type: 'success', text: 'Shloka deleted.' });
        setSubhashitas((prev) => prev.filter((item) => item.id !== id));
      } else {
        setMessage({ type: 'error', text: res.error || 'Delete failed.' });
      }
    } catch (err: any) {
      setMessage({ type: 'error', text: err.message || 'Delete error' });
    } finally {
      setActionInProgress(null);
    }
  };

  const filteredShlokas = useMemo(() => {
    return subhashitas.filter((item) => {
      const itemStatus = normalizeSubhashitaStatus(item.status);
      if (statusFilter === 'PUBLISHED' && !isSubhashitaLiveAt(item, nowTick)) return false;
      if (statusFilter === 'DRAFT' && itemStatus !== 'DRAFT') return false;
      if (statusFilter === 'SCHEDULED' && itemStatus !== 'SCHEDULED' && !item.scheduledDate) return false;
      if (calendarFilterDate && item.scheduledDate !== calendarFilterDate) return false;
      return true;
    });
  }, [subhashitas, statusFilter, calendarFilterDate, nowTick]);

  const scheduledItems = useMemo(
    () =>
      subhashitas
        .filter((s) => normalizeSubhashitaStatus(s.status) === 'SCHEDULED' || Boolean(s.scheduledDate))
        .sort((a, b) => (a.scheduledDate || '').localeCompare(b.scheduledDate || '')),
    [subhashitas]
  );

  const publishedCount = subhashitas.filter((s) => isSubhashitaLiveAt(s, nowTick)).length;
  const draftCount = subhashitas.filter((s) => normalizeSubhashitaStatus(s.status) === 'DRAFT').length;

  if (authorized === false) {
    return (
      <div style={{ padding: '40px', textAlign: 'center', color: '#fff' }}>
        <h2 style={{ color: '#ff4d4f' }}>Access Denied</h2>
        <p style={{ marginTop: '10px', color: '#aaa' }}>Admin access required for Shloka management actions.</p>
        <Link href="/admin" style={{ color: '#ff8c00', display: 'inline-block', marginTop: '20px' }}>
          ← Return to Admin
        </Link>
      </div>
    );
  }

  return (
    <div style={{ paddingBottom: '60px', color: '#fff', fontFamily: 'var(--font-geist-sans), sans-serif' }}>
      <style
        dangerouslySetInnerHTML={{
          __html: `
        .shloka-card {
          transition: all 0.25s cubic-bezier(0.25, 0.8, 0.25, 1);
        }
        .shloka-card:hover {
          transform: translateY(-3px);
          border-color: rgba(242, 100, 34, 0.35);
          box-shadow: 0 12px 30px rgba(0, 0, 0, 0.5);
        }
        .action-delete-btn:hover:not(:disabled) {
          background: rgba(255, 77, 79, 0.2) !important;
          border-color: rgba(255, 77, 79, 0.6) !important;
        }
        .tab-btn:hover {
          background: rgba(255,255,255,0.08) !important;
          color: #fff !important;
        }
        .action-add-row-btn:hover {
          background: rgba(255,255,255,0.1) !important;
          border-color: rgba(255,255,255,0.2) !important;
        }
      `,
        }}
      />

      {/* HEADER */}
      <div
        className="admin-header"
        style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', marginBottom: '30px', flexWrap: 'wrap', gap: '15px' }}
      >
        <div>
          <h1 className="admin-title" style={{ fontSize: '2.4rem', fontWeight: '900', letterSpacing: '-0.5px' }}>
            Shloka / Subhashita Library
          </h1>
          <p style={{ color: '#888', marginTop: '4px' }}>
            Edit, save as Draft, schedule via Calendar Date, or bulk upload Shlokas for the homepage widget.
          </p>
        </div>
        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
          <Link
            href="/admin/sanskrit-settings/memorizer"
            className="btn"
            style={{
              background: 'rgba(59,130,246,0.12)',
              border: '1px solid rgba(59,130,246,0.3)',
              color: '#93c5fd',
              textDecoration: 'none',
            }}
          >
            <EmojiIcon char="🎮" /> Memorizer Shloka Pool →
          </Link>
          <Link
            href="/admin/sanskrit-settings"
            className="btn"
            style={{
              background: 'rgba(255,255,255,0.05)',
              border: '1px solid rgba(255,255,255,0.1)',
              color: '#fff',
              textDecoration: 'none',
            }}
          >
            ← Back to Sanskrit Hub
          </Link>
        </div>
      </div>

      {/* FEEDBACK MESSAGE */}
      {message && (
        <div
          className="admin-alert"
          style={{
            background: message.type === 'success' ? 'rgba(70, 211, 105, 0.12)' : 'rgba(255, 77, 79, 0.12)',
            borderColor: message.type === 'success' ? 'rgba(70, 211, 105, 0.4)' : 'rgba(255, 77, 79, 0.4)',
            color: message.type === 'success' ? '#46d369' : '#ff4d4f',
          }}
        >
          <span><EmojiIcon char={message.type === 'success' ? '✅' : '⚠️'} /></span>
          <span>{message.text}</span>
        </div>
      )}

      {/* TABS BAR */}
      <div
        style={{
          display: 'flex',
          gap: '10px',
          marginBottom: '24px',
          borderBottom: '1px solid rgba(255,255,255,0.06)',
          paddingBottom: '16px',
          flexWrap: 'wrap',
        }}
      >
        <button
          onClick={() => setActiveTab('list')}
          className={`btn ${activeTab === 'list' ? 'btn-primary' : 'tab-btn'}`}
          style={{
            background: activeTab === 'list' ? undefined : 'rgba(255,255,255,0.03)',
            color: activeTab === 'list' ? undefined : '#94a3b8',
            border: activeTab === 'list' ? undefined : '1px solid rgba(255,255,255,0.05)',
          }}
        >
          <EmojiIcon char="📜" /> Shloka Library ({subhashitas.length})
        </button>
        <button
          onClick={() => {
            resetForm();
            setActiveTab('add');
          }}
          className={`btn ${activeTab === 'add' ? 'btn-primary' : 'tab-btn'}`}
          style={{
            background: activeTab === 'add' ? undefined : 'rgba(255,255,255,0.03)',
            color: activeTab === 'add' ? undefined : '#94a3b8',
            border: activeTab === 'add' ? undefined : '1px solid rgba(255,255,255,0.05)',
          }}
        >
          {editingId ? 'Editing Shloka' : 'Add Manually'}
        </button>
        <button
          onClick={() => setActiveTab('bulk')}
          className={`btn ${activeTab === 'bulk' ? 'btn-primary' : 'tab-btn'}`}
          style={{
            background: activeTab === 'bulk' ? undefined : 'rgba(255,255,255,0.03)',
            color: activeTab === 'bulk' ? undefined : '#94a3b8',
            border: activeTab === 'bulk' ? undefined : '1px solid rgba(255,255,255,0.05)',
          }}
        >
          <EmojiIcon char="📥" /> Bulk Import (CSV / Word)
        </button>
      </div>

      {/* TAB CONTENT: LIBRARY LIST & EMBEDDED CALENDAR SCHEDULER */}
      {activeTab === 'list' && (
        <>
          <SubhashitaCalendar
            items={subhashitas}
            todayIst={todayIst}
            selectedDateFilter={calendarFilterDate}
            onSelectDateFilter={setCalendarFilterDate}
            onQuickCreateForDate={handleQuickCreateForDate}
            onEditFull={startEdit}
            onUpdateSchedule={handleUpdateSchedule}
            busyId={actionInProgress}
          />

          {/* Filter + Calendar Scheduler Controls */}
          <div
            className="admin-card"
            style={{
              padding: '18px 22px',
              marginBottom: '20px',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: '14px',
            }}
          >
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              {[
                { key: 'ALL', label: `All (${subhashitas.length})` },
                { key: 'PUBLISHED', label: `Published (${publishedCount})` },
                { key: 'DRAFT', label: `Drafts (${draftCount})` },
                { key: 'SCHEDULED', label: `Calendar Scheduled (${scheduledItems.length})` },
              ].map((pill) => (
                <button
                  key={pill.key}
                  type="button"
                  onClick={() => setStatusFilter(pill.key as any)}
                  style={{
                    padding: '7px 14px',
                    borderRadius: '999px',
                    border:
                      statusFilter === pill.key
                        ? '1px solid #f26422'
                        : '1px solid rgba(255,255,255,0.1)',
                    background:
                      statusFilter === pill.key ? 'rgba(242,100,34,0.18)' : 'rgba(255,255,255,0.03)',
                    color: statusFilter === pill.key ? '#ff9d70' : '#cbd5e1',
                    fontSize: '0.8rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  {pill.label}
                </button>
              ))}
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
              <label style={{ fontSize: '0.8rem', color: '#94a3b8', fontWeight: 700 }}>
                <EmojiIcon char="📅" /> Calendar Date Filter:
              </label>
              <input
                type="date"
                value={calendarFilterDate}
                onChange={(e) => setCalendarFilterDate(e.target.value)}
                style={{
                  background: '#0f172a',
                  border: '1px solid rgba(255,255,255,0.15)',
                  borderRadius: '8px',
                  color: '#fff',
                  padding: '6px 10px',
                  fontSize: '0.82rem',
                }}
              />
              {calendarFilterDate && (
                <button
                  type="button"
                  onClick={() => setCalendarFilterDate('')}
                  style={{
                    background: 'rgba(255,255,255,0.08)',
                    border: 'none',
                    color: '#fff',
                    padding: '6px 10px',
                    borderRadius: '6px',
                    fontSize: '0.75rem',
                    cursor: 'pointer',
                  }}
                >
                  Clear
                </button>
              )}
            </div>
          </div>

          {/* Library Cards */}

          {loading ? (
            <div style={{ textAlign: 'center', padding: '40px', color: '#888' }}><EmojiIcon char="⏱" /> Loading Shloka Library...</div>
          ) : filteredShlokas.length === 0 ? (
            <div className="admin-card" style={{ textAlign: 'center', padding: '60px 20px', color: '#888' }}>
              <span style={{ fontSize: '3rem', display: 'block', marginBottom: '15px' }}><EmojiIcon char="📭" /></span>
              <h3 style={{ fontSize: '1.2rem', color: '#ccc', fontWeight: 'bold' }}>No matching Shlokas found</h3>
              <p style={{ marginTop: '5px', fontSize: '0.9rem' }}>
                Adjust filters above or use &quot;Add Manually&quot; / &quot;Bulk Import&quot; to add Shlokas.
              </p>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
              {filteredShlokas.map((shloka) => {
                const isBusy = actionInProgress === shloka.id;
                const itemStatus = normalizeSubhashitaStatus(shloka.status);
                const isDraft = itemStatus === 'DRAFT';
                const isScheduled = itemStatus === 'SCHEDULED';
                const liveNow = isSubhashitaLiveAt(shloka, nowTick);
                let parsedWords: SubhashitaWord[] = [];
                try {
                  parsedWords = JSON.parse(shloka.wordsJson);
                } catch {}

                return (
                  <div key={shloka.id} className="admin-card shloka-card" style={{ padding: '25px', position: 'relative' }}>
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'flex-start',
                        flexWrap: 'wrap',
                        gap: '12px',
                        marginBottom: '15px',
                      }}
                    >
                      <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
                        <span className="admin-badge admin-badge-primary">
                          <EmojiIcon char="📖" /> Source: {shloka.source || 'Unknown'}
                        </span>
                        <span
                          style={{
                            fontSize: '0.75rem',
                            fontWeight: 800,
                            padding: '4px 10px',
                            borderRadius: '999px',
                            background: isDraft
                              ? 'rgba(251,191,36,0.14)'
                              : isScheduled && !liveNow
                              ? 'rgba(56,189,248,0.14)'
                              : 'rgba(70,211,105,0.14)',
                            color: isDraft ? '#fbbf24' : isScheduled && !liveNow ? '#38bdf8' : '#46d369',
                            border: isDraft
                              ? '1px solid rgba(251,191,36,0.35)'
                              : isScheduled && !liveNow
                              ? '1px solid rgba(56,189,248,0.35)'
                              : '1px solid rgba(70,211,105,0.35)',
                          }}
                        >
                          {isDraft
                            ? 'DRAFT'
                            : isScheduled
                            ? liveNow
                              ? 'SCHEDULED (LIVE)'
                              : 'SCHEDULED'
                            : 'PUBLISHED'}
                        </span>
                        {shloka.scheduledDate && (
                          <span
                            style={{
                              fontSize: '0.75rem',
                              fontWeight: 800,
                              padding: '4px 10px',
                              borderRadius: '999px',
                              background:
                                shloka.scheduledDate === todayIst
                                  ? 'rgba(70,211,105,0.2)'
                                  : 'rgba(59,130,246,0.15)',
                              color: shloka.scheduledDate === todayIst ? '#46d369' : '#93c5fd',
                              border: '1px solid rgba(255,255,255,0.12)',
                            }}
                          >
                            <EmojiIcon char="📅" /> {shloka.scheduledDate}
                            {shloka.scheduledTime ? ` at ${formatTime12h(shloka.scheduledTime)} IST` : ''}
                            {shloka.scheduledDate === todayIst ? ' (Today)' : ''}
                          </span>
                        )}
                      </div>

                      <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                        <button
                          type="button"
                          onClick={() => startEdit(shloka)}
                          disabled={isBusy}
                          style={{
                            background: 'rgba(59,130,246,0.12)',
                            border: '1px solid rgba(59,130,246,0.3)',
                            color: '#93c5fd',
                            padding: '6px 14px',
                            borderRadius: '8px',
                            fontWeight: 'bold',
                            fontSize: '0.8rem',
                            cursor: 'pointer',
                          }}
                        >
                          <EmojiIcon char="✏" /> Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => handleToggleStatus(shloka)}
                          disabled={isBusy}
                          style={{
                            background: isDraft ? 'rgba(70,211,105,0.12)' : 'rgba(251,191,36,0.12)',
                            border: isDraft
                              ? '1px solid rgba(70,211,105,0.3)'
                              : '1px solid rgba(251,191,36,0.3)',
                            color: isDraft ? '#46d369' : '#fbbf24',
                            padding: '6px 14px',
                            borderRadius: '8px',
                            fontWeight: 'bold',
                            fontSize: '0.8rem',
                            cursor: isBusy ? 'not-allowed' : 'pointer',
                          }}
                        >
                          {isDraft ? 'Publish' : 'Move to Draft'}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(shloka.id)}
                          disabled={isBusy}
                          className="action-delete-btn"
                          style={{
                            background: 'rgba(255,77,79,0.1)',
                            border: '1px solid rgba(255,77,79,0.3)',
                            color: '#ff4d4f',
                            padding: '6px 15px',
                            borderRadius: '8px',
                            fontWeight: 'bold',
                            fontSize: '0.8rem',
                            cursor: isBusy ? 'not-allowed' : 'pointer',
                          }}
                        >
                          {isBusy ? '...' : 'Delete'}
                        </button>
                      </div>
                    </div>

                    <h3
                      style={{
                        fontSize: '1.4rem',
                        color: '#ffd700',
                        lineHeight: '1.6',
                        whiteSpace: 'pre-line',
                        marginBottom: '10px',
                      }}
                    >
                      {shloka.sanskrit}
                    </h3>
                    <p
                      style={{
                        fontSize: '0.85rem',
                        color: '#888',
                        fontStyle: 'italic',
                        whiteSpace: 'pre-line',
                        marginBottom: '15px',
                      }}
                    >
                      {shloka.transliteration}
                    </p>
                    <p
                      style={{
                        fontSize: '0.92rem',
                        color: '#e2e8f0',
                        lineHeight: '1.6',
                        background: 'rgba(0,0,0,0.15)',
                        padding: '14px 20px',
                        borderRadius: '10px',
                        border: '1px solid rgba(255,255,255,0.02)',
                      }}
                    >
                      {shloka.translation}
                    </p>

                    {parsedWords.length > 0 && (
                      <div style={{ marginTop: '18px' }}>
                        <span
                          style={{
                            fontSize: '0.78rem',
                            color: '#4b5a75',
                            display: 'block',
                            marginBottom: '8px',
                            fontWeight: '800',
                            textTransform: 'uppercase',
                            letterSpacing: '1px',
                          }}
                        >
                          Word Splits
                        </span>
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                          {parsedWords.map((w, idx) => (
                            <span
                              key={idx}
                              style={{
                                fontSize: '0.78rem',
                                background: 'rgba(255,255,255,0.03)',
                                border: '1px solid rgba(255,255,255,0.05)',
                                padding: '6px 12px',
                                borderRadius: '8px',
                                color: '#94a3b8',
                              }}
                            >
                              <strong style={{ color: '#fff', marginRight: '4px' }}>{w.word}</strong>: {w.meaning}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}

      {/* TAB CONTENT: MANUAL CREATION / EDIT FORM */}
      {activeTab === 'add' && (
        <form onSubmit={handleManualSubmit} className="admin-card" style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <h3 style={{ margin: 0, fontSize: '1.25rem', fontWeight: 800 }}>
              {editingId ? 'Edit Shloka / Subhashita' : 'Add New Shloka / Subhashita'}
            </h3>
            {editingId && (
              <button
                type="button"
                onClick={() => {
                  resetForm();
                  setActiveTab('list');
                }}
                style={{
                  background: 'rgba(255,255,255,0.06)',
                  border: '1px solid rgba(255,255,255,0.12)',
                  color: '#fff',
                  padding: '6px 14px',
                  borderRadius: '8px',
                  fontSize: '0.8rem',
                  cursor: 'pointer',
                }}
              >
                Cancel Edit
              </button>
            )}
          </div>

          <div className="admin-form-group">
            <label>Sanskrit Text (use newlines for verse formatting)</label>
            <textarea
              required
              rows={3}
              value={sanskrit}
              onChange={(e) => setSanskrit(e.target.value)}
              placeholder="उद्यमेन हि सिध्यन्ति..."
            />
          </div>

          <div className="admin-form-group">
            <label>English Transliteration</label>
            <textarea
              required
              rows={3}
              value={transliteration}
              onChange={(e) => setTransliteration(e.target.value)}
              placeholder="Udyamena hi sidhyanti..."
            />
          </div>

          <div className="admin-form-group">
            <label>English Translation</label>
            <textarea
              required
              rows={3}
              value={translation}
              onChange={(e) => setTranslation(e.target.value)}
              placeholder="Tasks are accomplished by effort..."
            />
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '16px', alignItems: 'flex-end' }}>
            <div className="admin-form-group" style={{ flex: '1.3 1 200px' }}>
              <label>Source / Book Reference</label>
              <input
                type="text"
                value={source}
                onChange={(e) => setSource(e.target.value)}
                placeholder="Hitopadesha, Chanakya Niti, etc."
              />
            </div>

            <div className="admin-form-group" style={{ flex: '1 1 210px' }}>
              <label>Publish Mode / Status</label>
              <select
                value={status}
                onChange={(e) => {
                  const next = normalizeSubhashitaStatus(e.target.value);
                  setStatus(next);
                  if (next === 'SCHEDULED' && !scheduledDate.trim()) {
                    setScheduledDate(todayIst);
                  }
                }}
                style={{
                  width: '100%',
                  padding: '11px',
                  background: '#0f172a',
                  border: '1px solid rgba(255,255,255,0.12)',
                  borderRadius: '8px',
                  color: '#fff',
                }}
              >
                <option value="PUBLISHED">Published (Live Now)</option>
                <option value="SCHEDULED">Scheduled (Publish on Day &amp; Time)</option>
                <option value="DRAFT">Draft (Keep Hidden in Calendar)</option>
              </select>
            </div>

            <div className="admin-form-group" style={{ flex: '1 1 180px' }}>
              <label><EmojiIcon char="📅" /> Scheduled Day (IST)</label>
              <div style={{ display: 'flex', gap: '6px' }}>
                <input
                  type="date"
                  value={scheduledDate}
                  onChange={(e) => setScheduledDate(e.target.value)}
                  style={{ flex: 1 }}
                />
                {scheduledDate && (
                  <button
                    type="button"
                    onClick={() => setScheduledDate('')}
                    style={{
                      background: 'rgba(255,255,255,0.08)',
                      border: 'none',
                      color: '#fff',
                      padding: '0 10px',
                      borderRadius: '8px',
                      cursor: 'pointer',
                    }}
                  >
                    <EmojiIcon char="✕" />
                  </button>
                )}
              </div>
            </div>

            <div className="admin-form-group" style={{ flex: '0 0 auto' }}>
              <label><EmojiIcon char="⏰" /> Publish Time (IST)</label>
              <IstTimePicker
                ariaLabel="Publish Time (IST)"
                value={scheduledTime}
                onChange={(nextVal) => setScheduledTime(nextVal)}
              />
            </div>
          </div>

          {/* WORD SPLITS */}
          <div style={{ borderTop: '1px solid rgba(255,255,255,0.05)', paddingTop: '20px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '15px' }}>
              <label style={{ fontWeight: 'bold', fontSize: '0.95rem' }}>Word Splits & Meanings (Optional)</label>
              <button
                type="button"
                onClick={addWordRow}
                className="action-add-row-btn"
                style={{
                  background: 'rgba(255,255,255,0.04)',
                  border: '1px solid rgba(255,255,255,0.08)',
                  color: '#fff',
                  padding: '6px 14px',
                  borderRadius: '8px',
                  fontSize: '0.8rem',
                  cursor: 'pointer',
                  fontWeight: 'bold',
                }}
              >
                <EmojiIcon char="➕" /> Add Word
              </button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              {words.map((item, idx) => (
                <div key={idx} style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
                  <input
                    type="text"
                    value={item.word}
                    onChange={(e) => handleWordChange(idx, 'word', e.target.value)}
                    placeholder="Sanskrit word"
                    style={{ flex: 1 }}
                  />
                  <input
                    type="text"
                    value={item.meaning}
                    onChange={(e) => handleWordChange(idx, 'meaning', e.target.value)}
                    placeholder="English meaning"
                    style={{ flex: 2 }}
                  />
                  <button
                    type="button"
                    onClick={() => removeWordRow(idx)}
                    style={{
                      background: 'none',
                      border: 'none',
                      color: '#ff4d4f',
                      fontSize: '1.2rem',
                      cursor: 'pointer',
                      padding: '0 5px',
                    }}
                  >
                    <EmojiIcon char="🗑" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div
            style={{
              display: 'flex',
              justifyContent: 'flex-end',
              borderTop: '1px solid rgba(255,255,255,0.05)',
              paddingTop: '20px',
              marginTop: '10px',
            }}
          >
            <button
              type="submit"
              disabled={actionInProgress === 'add' || actionInProgress === 'edit'}
              className="btn btn-primary"
              style={{
                padding: '12px 30px',
                borderRadius: '12px',
                cursor: actionInProgress ? 'default' : 'pointer',
              }}
            >
              {actionInProgress
                ? 'Saving Shloka...'
                : editingId
                ? 'Update Shloka'
                : 'Save Shloka'}
            </button>
          </div>
        </form>
      )}

      {/* TAB CONTENT: BULK IMPORT */}
      {activeTab === 'bulk' && (
        <div className="admin-grid-2">
          <form onSubmit={handleBulkSubmit} className="admin-card" style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
            <div className="admin-form-group">
              <label>Option A: Upload CSV or Word (.docx) File</label>
              <input
                id="csvFileInput"
                type="file"
                accept=".csv,.docx,.txt"
                onChange={(e) => setCsvFile(e.target.files?.[0] || null)}
                style={{
                  width: '100%',
                  padding: '24px',
                  background: 'rgba(15, 22, 36, 0.45)',
                  border: '2px dashed rgba(255,255,255,0.1)',
                  borderRadius: '12px',
                  color: '#94a3b8',
                  cursor: 'pointer',
                  textAlign: 'center',
                }}
              />
            </div>

            <div style={{ textAlign: 'center', color: '#4b5a75', fontWeight: 'bold', fontSize: '0.8rem', letterSpacing: '2px' }}>
              — OR —
            </div>

            <div className="admin-form-group">
              <label>Option B: Paste Raw CSV Text</label>
              <textarea
                rows={8}
                value={csvText}
                onChange={(e) => setCsvText(e.target.value)}
                placeholder={'sanskrit,transliteration,translation,source,words,status,scheduled_date\n"विद्या ददाति...","Vidyā dadāti...","Knowledge gives...","Hitopadesha","विद्या:knowledge;ददाति:gives","PUBLISHED","2026-12-05"'}
              />
            </div>

            <button
              type="submit"
              disabled={importing}
              className="btn btn-primary"
              style={{
                width: '100%',
                padding: '14px',
                borderRadius: '12px',
                cursor: importing ? 'default' : 'pointer',
              }}
            >
              {importing ? 'Importing Shlokas...' : 'Synchronize & Import'}
            </button>
          </form>

          <div className="admin-card">
            <h3 style={{ fontSize: '1.2rem', fontWeight: 800, marginBottom: '15px', color: 'var(--primary, #f26422)' }}>
              <EmojiIcon char="📋" /> CSV / Word Import Formatting Instructions
            </h3>
            <p style={{ fontSize: '0.88rem', color: '#94a3b8', lineHeight: '1.6', marginBottom: '15px' }}>
              Supports CSV files, TXT files, or Word (<code>.docx</code>) tables with the following headers:
            </p>
            <div style={{ width: '100%', overflowX: 'auto' }}>
            <table style={{ width: '100%', minWidth: '420px', fontSize: '0.8rem', textAlign: 'left', borderCollapse: 'collapse', marginBottom: '15px' }}>
              <thead>
                <tr style={{ borderBottom: '1px solid rgba(255,255,255,0.1)' }}>
                  <th style={{ padding: '8px 0', color: '#fff' }}>Column</th>
                  <th style={{ padding: '8px 0', color: '#fff' }}>Role</th>
                </tr>
              </thead>
              <tbody>
                <tr style={{ borderBottom: '1px solid rgba(255,255,255,0.03)' }}>
                  <td style={{ padding: '8px 0', color: '#ffd700', fontWeight: 'bold' }}>sanskrit / shloka</td>
                  <td style={{ padding: '8px 0', color: '#94a3b8' }}>Devanagari verses (use \n for line breaks)</td>
                </tr>
                <tr style={{ borderBottom: '1px solid rgba(255,255,255,0.03)' }}>
                  <td style={{ padding: '8px 0', color: '#ffd700', fontWeight: 'bold' }}>transliteration</td>
                  <td style={{ padding: '8px 0', color: '#94a3b8' }}>English reading helper</td>
                </tr>
                <tr style={{ borderBottom: '1px solid rgba(255,255,255,0.03)' }}>
                  <td style={{ padding: '8px 0', color: '#ffd700', fontWeight: 'bold' }}>translation</td>
                  <td style={{ padding: '8px 0', color: '#94a3b8' }}>Complete English meaning</td>
                </tr>
                <tr style={{ borderBottom: '1px solid rgba(255,255,255,0.03)' }}>
                  <td style={{ padding: '8px 0', color: '#ffd700', fontWeight: 'bold' }}>source</td>
                  <td style={{ padding: '8px 0', color: '#94a3b8' }}>Book reference (optional)</td>
                </tr>
                <tr style={{ borderBottom: '1px solid rgba(255,255,255,0.03)' }}>
                  <td style={{ padding: '8px 0', color: '#ffd700', fontWeight: 'bold' }}>status</td>
                  <td style={{ padding: '8px 0', color: '#94a3b8' }}>PUBLISHED, SCHEDULED, or DRAFT (optional)</td>
                </tr>
                <tr style={{ borderBottom: '1px solid rgba(255,255,255,0.03)' }}>
                  <td style={{ padding: '8px 0', color: '#ffd700', fontWeight: 'bold' }}>scheduled_date</td>
                  <td style={{ padding: '8px 0', color: '#94a3b8' }}>Calendar date YYYY-MM-DD (optional)</td>
                </tr>
                <tr style={{ borderBottom: '1px solid rgba(255,255,255,0.03)' }}>
                  <td style={{ padding: '8px 0', color: '#ffd700', fontWeight: 'bold' }}>scheduled_time</td>
                  <td style={{ padding: '8px 0', color: '#94a3b8' }}>IST publish time HH:mm 24h (optional, e.g. 06:00)</td>
                </tr>
                <tr>
                  <td style={{ padding: '8px 0', color: '#ffd700', fontWeight: 'bold' }}>words</td>
                  <td style={{ padding: '8px 0', color: '#94a3b8' }}>Splits: <code>word:meaning;word2:meaning</code></td>
                </tr>
              </tbody>
            </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
