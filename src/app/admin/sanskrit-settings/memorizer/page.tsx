'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  getAllMemorizerShlokas,
  createMultipleMemorizerShlokas,
  updateMemorizerShloka,
  updateMemorizerSchedule,
  toggleMemorizerStatus,
  deleteMemorizerShloka,
  bulkImportMemorizerShlokas,
  type MemorizerShlokaItem,
} from '@/app/actions/memorizer';
import { tokenizeSanskritShloka } from '@/lib/doc-parser';
import { showVyomaConfirm } from '@/lib/app-dialog';
import ScheduleCalendar from '@/app/admin/components/ScheduleCalendar';
import {
  formatTime12h,
  isSubhashitaLiveAt,
  normalizeScheduledTime,
  normalizeSubhashitaStatus,
  type SubhashitaStatus,
} from '@/lib/subhashita-schedule';
import IstTimePicker from '@/app/admin/components/IstTimePicker';
import EmojiIcon from '@/app/components/EmojiIcon';

interface MemorizerFormRow {
  localKey: string;
  title: string;
  sanskrit: string;
  translation: string;
  source: string;
  customWordsText: string;
  status: SubhashitaStatus;
  scheduledDate: string;
  scheduledTime: string;
}

function makeEmptyRow(
  overrides: Partial<Omit<MemorizerFormRow, 'localKey'>> = {}
): MemorizerFormRow {
  return {
    localKey: `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    title: '',
    sanskrit: '',
    translation: '',
    source: '',
    customWordsText: '',
    status: 'PUBLISHED',
    scheduledDate: '',
    scheduledTime: '06:00',
    ...overrides,
  };
}

function computePreviewTokens(row: MemorizerFormRow): string[] {
  if (row.customWordsText.trim()) {
    return row.customWordsText
      .split(/[;|,]+/)
      .map((s) => s.trim())
      .filter(Boolean);
  }
  return tokenizeSanskritShloka(row.sanskrit);
}

export default function MemorizerAdminPage() {
  const [items, setItems] = useState<MemorizerShlokaItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [authorized, setAuthorized] = useState<boolean | null>(null);

  const [activeTab, setActiveTab] = useState<'list' | 'add' | 'bulk'>('list');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'PUBLISHED' | 'DRAFT' | 'SCHEDULED'>('ALL');
  const [calendarFilterDate, setCalendarFilterDate] = useState('');

  // Manual Multi-Game / Edit Form State
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formRows, setFormRows] = useState<MemorizerFormRow[]>([makeEmptyRow()]);

  // Bulk Import State
  const [importFile, setImportFile] = useState<File | null>(null);
  const [rawText, setRawText] = useState('');
  const [bulkDefaultStatus, setBulkDefaultStatus] = useState<SubhashitaStatus>('PUBLISHED');
  const [bulkDefaultDate, setBulkDefaultDate] = useState('');
  const [bulkDefaultTime, setBulkDefaultTime] = useState('06:00');
  const [importing, setImporting] = useState(false);

  const [busyId, setBusyId] = useState<string | null>(null);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const todayIst = useMemo(
    () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }),
    []
  );

  const [nowTick, setNowTick] = useState<Date>(() => new Date());

  async function loadData() {
    setLoading(true);
    try {
      const list = await getAllMemorizerShlokas();
      setItems(list);
      setNowTick(new Date());
      setAuthorized(true);
    } catch {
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

  const resetForm = (overrides?: Partial<Omit<MemorizerFormRow, 'localKey'>>) => {
    setEditingId(null);
    setFormRows([makeEmptyRow(overrides)]);
  };

  const updateRow = (idx: number, patch: Partial<MemorizerFormRow>) => {
    setFormRows((prev) => prev.map((r, i) => (i === idx ? { ...r, ...patch } : r)));
  };

  const addAnotherGameRow = () => {
    const last = formRows[formRows.length - 1];
    setFormRows((prev) => [
      ...prev,
      makeEmptyRow({
        status: last?.status || 'PUBLISHED',
        scheduledDate: last?.scheduledDate || '',
        scheduledTime: last?.scheduledTime || '06:00',
      }),
    ]);
  };

  const removeGameRow = (idx: number) => {
    if (formRows.length <= 1) return;
    setFormRows((prev) => prev.filter((_, i) => i !== idx));
  };

  const startEdit = (item: MemorizerShlokaItem) => {
    setEditingId(item.id);
    setFormRows([
      makeEmptyRow({
        title: item.title,
        sanskrit: item.sanskrit,
        translation: item.translation,
        source: item.source,
        customWordsText: item.words.join('; '),
        status: normalizeSubhashitaStatus(item.status),
        scheduledDate: item.scheduledDate || '',
        scheduledTime: normalizeScheduledTime(item.scheduledTime) || '06:00',
      }),
    ]);
    setMessage(null);
    setActiveTab('add');
  };

  const handleQuickCreateForDate = (
    dateStr: string,
    defaultStatus: SubhashitaStatus,
    defaultTime: string
  ) => {
    resetForm({
      status: defaultStatus,
      scheduledDate: dateStr,
      scheduledTime: defaultTime || '06:00',
    });
    setMessage(null);
    setActiveTab('add');
  };

  const handleUpdateSchedule = async (
    id: string,
    payload: { status: SubhashitaStatus; scheduledDate: string | null; scheduledTime: string | null }
  ) => {
    setBusyId(id);
    setMessage(null);
    try {
      const res = await updateMemorizerSchedule(id, payload);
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
      setBusyId(null);
    }
  };

  const handleManualSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setMessage(null);

    for (let i = 0; i < formRows.length; i++) {
      const row = formRows[i];
      const tokens = computePreviewTokens(row);
      if (!row.title.trim() || !row.sanskrit.trim() || tokens.length < 2) {
        setMessage({
          type: 'error',
          text: `Game #${i + 1}: Title, Sanskrit shloka text, and at least 2 word blocks are required.`,
        });
        return;
      }
      if (row.status === 'SCHEDULED' && !row.scheduledDate.trim()) {
        setMessage({
          type: 'error',
          text: `Game #${i + 1}: Please select a Scheduled Day (IST) when Status is Scheduled.`,
        });
        return;
      }
    }

    setBusyId('form');
    try {
      if (editingId) {
        const row = formRows[0];
        const cleanDate = row.scheduledDate.trim() || null;
        const res = await updateMemorizerShloka(editingId, {
          title: row.title,
          sanskrit: row.sanskrit,
          translation: row.translation,
          source: row.source,
          words: computePreviewTokens(row),
          status: row.status,
          scheduledDate: cleanDate,
          scheduledTime: normalizeScheduledTime(row.scheduledTime) || '06:00',
        });
        if (res.success) {
          setMessage({ type: 'success', text: 'Memorizer Game updated successfully!' });
          resetForm();
          await loadData();
          setActiveTab('list');
        } else {
          setMessage({ type: 'error', text: res.error || 'Failed to update game.' });
        }
      } else {
        const payloads = formRows.map((row) => {
          const cleanDate = row.scheduledDate.trim() || null;
          return {
            title: row.title,
            sanskrit: row.sanskrit,
            translation: row.translation,
            source: row.source,
            words: computePreviewTokens(row),
            status: row.status,
            scheduledDate: cleanDate,
            scheduledTime: normalizeScheduledTime(row.scheduledTime) || '06:00',
          };
        });
        const res = await createMultipleMemorizerShlokas(payloads);
        if (res.success) {
          const addedCount = res.count || payloads.length;
          setMessage({
            type: 'success',
            text:
              addedCount === 1
                ? 'Shloka Memorizer Game saved!'
                : `Added ${addedCount} Shloka Memorizer Games successfully!`,
          });
          resetForm();
          await loadData();
          setActiveTab('list');
        } else {
          setMessage({ type: 'error', text: res.error || 'Failed to save Memorizer Games.' });
        }
      }
    } catch (err: any) {
      setMessage({ type: 'error', text: err.message || 'Save failed.' });
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleStatus = async (item: MemorizerShlokaItem) => {
    const next: SubhashitaStatus = item.status === 'DRAFT' ? 'PUBLISHED' : 'DRAFT';
    setBusyId(item.id);
    try {
      const res = await toggleMemorizerStatus(item.id, next);
      if (res.success) {
        setMessage({ type: 'success', text: `Moved "${item.title}" to ${next}.` });
        await loadData();
      } else {
        setMessage({ type: 'error', text: res.error || 'Status update failed.' });
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (item: MemorizerShlokaItem) => {
    const confirmed = await showVyomaConfirm({
      title: 'Delete Memorizer Shloka',
      message: `Delete "${item.title}" from the Memorizer Game pool?`,
      variant: 'error',
      confirmLabel: 'Delete',
    });
    if (!confirmed) return;
    setBusyId(item.id);
    try {
      const res = await deleteMemorizerShloka(item.id);
      if (res.success) {
        setItems((prev) => prev.filter((x) => x.id !== item.id));
        setMessage({ type: 'success', text: `Deleted "${item.title}".` });
      } else {
        setMessage({ type: 'error', text: res.error || 'Delete failed.' });
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleBulkSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!importFile && !rawText.trim()) {
      setMessage({ type: 'error', text: 'Select a CSV / Word (.docx) / TXT / JSON file or paste Shlokas.' });
      return;
    }
    if (bulkDefaultStatus === 'SCHEDULED' && !bulkDefaultDate.trim()) {
      setMessage({ type: 'error', text: 'Select a Default Scheduled Day (IST) when importing as Scheduled.' });
      return;
    }

    setImporting(true);
    setMessage(null);
    try {
      const fd = new FormData();
      if (importFile) fd.append('importFile', importFile);
      if (rawText) fd.append('rawText', rawText);
      fd.append('defaultStatus', bulkDefaultStatus);
      if (bulkDefaultDate.trim()) {
        fd.append('defaultScheduledDate', bulkDefaultDate.trim());
        fd.append('defaultScheduledTime', bulkDefaultTime.trim() || '06:00');
      }

      const res: any = await bulkImportMemorizerShlokas(fd);
      if (res.success) {
        let txt = `Successfully imported ${res.count} Memorizer Shloka(s)!`;
        if (res.errors?.length) txt += ` (${res.errors.length} skipped)`;
        setMessage({ type: 'success', text: txt });
        setImportFile(null);
        setRawText('');
        const inp = document.getElementById('memorizerFileInput') as HTMLInputElement;
        if (inp) inp.value = '';
        await loadData();
        setActiveTab('list');
      } else {
        setMessage({ type: 'error', text: res.error || 'Bulk import failed.' });
      }
    } catch (err: any) {
      setMessage({ type: 'error', text: err.message || 'Upload error' });
    } finally {
      setImporting(false);
    }
  };

  const filteredItems = useMemo(() => {
    return items.filter((it) => {
      const st = normalizeSubhashitaStatus(it.status);
      if (statusFilter === 'PUBLISHED' && !isSubhashitaLiveAt(it, nowTick)) return false;
      if (statusFilter === 'DRAFT' && st !== 'DRAFT') return false;
      if (statusFilter === 'SCHEDULED' && st !== 'SCHEDULED' && !it.scheduledDate) return false;
      if (calendarFilterDate && it.scheduledDate !== calendarFilterDate) return false;
      return true;
    });
  }, [items, statusFilter, calendarFilterDate, nowTick]);

  const publishedCount = items.filter((it) => isSubhashitaLiveAt(it, nowTick)).length;
  const draftCount = items.filter((it) => normalizeSubhashitaStatus(it.status) === 'DRAFT').length;
  const scheduledCount = items.filter(
    (it) => normalizeSubhashitaStatus(it.status) === 'SCHEDULED' || Boolean(it.scheduledDate)
  ).length;

  if (authorized === false) {
    return (
      <div style={{ padding: '40px', textAlign: 'center', color: '#fff' }}>
        <h2 style={{ color: '#ff4d4f' }}>Access Denied</h2>
        <p style={{ marginTop: '10px', color: '#aaa' }}>Admin access required to manage Memorizer Shlokas.</p>
        <Link href="/admin" style={{ color: '#ff8c00', display: 'inline-block', marginTop: '20px' }}>
          ← Return to Admin
        </Link>
      </div>
    );
  }

  return (
    <div style={{ paddingBottom: '60px', color: '#fff', fontFamily: 'var(--font-geist-sans), sans-serif' }}>
      <div
        className="admin-header"
        style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', marginBottom: '28px', flexWrap: 'wrap', gap: '15px' }}
      >
        <div>
          <h1 className="admin-title" style={{ fontSize: '2.3rem', fontWeight: 900, letterSpacing: '-0.5px' }}>
            Shloka Memorizer Game — Shloka Pool
          </h1>
          <p style={{ color: '#888', marginTop: '4px' }}>
            Add one or multiple Memorizer games manually, keep Drafts, schedule publish day &amp; time on the Calendar, or bulk upload via CSV / Word / TXT.
          </p>
        </div>
        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
          <Link
            href="/tools/shloka-memorizer"
            target="_blank"
            className="btn"
            style={{
              background: 'rgba(70,211,105,0.12)',
              border: '1px solid rgba(70,211,105,0.3)',
              color: '#46d369',
              textDecoration: 'none',
            }}
          >
            <EmojiIcon char="🎮" /> Open Live Game →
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
            ← Sanskrit Hub Settings
          </Link>
        </div>
      </div>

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

      {/* TABS */}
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
          className={`btn ${activeTab === 'list' ? 'btn-primary' : ''}`}
          style={{
            background: activeTab === 'list' ? undefined : 'rgba(255,255,255,0.03)',
            color: activeTab === 'list' ? undefined : '#94a3b8',
            border: activeTab === 'list' ? undefined : '1px solid rgba(255,255,255,0.05)',
          }}
        >
          <EmojiIcon char="📜" /> Memorizer Shlokas ({items.length})
        </button>
        <button
          onClick={() => {
            resetForm();
            setActiveTab('add');
          }}
          className={`btn ${activeTab === 'add' ? 'btn-primary' : ''}`}
          style={{
            background: activeTab === 'add' ? undefined : 'rgba(255,255,255,0.03)',
            color: activeTab === 'add' ? undefined : '#94a3b8',
            border: activeTab === 'add' ? undefined : '1px solid rgba(255,255,255,0.05)',
          }}
        >
          {editingId ? 'Editing Game' : 'Add Manually / Multi-Game'}
        </button>
        <button
          onClick={() => setActiveTab('bulk')}
          className={`btn ${activeTab === 'bulk' ? 'btn-primary' : ''}`}
          style={{
            background: activeTab === 'bulk' ? undefined : 'rgba(255,255,255,0.03)',
            color: activeTab === 'bulk' ? undefined : '#94a3b8',
            border: activeTab === 'bulk' ? undefined : '1px solid rgba(255,255,255,0.05)',
          }}
        >
          <EmojiIcon char="📥" /> Bulk Upload (CSV / Word / TXT)
        </button>
      </div>

      {/* TAB 1: EMBEDDED CALENDAR + POOL LIST */}
      {activeTab === 'list' && (
        <>
          <ScheduleCalendar
            items={items}
            todayIst={todayIst}
            selectedDateFilter={calendarFilterDate}
            onSelectDateFilter={setCalendarFilterDate}
            onQuickCreateForDate={handleQuickCreateForDate}
            onEditFull={startEdit}
            onUpdateSchedule={handleUpdateSchedule}
            busyId={busyId}
            calendarHeading="Shloka Memorizer Publishing Calendar"
            itemLabel="Memorizer Game"
            getChipText={(entry) => entry.title}
            getSecondaryText={(entry) => entry.sanskrit.split('\n')[0]}
          />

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
                { key: 'ALL', label: `All (${items.length})` },
                { key: 'PUBLISHED', label: `Published (${publishedCount})` },
                { key: 'DRAFT', label: `Drafts (${draftCount})` },
                { key: 'SCHEDULED', label: `Calendar Scheduled (${scheduledCount})` },
              ].map((pill) => (
                <button
                  key={pill.key}
                  type="button"
                  onClick={() => setStatusFilter(pill.key as any)}
                  style={{
                    padding: '7px 14px',
                    borderRadius: '999px',
                    border: statusFilter === pill.key ? '1px solid #f26422' : '1px solid rgba(255,255,255,0.1)',
                    background: statusFilter === pill.key ? 'rgba(242,100,34,0.18)' : 'rgba(255,255,255,0.03)',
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

          {loading ? (
            <div style={{ textAlign: 'center', padding: '40px', color: '#888' }}><EmojiIcon char="⏱" /> Loading Memorizer Pool...</div>
          ) : filteredItems.length === 0 ? (
            <div className="admin-card" style={{ textAlign: 'center', padding: '60px 20px', color: '#888' }}>
              <span style={{ fontSize: '3rem', display: 'block', marginBottom: '12px' }}><EmojiIcon char="🎮" /></span>
              <h3 style={{ color: '#ccc' }}>No matching Memorizer Shlokas found</h3>
              <p style={{ fontSize: '0.9rem', marginTop: '6px' }}>
                Adjust filters above or use &quot;Add Manually / Multi-Game&quot; or &quot;Bulk Upload&quot;. Built-in starter Shlokas remain active automatically.
              </p>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              {filteredItems.map((item) => {
                const st = normalizeSubhashitaStatus(item.status);
                const isDraft = st === 'DRAFT';
                const isScheduled = st === 'SCHEDULED';
                const liveNow = isSubhashitaLiveAt(item, nowTick);
                const isBusy = busyId === item.id;

                return (
                  <div key={item.id} className="admin-card" style={{ padding: '22px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px', marginBottom: '12px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                        <strong style={{ fontSize: '1.1rem', color: '#fff' }}>{item.title}</strong>
                        <span className="admin-badge admin-badge-primary"><EmojiIcon char="📖" /> {item.source}</span>
                        <span
                          style={{
                            fontSize: '0.72rem',
                            fontWeight: 800,
                            padding: '3px 9px',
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
                        {item.scheduledDate && (
                          <span
                            style={{
                              fontSize: '0.72rem',
                              fontWeight: 800,
                              padding: '3px 9px',
                              borderRadius: '999px',
                              background:
                                item.scheduledDate === todayIst
                                  ? 'rgba(70,211,105,0.2)'
                                  : 'rgba(59,130,246,0.15)',
                              color: item.scheduledDate === todayIst ? '#46d369' : '#93c5fd',
                              border: '1px solid rgba(255,255,255,0.12)',
                            }}
                          >
                            <EmojiIcon char="📅" /> {item.scheduledDate}
                            {item.scheduledTime ? ` at ${formatTime12h(item.scheduledTime)} IST` : ''}
                            {item.scheduledDate === todayIst ? ' (Today)' : ''}
                          </span>
                        )}
                      </div>

                      <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                        <button
                          type="button"
                          onClick={() => startEdit(item)}
                          disabled={isBusy}
                          style={{
                            background: 'rgba(59,130,246,0.12)',
                            border: '1px solid rgba(59,130,246,0.3)',
                            color: '#93c5fd',
                            padding: '6px 12px',
                            borderRadius: '8px',
                            fontSize: '0.8rem',
                            fontWeight: 700,
                            cursor: 'pointer',
                          }}
                        >
                          <EmojiIcon char="✏" /> Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => handleToggleStatus(item)}
                          disabled={isBusy}
                          style={{
                            background: isDraft ? 'rgba(70,211,105,0.12)' : 'rgba(251,191,36,0.12)',
                            border: isDraft ? '1px solid rgba(70,211,105,0.3)' : '1px solid rgba(251,191,36,0.3)',
                            color: isDraft ? '#46d369' : '#fbbf24',
                            padding: '6px 12px',
                            borderRadius: '8px',
                            fontSize: '0.8rem',
                            fontWeight: 700,
                            cursor: 'pointer',
                          }}
                        >
                          {isDraft ? 'Publish' : 'Move to Draft'}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(item)}
                          disabled={isBusy}
                          style={{
                            background: 'rgba(255,77,79,0.1)',
                            border: '1px solid rgba(255,77,79,0.3)',
                            color: '#ff4d4f',
                            padding: '6px 12px',
                            borderRadius: '8px',
                            fontSize: '0.8rem',
                            fontWeight: 700,
                            cursor: 'pointer',
                          }}
                        >
                          <EmojiIcon char="🗑" /> Delete
                        </button>
                      </div>
                    </div>

                    <div style={{ fontSize: '1.25rem', color: '#ffd700', lineHeight: 1.6, whiteSpace: 'pre-line', marginBottom: '8px' }}>
                      {item.sanskrit}
                    </div>
                    {item.translation && (
                      <p style={{ fontSize: '0.88rem', color: '#94a3b8', margin: '0 0 12px 0' }}>{item.translation}</p>
                    )}

                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                      {item.words.map((w, i) => (
                        <span
                          key={i}
                          style={{
                            fontSize: '0.78rem',
                            background: 'rgba(255,255,255,0.04)',
                            border: '1px solid rgba(255,255,255,0.08)',
                            padding: '4px 10px',
                            borderRadius: '6px',
                            color: '#e2e8f0',
                          }}
                        >
                          {i + 1}. {w}
                        </span>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}

      {/* TAB 2: ADD MANUALLY / MULTI-GAME + EDIT */}
      {activeTab === 'add' && (
        <form onSubmit={handleManualSave} style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          <div className="admin-card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px', padding: '18px 22px' }}>
            <div>
              <h3 style={{ margin: 0, fontSize: '1.2rem', fontWeight: 800 }}>
                {editingId
                  ? 'Edit Shloka Memorizer Game'
                  : `Add Memorizer Game${formRows.length > 1 ? `s (${formRows.length} queued)` : ''}`}
              </h3>
              <p style={{ margin: '4px 0 0', fontSize: '0.82rem', color: '#94a3b8' }}>
                {editingId
                  ? 'Update verse, word blocks, draft state, or scheduled IST publish day & time.'
                  : 'Create a single game or click "+ Add Another Game" to prepare multiple games and schedule their publish day & time together.'}
              </p>
            </div>
            {!editingId && (
              <button
                type="button"
                onClick={addAnotherGameRow}
                style={{
                  background: 'rgba(56,189,248,0.15)',
                  border: '1px solid rgba(56,189,248,0.35)',
                  color: '#38bdf8',
                  padding: '9px 16px',
                  borderRadius: '10px',
                  fontSize: '0.85rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                <EmojiIcon char="➕" /> Add Another Game
              </button>
            )}
          </div>

          {formRows.map((row, idx) => {
            const previewTokens = computePreviewTokens(row);
            return (
              <div key={row.localKey} className="admin-card" style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid rgba(255,255,255,0.06)', paddingBottom: '10px' }}>
                  <strong style={{ color: '#ffaf85', fontSize: '0.95rem' }}>
                    {editingId ? 'Game Details' : `Memorizer Game #${idx + 1}`}
                  </strong>
                  {!editingId && formRows.length > 1 && (
                    <button
                      type="button"
                      onClick={() => removeGameRow(idx)}
                      style={{
                        background: 'rgba(255,77,79,0.12)',
                        border: '1px solid rgba(255,77,79,0.3)',
                        color: '#ff4d4f',
                        padding: '4px 10px',
                        borderRadius: '6px',
                        fontSize: '0.78rem',
                        fontWeight: 700,
                        cursor: 'pointer',
                      }}
                    >
                      <EmojiIcon char="✕" /> Remove Game #{idx + 1}
                    </button>
                  )}
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1.6fr 1fr', gap: '16px' }}>
                  <div className="admin-form-group">
                    <label>Shloka Title (Shown in Game Dropdown)</label>
                    <input
                      required
                      type="text"
                      value={row.title}
                      onChange={(e) => updateRow(idx, { title: e.target.value })}
                      placeholder="e.g. Bhagavad Gita 2.47 - Karma Yoga"
                    />
                  </div>

                  <div className="admin-form-group">
                    <label>Source / Book</label>
                    <input
                      type="text"
                      value={row.source}
                      onChange={(e) => updateRow(idx, { source: e.target.value })}
                      placeholder="e.g. Bhagavad Gita"
                    />
                  </div>
                </div>

                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '16px', alignItems: 'flex-end' }}>
                  <div className="admin-form-group" style={{ flex: '1.1 1 200px' }}>
                    <label>Publish Mode / Status</label>
                    <select
                      value={row.status}
                      onChange={(e) => {
                        const next = normalizeSubhashitaStatus(e.target.value);
                        updateRow(idx, {
                          status: next,
                          ...(next === 'SCHEDULED' && !row.scheduledDate.trim() ? { scheduledDate: todayIst } : {}),
                        });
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
                      <option value="DRAFT">Draft (Keep Hidden in Pool)</option>
                    </select>
                  </div>

                  <div className="admin-form-group" style={{ flex: '1 1 180px' }}>
                    <label><EmojiIcon char="📅" /> Scheduled Day (IST)</label>
                    <div style={{ display: 'flex', gap: '6px' }}>
                      <input
                        type="date"
                        value={row.scheduledDate}
                        onChange={(e) => updateRow(idx, { scheduledDate: e.target.value })}
                        style={{ flex: 1 }}
                      />
                      {row.scheduledDate && (
                        <button
                          type="button"
                          onClick={() => updateRow(idx, { scheduledDate: '' })}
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
                      value={row.scheduledTime}
                      onChange={(nextVal) => updateRow(idx, { scheduledTime: nextVal })}
                    />
                  </div>
                </div>

                <div className="admin-form-group">
                  <label>Sanskrit Shloka Text (auto-tokenized into word puzzle blocks)</label>
                  <textarea
                    required
                    rows={3}
                    value={row.sanskrit}
                    onChange={(e) => updateRow(idx, { sanskrit: e.target.value })}
                    placeholder="कर्मण्येवाधिकारस्ते मा फलेषु कदाचन । मा कर्मफलहेतुर्भूर्मा ते सङ्गोऽस्त्वकर्मणि ॥"
                  />
                </div>

                <div className="admin-form-group">
                  <label>English Meaning / Translation (Optional)</label>
                  <textarea
                    rows={2}
                    value={row.translation}
                    onChange={(e) => updateRow(idx, { translation: e.target.value })}
                    placeholder="You have a right to perform your prescribed duty..."
                  />
                </div>

                <div className="admin-form-group">
                  <label>Custom Word Blocks (Optional, semicolon separated — leave blank to auto-split words)</label>
                  <input
                    type="text"
                    value={row.customWordsText}
                    onChange={(e) => updateRow(idx, { customWordsText: e.target.value })}
                    placeholder="कर्मण्येवाधिकारस्ते; मा; फलेषु; कदाचन; ..."
                  />
                </div>

                <div style={{ padding: '16px', background: 'rgba(0,0,0,0.25)', borderRadius: '10px', border: '1px solid rgba(255,255,255,0.06)' }}>
                  <div style={{ fontSize: '0.78rem', fontWeight: 800, color: '#94a3b8', marginBottom: '8px', textTransform: 'uppercase' }}>
                    Puzzle Word Blocks Preview ({previewTokens.length} blocks)
                  </div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                    {previewTokens.length === 0 ? (
                      <span style={{ fontSize: '0.82rem', color: '#64748b' }}>Type a Sanskrit Shloka above to preview tiles...</span>
                    ) : (
                      previewTokens.map((tok, i) => (
                        <span
                          key={i}
                          style={{
                            padding: '5px 10px',
                            borderRadius: '8px',
                            background: 'rgba(242,100,34,0.15)',
                            border: '1px solid rgba(242,100,34,0.35)',
                            color: '#ffd700',
                            fontSize: '0.85rem',
                            fontWeight: 700,
                          }}
                        >
                          {i + 1}. {tok}
                        </span>
                      ))
                    )}
                  </div>
                </div>
              </div>
            );
          })}

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
            {!editingId ? (
              <button
                type="button"
                onClick={addAnotherGameRow}
                className="btn"
                style={{ background: 'rgba(56,189,248,0.12)', border: '1px solid rgba(56,189,248,0.3)', color: '#38bdf8' }}
              >
                <EmojiIcon char="➕" /> Add Another Game
              </button>
            ) : <div />}

            <div style={{ display: 'flex', gap: '10px' }}>
              {editingId && (
                <button
                  type="button"
                  onClick={() => {
                    resetForm();
                    setActiveTab('list');
                  }}
                  className="btn"
                  style={{ background: 'rgba(255,255,255,0.06)', color: '#fff' }}
                >
                  Cancel
                </button>
              )}
              <button type="submit" disabled={busyId === 'form'} className="btn btn-primary" style={{ padding: '12px 28px' }}>
                {busyId === 'form'
                  ? 'Saving...'
                  : editingId
                  ? 'Update Game'
                  : formRows.length > 1
                  ? `Save All ${formRows.length} Games`
                  : 'Save Shloka to Game'}
              </button>
            </div>
          </div>
        </form>
      )}

      {/* TAB 3: BULK UPLOAD (CSV / WORD .DOCX / TXT / JSON) */}
      {activeTab === 'bulk' && (
        <div className="admin-grid-2">
          <form onSubmit={handleBulkSubmit} className="admin-card" style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
            <div className="admin-form-group">
              <label>Upload File (.csv, Microsoft Word .docx, .txt, or .json)</label>
              <input
                id="memorizerFileInput"
                type="file"
                accept=".csv,.docx,.txt,.json"
                onChange={(e) => setImportFile(e.target.files?.[0] || null)}
                style={{
                  width: '100%',
                  padding: '22px',
                  background: 'rgba(15, 22, 36, 0.45)',
                  border: '2px dashed rgba(255,255,255,0.12)',
                  borderRadius: '12px',
                  color: '#94a3b8',
                  cursor: 'pointer',
                  textAlign: 'center',
                }}
              />
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 1fr 0.9fr', gap: '12px' }}>
              <div className="admin-form-group">
                <label>Default Status</label>
                <select
                  value={bulkDefaultStatus}
                  onChange={(e) => setBulkDefaultStatus(normalizeSubhashitaStatus(e.target.value))}
                  style={{
                    width: '100%',
                    padding: '10px',
                    background: '#0f172a',
                    border: '1px solid rgba(255,255,255,0.12)',
                    borderRadius: '8px',
                    color: '#fff',
                  }}
                >
                  <option value="PUBLISHED">Published Immediately</option>
                  <option value="SCHEDULED">Scheduled (Date &amp; Time)</option>
                  <option value="DRAFT">Import as Drafts</option>
                </select>
              </div>

              <div className="admin-form-group">
                <label>Default Day (IST)</label>
                <input
                  type="date"
                  value={bulkDefaultDate}
                  onChange={(e) => setBulkDefaultDate(e.target.value)}
                />
              </div>

              <div className="admin-form-group">
                <label>Time (IST)</label>
                <IstTimePicker
                  ariaLabel="Bulk default Time (IST)"
                  value={bulkDefaultTime}
                  onChange={(nextVal) => setBulkDefaultTime(nextVal)}
                />
              </div>
            </div>

            <div className="admin-form-group">
              <label>Or Paste CSV / Text Blocks Directly</label>
              <textarea
                rows={7}
                value={rawText}
                onChange={(e) => setRawText(e.target.value)}
                placeholder={'title,sanskrit,translation,source,status,scheduled_date,scheduled_time\n"Ganesha Vandana","वक्रतुण्ड महाकाय सूर्यकोटि समप्रभ । निर्विघ्नं कुरु मे देव सर्वकार्येषु सर्वदा ॥","O Lord Ganesha...","Ganesha Purana","SCHEDULED","2026-12-10","06:00"'}
              />
            </div>

            <button type="submit" disabled={importing} className="btn btn-primary" style={{ width: '100%', padding: '14px' }}>
              {importing ? 'Importing Shlokas...' : 'Import & Schedule Games'}
            </button>
          </form>

          <div className="admin-card">
            <h3 style={{ fontSize: '1.15rem', fontWeight: 800, color: '#f26422', marginBottom: '12px' }}>
              <EmojiIcon char="📋" /> Supported Upload Formats
            </h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '14px', fontSize: '0.84rem', color: '#94a3b8', lineHeight: 1.5 }}>
              <div>
                <strong style={{ color: '#fff' }}>1. CSV Spreadsheet (.csv):</strong>
                <div style={{ background: '#070c14', padding: '10px', borderRadius: '8px', marginTop: '6px', fontFamily: 'monospace', fontSize: '0.75rem' }}>
                  title,sanskrit,translation,source,words,status,scheduled_date,scheduled_time
                </div>
              </div>
              <div>
                <strong style={{ color: '#fff' }}>2. Microsoft Word (.docx):</strong>
                <p style={{ margin: '4px 0 0 0' }}>
                  Either insert a Word <strong>Table</strong> with headers (<code>Title</code>, <code>Shloka</code>, <code>Translation</code>, <code>Source</code>, optional <code>Status</code>, <code>Scheduled_Date</code>, <code>Scheduled_Time</code>) or write labeled paragraphs separated by a blank line:
                </p>
                <div style={{ background: '#070c14', padding: '10px', borderRadius: '8px', marginTop: '6px', fontFamily: 'monospace', fontSize: '0.75rem' }}>
                  Title: Vakratunda Mahakaya<br />
                  Shloka: वक्रतुण्ड महाकाय सूर्यकोटि समप्रभ...<br />
                  Translation: Salutations to Lord Ganesha...<br />
                  Source: Mudgala Purana<br />
                  Status: SCHEDULED<br />
                  Date: 2026-12-10<br />
                  Time: 06:00
                </div>
              </div>
              <div>
                <strong style={{ color: '#fff' }}>3. Plain Text (.txt) Pipe-Delimited:</strong>
                <div style={{ background: '#070c14', padding: '10px', borderRadius: '8px', marginTop: '6px', fontFamily: 'monospace', fontSize: '0.75rem' }}>
                  Title | Sanskrit Shloka | Translation | Source
                </div>
              </div>
              <div>
                <strong style={{ color: '#fff' }}>4. JSON (.json):</strong>
                <div style={{ background: '#070c14', padding: '10px', borderRadius: '8px', marginTop: '6px', fontFamily: 'monospace', fontSize: '0.75rem' }}>
                  {'[{"title":"...", "sanskrit":"...", "status":"SCHEDULED", "scheduledDate":"2026-12-10", "scheduledTime":"06:00"}]'}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
