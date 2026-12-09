'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  getAllMemorizerShlokas,
  createMemorizerShloka,
  updateMemorizerShloka,
  toggleMemorizerStatus,
  deleteMemorizerShloka,
  bulkImportMemorizerShlokas,
  type MemorizerShlokaItem,
} from '@/app/actions/memorizer';
import { tokenizeSanskritShloka } from '@/lib/doc-parser';
import { showVyomaConfirm } from '@/lib/app-dialog';

export default function MemorizerAdminPage() {
  const [items, setItems] = useState<MemorizerShlokaItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [authorized, setAuthorized] = useState<boolean | null>(null);

  const [activeTab, setActiveTab] = useState<'list' | 'add' | 'bulk'>('list');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'PUBLISHED' | 'DRAFT'>('ALL');

  // Manual Form / Edit State
  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [sanskrit, setSanskrit] = useState('');
  const [translation, setTranslation] = useState('');
  const [source, setSource] = useState('');
  const [customWordsText, setCustomWordsText] = useState('');
  const [status, setStatus] = useState<'PUBLISHED' | 'DRAFT'>('PUBLISHED');

  // Bulk Import State
  const [importFile, setImportFile] = useState<File | null>(null);
  const [rawText, setRawText] = useState('');
  const [bulkDefaultStatus, setBulkDefaultStatus] = useState<'PUBLISHED' | 'DRAFT'>('PUBLISHED');
  const [importing, setImporting] = useState(false);

  const [busyId, setBusyId] = useState<string | null>(null);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  async function loadData() {
    setLoading(true);
    try {
      const list = await getAllMemorizerShlokas();
      setItems(list);
      setAuthorized(true);
    } catch {
      setAuthorized(false);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadData();
  }, []);

  const previewTokens = useMemo(() => {
    if (customWordsText.trim()) {
      return customWordsText
        .split(/[;|,]+/)
        .map((s) => s.trim())
        .filter(Boolean);
    }
    return tokenizeSanskritShloka(sanskrit);
  }, [sanskrit, customWordsText]);

  const resetForm = () => {
    setEditingId(null);
    setTitle('');
    setSanskrit('');
    setTranslation('');
    setSource('');
    setCustomWordsText('');
    setStatus('PUBLISHED');
  };

  const startEdit = (item: MemorizerShlokaItem) => {
    setEditingId(item.id);
    setTitle(item.title);
    setSanskrit(item.sanskrit);
    setTranslation(item.translation);
    setSource(item.source);
    setCustomWordsText(item.words.join('; '));
    setStatus(item.status === 'DRAFT' ? 'DRAFT' : 'PUBLISHED');
    setMessage(null);
    setActiveTab('add');
  };

  const handleManualSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyId('form');
    setMessage(null);
    try {
      const words = previewTokens;
      const res = editingId
        ? await updateMemorizerShloka(editingId, {
            title,
            sanskrit,
            translation,
            source,
            words,
            status,
          })
        : await createMemorizerShloka({
            title,
            sanskrit,
            translation,
            source,
            words,
            status,
          });

      if (res.success) {
        setMessage({
          type: 'success',
          text: editingId ? 'Memorizer Shloka updated!' : 'Shloka added to Memorizer Game!',
        });
        resetForm();
        await loadData();
        setActiveTab('list');
      } else {
        setMessage({ type: 'error', text: res.error || 'Failed to save Shloka.' });
      }
    } catch (err: any) {
      setMessage({ type: 'error', text: err.message || 'Save failed.' });
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleStatus = async (item: MemorizerShlokaItem) => {
    const next = item.status === 'DRAFT' ? 'PUBLISHED' : 'DRAFT';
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

    setImporting(true);
    setMessage(null);
    try {
      const fd = new FormData();
      if (importFile) fd.append('importFile', importFile);
      if (rawText) fd.append('rawText', rawText);
      fd.append('defaultStatus', bulkDefaultStatus);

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

  const filteredItems = items.filter((it) => {
    const st = it.status === 'DRAFT' ? 'DRAFT' : 'PUBLISHED';
    if (statusFilter === 'PUBLISHED') return st === 'PUBLISHED';
    if (statusFilter === 'DRAFT') return st === 'DRAFT';
    return true;
  });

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
            Add Shlokas manually or bulk upload via CSV, Microsoft Word (.docx), TXT, or JSON for the interactive Memorizer Game.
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
            🎮 Open Live Game →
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
          <span>{message.type === 'success' ? '✅' : '⚠️'}</span>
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
          📜 Memorizer Shlokas ({items.length})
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
          {editingId ? '✏️ Editing Shloka' : '➕ Add Manually'}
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
          📥 Bulk Upload (CSV / Word / TXT)
        </button>
      </div>

      {/* TAB 1: POOL LIST */}
      {activeTab === 'list' && (
        <>
          <div style={{ display: 'flex', gap: '8px', marginBottom: '20px' }}>
            {(['ALL', 'PUBLISHED', 'DRAFT'] as const).map((k) => (
              <button
                key={k}
                onClick={() => setStatusFilter(k)}
                style={{
                  padding: '6px 14px',
                  borderRadius: '999px',
                  border: statusFilter === k ? '1px solid #f26422' : '1px solid rgba(255,255,255,0.1)',
                  background: statusFilter === k ? 'rgba(242,100,34,0.18)' : 'rgba(255,255,255,0.03)',
                  color: statusFilter === k ? '#ff9d70' : '#cbd5e1',
                  fontSize: '0.8rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                {k === 'ALL' ? `All (${items.length})` : k === 'PUBLISHED' ? '✅ Published' : '📝 Drafts'}
              </button>
            ))}
          </div>

          {loading ? (
            <div style={{ textAlign: 'center', padding: '40px', color: '#888' }}>⏱ Loading Memorizer Pool...</div>
          ) : filteredItems.length === 0 ? (
            <div className="admin-card" style={{ textAlign: 'center', padding: '60px 20px', color: '#888' }}>
              <span style={{ fontSize: '3rem', display: 'block', marginBottom: '12px' }}>🎮</span>
              <h3 style={{ color: '#ccc' }}>No custom Memorizer Shlokas yet</h3>
              <p style={{ fontSize: '0.9rem', marginTop: '6px' }}>
                Add Shlokas manually or bulk upload a CSV, Word (.docx), or TXT file. Built-in starter Shlokas remain active automatically.
              </p>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              {filteredItems.map((item) => {
                const isDraft = item.status === 'DRAFT';
                const isBusy = busyId === item.id;
                return (
                  <div key={item.id} className="admin-card" style={{ padding: '22px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px', marginBottom: '12px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                        <strong style={{ fontSize: '1.1rem', color: '#fff' }}>{item.title}</strong>
                        <span className="admin-badge admin-badge-primary">📖 {item.source}</span>
                        <span
                          style={{
                            fontSize: '0.72rem',
                            fontWeight: 800,
                            padding: '3px 9px',
                            borderRadius: '999px',
                            background: isDraft ? 'rgba(251,191,36,0.14)' : 'rgba(70,211,105,0.14)',
                            color: isDraft ? '#fbbf24' : '#46d369',
                          }}
                        >
                          {isDraft ? '📝 DRAFT' : '✅ PUBLISHED'}
                        </span>
                      </div>

                      <div style={{ display: 'flex', gap: '8px' }}>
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
                          ✏️ Edit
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
                          {isDraft ? '✅ Publish' : '📝 Draft'}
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
                          🗑️ Delete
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

      {/* TAB 2: ADD / EDIT MANUALLY */}
      {activeTab === 'add' && (
        <form onSubmit={handleManualSave} className="admin-card" style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
          <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr 1fr', gap: '16px' }}>
            <div className="admin-form-group">
              <label>Shloka Title (Shown in Game Dropdown)</label>
              <input
                required
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Bhagavad Gita 2.47 - Karma Yoga"
              />
            </div>

            <div className="admin-form-group">
              <label>Source / Book</label>
              <input
                type="text"
                value={source}
                onChange={(e) => setSource(e.target.value)}
                placeholder="e.g. Bhagavad Gita"
              />
            </div>

            <div className="admin-form-group">
              <label>Status</label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value === 'DRAFT' ? 'DRAFT' : 'PUBLISHED')}
                style={{
                  width: '100%',
                  padding: '11px',
                  background: '#0f172a',
                  border: '1px solid rgba(255,255,255,0.12)',
                  borderRadius: '8px',
                  color: '#fff',
                }}
              >
                <option value="PUBLISHED">✅ Published</option>
                <option value="DRAFT">📝 Draft</option>
              </select>
            </div>
          </div>

          <div className="admin-form-group">
            <label>Sanskrit Shloka Text (auto-tokenized into word puzzle blocks)</label>
            <textarea
              required
              rows={3}
              value={sanskrit}
              onChange={(e) => setSanskrit(e.target.value)}
              placeholder="कर्मण्येवाधिकारस्ते मा फलेषु कदाचन । मा कर्मफलहेतुर्भूर्मा ते सङ्गोऽस्त्वकर्मणि ॥"
            />
          </div>

          <div className="admin-form-group">
            <label>English Meaning / Translation (Optional)</label>
            <textarea
              rows={2}
              value={translation}
              onChange={(e) => setTranslation(e.target.value)}
              placeholder="You have a right to perform your prescribed duty..."
            />
          </div>

          <div className="admin-form-group">
            <label>Custom Word Blocks (Optional, semicolon separated — leave blank to auto-split words)</label>
            <input
              type="text"
              value={customWordsText}
              onChange={(e) => setCustomWordsText(e.target.value)}
              placeholder="कर्मण्येवाधिकारस्ते; मा; फलेषु; कदाचन; ..."
            />
          </div>

          {/* Live Puzzle Block Preview */}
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

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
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
              {busyId === 'form' ? '⏱ Saving...' : editingId ? '💾 Update Shloka' : '💾 Add Shloka to Game'}
            </button>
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

            <div className="admin-form-group">
              <label>Default Status for Imported Items</label>
              <select
                value={bulkDefaultStatus}
                onChange={(e) => setBulkDefaultStatus(e.target.value === 'DRAFT' ? 'DRAFT' : 'PUBLISHED')}
                style={{
                  width: '100%',
                  padding: '10px',
                  background: '#0f172a',
                  border: '1px solid rgba(255,255,255,0.12)',
                  borderRadius: '8px',
                  color: '#fff',
                }}
              >
                <option value="PUBLISHED">✅ Published immediately in Game</option>
                <option value="DRAFT">📝 Import as Drafts</option>
              </select>
            </div>

            <div className="admin-form-group">
              <label>Or Paste CSV / Text Blocks Directly</label>
              <textarea
                rows={7}
                value={rawText}
                onChange={(e) => setRawText(e.target.value)}
                placeholder={'title,sanskrit,translation,source,words\n"Ganesha Vandana","वक्रतुण्ड महाकाय सूर्यकोटि समप्रभ । निर्विघ्नं कुरु मे देव सर्वकार्येषु सर्वदा ॥","O Lord Ganesha of curved trunk...","Ganesha Purana",""'}
              />
            </div>

            <button type="submit" disabled={importing} className="btn btn-primary" style={{ width: '100%', padding: '14px' }}>
              {importing ? '⏱ Importing Shlokas...' : '📥 Import Shlokas'}
            </button>
          </form>

          <div className="admin-card">
            <h3 style={{ fontSize: '1.15rem', fontWeight: 800, color: '#f26422', marginBottom: '12px' }}>
              📋 Supported Upload Formats
            </h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '14px', fontSize: '0.84rem', color: '#94a3b8', lineHeight: 1.5 }}>
              <div>
                <strong style={{ color: '#fff' }}>1. CSV Spreadsheet (.csv):</strong>
                <div style={{ background: '#070c14', padding: '10px', borderRadius: '8px', marginTop: '6px', fontFamily: 'monospace', fontSize: '0.75rem' }}>
                  title,sanskrit,translation,source,words,status
                </div>
              </div>
              <div>
                <strong style={{ color: '#fff' }}>2. Microsoft Word (.docx):</strong>
                <p style={{ margin: '4px 0 0 0' }}>
                  Either insert a Word <strong>Table</strong> with headers (<code>Title</code>, <code>Shloka</code>, <code>Translation</code>, <code>Source</code>) or write labeled paragraphs separated by a blank line:
                </p>
                <div style={{ background: '#070c14', padding: '10px', borderRadius: '8px', marginTop: '6px', fontFamily: 'monospace', fontSize: '0.75rem' }}>
                  Title: Vakratunda Mahakaya<br />
                  Shloka: वक्रतुण्ड महाकाय सूर्यकोटि समप्रभ...<br />
                  Translation: Salutations to Lord Ganesha...<br />
                  Source: Mudgala Purana
                </div>
              </div>
              <div>
                <strong style={{ color: '#fff' }}>3. Plain Text (.txt) Pipe-Delimited:</strong>
                <div style={{ background: '#070c14', padding: '10px', borderRadius: '8px', marginTop: '6px', fontFamily: 'monospace', fontSize: '0.75rem' }}>
                  Title | Sanskrit Shloka | Translation | Source
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
