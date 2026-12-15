"use client";

import { useRef, useState } from 'react';
import Link from 'next/link';
import {
  Plus, Upload, Link2, Pencil, Eye, EyeOff, Trash2, ExternalLink, Film, ImageIcon, X, Loader2, CheckCircle2, AlertTriangle, Clock,
} from 'lucide-react';
import { createShort, updateShort, setShortHidden, deleteShort, listMicroClips, type MicroClipRow } from '../../shorts/actions';
import {
  checkMicroUpload, MICRO_VIDEO_TYPES, MICRO_IMAGE_TYPES, MICRO_MAX_VIDEO_BYTES, MICRO_MAX_IMAGE_BYTES, MICRO_TITLE_MAX, formatBytes,
  type MicroUploadKind,
} from '@/lib/micro-learning';
import { showVyomaConfirm } from '@/lib/app-dialog';
import styles from './MicroLearningAdmin.module.css';

type Notice = { type: 'success' | 'error'; text: string } | null;
type UploadState = { progress: number; fileName: string } | null;

type FormState = {
  id: string | null;
  title: string;
  description: string;
  videoUrl: string;
  thumbnailUrl: string;
  durationSeconds: number | null;
  hidden: boolean;
};

const EMPTY_FORM: FormState = { id: null, title: '', description: '', videoUrl: '', thumbnailUrl: '', durationSeconds: null, hidden: false };

function formatDuration(s: number | null): string {
  if (!s) return '';
  const m = Math.floor(s / 60);
  return m ? `${m}:${String(s % 60).padStart(2, '0')}` : `${s}s`;
}

/** Asks the server for a signed link, then PUTs the file straight to S3 with progress. */
async function uploadFile(kind: MicroUploadKind, file: File, onProgress: (pct: number) => void): Promise<string> {
  const res = await fetch('/api/admin/micro-learning/upload-url', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ kind, fileName: file.name, contentType: file.type, size: file.size }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.uploadUrl) throw new Error(data.error || 'Could not prepare the upload.');

  await new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('PUT', data.uploadUrl);
    xhr.setRequestHeader('Content-Type', file.type);
    xhr.upload.onprogress = e => { if (e.lengthComputable) onProgress(Math.round((e.loaded / e.total) * 100)); };
    xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new Error(`Upload failed (${xhr.status}).`)));
    xhr.onerror = () => reject(new Error('Upload failed. Check your connection and try again.'));
    xhr.send(file);
  });
  return data.publicUrl as string;
}

function readVideoMeta(file: File): Promise<{ duration: number; vertical: boolean } | null> {
  return new Promise(resolve => {
    const url = URL.createObjectURL(file);
    const v = document.createElement('video');
    v.preload = 'metadata';
    v.onloadedmetadata = () => {
      resolve({ duration: Number.isFinite(v.duration) ? Math.round(v.duration) : 0, vertical: v.videoHeight >= v.videoWidth });
      URL.revokeObjectURL(url);
    };
    v.onerror = () => { resolve(null); URL.revokeObjectURL(url); };
    v.src = url;
  });
}

export default function MicroLearningAdmin({ initialClips, loadError }: { initialClips: MicroClipRow[]; loadError: string | null }) {
  const [clips, setClips] = useState<MicroClipRow[]>(initialClips);
  const [form, setForm] = useState<FormState | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [notice, setNotice] = useState<Notice>(loadError ? { type: 'error', text: loadError } : null);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [videoUpload, setVideoUpload] = useState<UploadState>(null);
  const [thumbUpload, setThumbUpload] = useState<UploadState>(null);
  const [videoMode, setVideoMode] = useState<'upload' | 'link'>('upload');
  const [orientationWarning, setOrientationWarning] = useState(false);
  const formRef = useRef<HTMLDivElement>(null);

  const uploading = Boolean(videoUpload || thumbUpload);

  function openForm(clip?: MicroClipRow) {
    setForm(clip
      ? { id: clip.id, title: clip.title, description: clip.description, videoUrl: clip.videoUrl, thumbnailUrl: clip.thumbnailUrl, durationSeconds: clip.durationSeconds, hidden: clip.hidden }
      : EMPTY_FORM);
    setVideoMode(clip ? 'link' : 'upload');
    setFieldErrors({});
    setNotice(null);
    setOrientationWarning(false);
    requestAnimationFrame(() => formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
  }

  async function refresh() {
    try { setClips(await listMicroClips()); } catch { /* keep current list */ }
  }

  async function handleFile(kind: MicroUploadKind, file: File | undefined) {
    if (!file || !form) return;
    const problem = checkMicroUpload({ kind, contentType: file.type, size: file.size });
    if (problem) { setFieldErrors(e => ({ ...e, [kind === 'video' ? 'videoUrl' : 'thumbnailUrl']: problem })); return; }
    setFieldErrors(e => ({ ...e, [kind === 'video' ? 'videoUrl' : 'thumbnailUrl']: '' }));
    const setUpload = kind === 'video' ? setVideoUpload : setThumbUpload;
    setUpload({ progress: 0, fileName: file.name });

    if (kind === 'video') {
      const meta = await readVideoMeta(file);
      if (meta) {
        setOrientationWarning(!meta.vertical);
        setForm(f => (f ? { ...f, durationSeconds: meta.duration || f.durationSeconds } : f));
      }
    }
    try {
      const url = await uploadFile(kind, file, pct => setUpload({ progress: pct, fileName: file.name }));
      setForm(f => (f ? { ...f, ...(kind === 'video' ? { videoUrl: url } : { thumbnailUrl: url }) } : f));
      if (kind === 'video' && !form.title) {
        const guess = file.name.replace(/\.[a-z0-9]+$/i, '').replace(/[-_]+/g, ' ').trim().slice(0, MICRO_TITLE_MAX);
        setForm(f => (f && !f.title ? { ...f, title: guess } : f));
      }
    } catch (e) {
      setFieldErrors(errs => ({ ...errs, [kind === 'video' ? 'videoUrl' : 'thumbnailUrl']: e instanceof Error ? e.message : 'Upload failed.' }));
    } finally {
      setUpload(null);
    }
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!form || uploading) return;
    setSaving(true);
    setNotice(null);
    const fd = new FormData();
    fd.set('title', form.title);
    fd.set('description', form.description);
    fd.set('videoUrl', form.videoUrl);
    fd.set('thumbnailUrl', form.thumbnailUrl);
    fd.set('durationSeconds', String(form.durationSeconds ?? ''));
    fd.set('hidden', String(form.hidden));
    try {
      const res = form.id ? await updateShort(form.id, fd) : await createShort(fd);
      if (res.success) {
        setNotice({ type: 'success', text: form.id ? 'Clip updated.' : form.hidden ? 'Clip saved as hidden.' : 'Clip published to Micro Learning.' });
        setForm(null);
        await refresh();
      } else {
        setFieldErrors(res.fieldErrors || {});
        setNotice({ type: 'error', text: res.error });
      }
    } catch (err) {
      setNotice({ type: 'error', text: err instanceof Error && err.message.includes('Forbidden') ? 'You do not have access to change Micro Learning.' : 'Could not save the clip. Please try again.' });
    } finally {
      setSaving(false);
    }
  }

  async function toggleHidden(clip: MicroClipRow) {
    setBusyId(clip.id);
    const res = await setShortHidden(clip.id, !clip.hidden).catch(() => ({ success: false as const, error: 'Could not update the clip.' }));
    if (res.success) {
      setClips(list => list.map(c => (c.id === clip.id ? { ...c, hidden: !clip.hidden } : c)));
      setNotice({ type: 'success', text: clip.hidden ? `"${clip.title}" is live again.` : `"${clip.title}" is hidden from the feed.` });
    } else setNotice({ type: 'error', text: res.error });
    setBusyId(null);
  }

  async function remove(clip: MicroClipRow) {
    const ok = await showVyomaConfirm({
      title: 'Delete this clip?',
      message: `"${clip.title}" will be removed from Micro Learning and its uploaded files deleted. This can't be undone. To take it down temporarily, hide it instead.`,
      variant: 'warning',
      confirmLabel: 'Delete clip',
    });
    if (!ok) return;
    setBusyId(clip.id);
    const res = await deleteShort(clip.id).catch(() => ({ success: false as const, error: 'Could not delete the clip.' }));
    if (res.success) {
      setClips(list => list.filter(c => c.id !== clip.id));
      setNotice({ type: 'success', text: `"${clip.title}" deleted.` });
      if (form?.id === clip.id) setForm(null);
    } else setNotice({ type: 'error', text: res.error });
    setBusyId(null);
  }

  const liveCount = clips.filter(c => !c.hidden).length;

  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <div>
          <h1 className={styles.title}><Film size="0.9em" aria-hidden="true" /> Micro Learning</h1>
          <p className={styles.subtitle}>
            Short vertical (9:16) clips for the <Link href="/shorts" target="_blank" className={styles.inlineLink}>Micro Learning feed <ExternalLink size={12} aria-hidden="true" /></Link>.
            {' '}{clips.length} clip{clips.length === 1 ? '' : 's'}, {liveCount} live.
          </p>
        </div>
        {!form && (
          <button type="button" className={styles.primaryBtn} onClick={() => openForm()}>
            <Plus size={16} aria-hidden="true" /> Add clip
          </button>
        )}
      </div>

      <div aria-live="polite">
        {notice && (
          <div className={notice.type === 'success' ? styles.noticeOk : styles.noticeErr} role={notice.type === 'error' ? 'alert' : 'status'}>
            {notice.type === 'success' ? <CheckCircle2 size={16} aria-hidden="true" /> : <AlertTriangle size={16} aria-hidden="true" />}
            <span>{notice.text}</span>
            <button type="button" className={styles.iconBtn} onClick={() => setNotice(null)} aria-label="Dismiss message"><X size={14} aria-hidden="true" /></button>
          </div>
        )}
      </div>

      {form && (
        <div ref={formRef} className={styles.panel}>
          <div className={styles.panelHead}>
            <h2>{form.id ? 'Edit clip' : 'Add a clip'}</h2>
            <button type="button" className={styles.iconBtn} onClick={() => setForm(null)} aria-label="Close form" disabled={saving}><X size={18} aria-hidden="true" /></button>
          </div>

          <form onSubmit={save} noValidate className={styles.formGrid}>
            <div className={styles.mediaCol}>
              {/* VIDEO */}
              <div className={styles.field}>
                <div className={styles.labelRow}>
                  <span className={styles.label} id="video-label">Video <span className={styles.req}>*</span></span>
                  <div className={styles.segmented} role="group" aria-label="How to add the video">
                    <button type="button" aria-pressed={videoMode === 'upload'} onClick={() => setVideoMode('upload')}><Upload size={13} aria-hidden="true" /> Upload</button>
                    <button type="button" aria-pressed={videoMode === 'link'} onClick={() => setVideoMode('link')}><Link2 size={13} aria-hidden="true" /> Link</button>
                  </div>
                </div>

                {form.videoUrl && !videoUpload ? (
                  <div className={styles.videoPreview}>
                    <video src={form.videoUrl} controls playsInline preload="metadata" poster={form.thumbnailUrl || undefined} aria-labelledby="video-label" />
                    <div className={styles.previewBar}>
                      {form.durationSeconds ? <span><Clock size={12} aria-hidden="true" /> {formatDuration(form.durationSeconds)}</span> : <span />}
                      <button type="button" className={styles.linkBtn} onClick={() => { setForm({ ...form, videoUrl: '' }); setOrientationWarning(false); }}>Replace video</button>
                    </div>
                  </div>
                ) : videoMode === 'upload' ? (
                  <label className={`${styles.dropzone} ${videoUpload ? styles.dropzoneBusy : ''}`}>
                    <input
                      type="file"
                      accept={Object.keys(MICRO_VIDEO_TYPES).join(',')}
                      className={styles.srOnly}
                      disabled={Boolean(videoUpload)}
                      onChange={e => { handleFile('video', e.target.files?.[0]); e.target.value = ''; }}
                    />
                    {videoUpload ? (
                      <>
                        <Loader2 size={26} className="spin-icon" aria-hidden="true" />
                        <span className={styles.dropTitle}>Uploading {videoUpload.fileName}</span>
                        <div className={styles.progress} role="progressbar" aria-valuenow={videoUpload.progress} aria-valuemin={0} aria-valuemax={100} aria-label="Video upload progress">
                          <div style={{ width: `${videoUpload.progress}%` }} />
                        </div>
                        <span className={styles.hint}>{videoUpload.progress}% · keep this tab open</span>
                      </>
                    ) : (
                      <>
                        <Film size={28} aria-hidden="true" />
                        <span className={styles.dropTitle}>Choose a video file</span>
                        <span className={styles.hint}>MP4, WebM or MOV · up to {formatBytes(MICRO_MAX_VIDEO_BYTES)} · vertical 9:16 works best</span>
                      </>
                    )}
                  </label>
                ) : (
                  <input
                    type="url"
                    className={styles.input}
                    placeholder="https://…/clip.mp4"
                    value={form.videoUrl}
                    aria-labelledby="video-label"
                    aria-invalid={Boolean(fieldErrors.videoUrl)}
                    onChange={e => setForm({ ...form, videoUrl: e.target.value })}
                  />
                )}
                {orientationWarning && <p className={styles.warn}><AlertTriangle size={13} aria-hidden="true" /> This video is landscape. The feed is vertical, so it will show with bars.</p>}
                {fieldErrors.videoUrl && <p className={styles.error}>{fieldErrors.videoUrl}</p>}
              </div>

              {/* THUMBNAIL */}
              <div className={styles.field}>
                <span className={styles.label} id="thumb-label">Thumbnail <span className={styles.optional}>optional</span></span>
                <div className={styles.thumbRow}>
                  <div className={styles.thumbBox}>
                    {thumbUpload ? <Loader2 size={20} className="spin-icon" aria-hidden="true" />
                      : form.thumbnailUrl ? <img src={form.thumbnailUrl} alt="Thumbnail preview" />
                      : <ImageIcon size={22} aria-hidden="true" />}
                  </div>
                  <div className={styles.thumbActions}>
                    <label className={styles.secondaryBtn}>
                      <input
                        type="file"
                        accept={Object.keys(MICRO_IMAGE_TYPES).join(',')}
                        className={styles.srOnly}
                        disabled={Boolean(thumbUpload)}
                        onChange={e => { handleFile('thumbnail', e.target.files?.[0]); e.target.value = ''; }}
                      />
                      <Upload size={14} aria-hidden="true" /> {thumbUpload ? `${thumbUpload.progress}%` : form.thumbnailUrl ? 'Change image' : 'Upload image'}
                    </label>
                    {form.thumbnailUrl && !thumbUpload && (
                      <button type="button" className={styles.linkBtn} onClick={() => setForm({ ...form, thumbnailUrl: '' })}>Remove</button>
                    )}
                    <span className={styles.hint}>JPG, PNG or WebP · up to {formatBytes(MICRO_MAX_IMAGE_BYTES)}. Without one, the video&apos;s first frame is used.</span>
                  </div>
                </div>
                {fieldErrors.thumbnailUrl && <p className={styles.error}>{fieldErrors.thumbnailUrl}</p>}
              </div>
            </div>

            <div className={styles.detailsCol}>
              <div className={styles.field}>
                <label className={styles.label} htmlFor="clip-title">Title <span className={styles.req}>*</span></label>
                <input
                  id="clip-title"
                  className={styles.input}
                  value={form.title}
                  maxLength={MICRO_TITLE_MAX}
                  placeholder="e.g. Master this Sandhi in 60 seconds"
                  aria-invalid={Boolean(fieldErrors.title)}
                  onChange={e => setForm({ ...form, title: e.target.value })}
                />
                <span className={styles.counter}>{form.title.length}/{MICRO_TITLE_MAX}</span>
                {fieldErrors.title && <p className={styles.error}>{fieldErrors.title}</p>}
              </div>

              <div className={styles.field}>
                <label className={styles.label} htmlFor="clip-desc">Description <span className={styles.optional}>optional</span></label>
                <textarea
                  id="clip-desc"
                  className={styles.input}
                  rows={4}
                  value={form.description}
                  placeholder="What will learners take away? Hashtags are fine."
                  aria-invalid={Boolean(fieldErrors.description)}
                  onChange={e => setForm({ ...form, description: e.target.value })}
                />
                {fieldErrors.description && <p className={styles.error}>{fieldErrors.description}</p>}
              </div>

              <label className={styles.toggle}>
                <input type="checkbox" checked={!form.hidden} onChange={e => setForm({ ...form, hidden: !e.target.checked })} />
                <span>
                  <strong>Show in the feed</strong>
                  <span className={styles.hint}>Untick to save it hidden and publish later.</span>
                </span>
              </label>

              <div className={styles.formActions}>
                <button type="button" className={styles.secondaryBtn} onClick={() => setForm(null)} disabled={saving}>Cancel</button>
                <button type="submit" className={styles.primaryBtn} disabled={saving || uploading}>
                  {saving ? <><Loader2 size={15} className="spin-icon" aria-hidden="true" /> Saving…</>
                    : uploading ? 'Wait for upload…'
                    : form.id ? 'Save changes' : form.hidden ? 'Save hidden' : 'Publish clip'}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {clips.length === 0 && !loadError ? (
        <div className={styles.empty}>
          <Film size={34} aria-hidden="true" />
          <p><strong>No Micro Learning clips yet.</strong></p>
          <p className={styles.hint}>Add the first one and it appears on the Micro Learning page.</p>
          {!form && <button type="button" className={styles.primaryBtn} onClick={() => openForm()}><Plus size={16} aria-hidden="true" /> Add clip</button>}
        </div>
      ) : (
        <ul className={styles.grid}>
          {clips.map(clip => (
            <li key={clip.id} className={`${styles.card} ${clip.hidden ? styles.cardHidden : ''}`}>
              <div className={styles.cardMedia}>
                {clip.thumbnailUrl
                  ? <img src={clip.thumbnailUrl} alt="" loading="lazy" />
                  : clip.videoUrl
                    ? <video src={`${clip.videoUrl}#t=0.5`} preload="metadata" muted playsInline aria-hidden="true" />
                    : <Film size={26} aria-hidden="true" />}
                <span className={clip.hidden ? styles.badgeHidden : styles.badgeLive}>{clip.hidden ? 'Hidden' : 'Live'}</span>
                {clip.durationSeconds ? <span className={styles.badgeTime}>{formatDuration(clip.durationSeconds)}</span> : null}
              </div>
              <div className={styles.cardBody}>
                <h3 title={clip.title}>{clip.title}</h3>
                <p className={styles.meta}>
                  {new Date(clip.createdAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })} · {clip.views} view{clip.views === 1 ? '' : 's'}
                </p>
                <div className={styles.cardActions}>
                  <button type="button" className={styles.actionBtn} onClick={() => openForm(clip)} disabled={busyId === clip.id}>
                    <Pencil size={14} aria-hidden="true" /> Edit
                  </button>
                  <button type="button" className={styles.actionBtn} onClick={() => toggleHidden(clip)} disabled={busyId === clip.id}>
                    {clip.hidden ? <><Eye size={14} aria-hidden="true" /> Show</> : <><EyeOff size={14} aria-hidden="true" /> Hide</>}
                  </button>
                  <button type="button" className={`${styles.actionBtn} ${styles.danger}`} onClick={() => remove(clip)} disabled={busyId === clip.id} aria-label={`Delete ${clip.title}`}>
                    <Trash2 size={14} aria-hidden="true" />
                  </button>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
