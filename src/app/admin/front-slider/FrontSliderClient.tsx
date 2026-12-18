"use client";

import { useMemo, useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowDown,
  ArrowUp,
  Check,
  ExternalLink,
  Image as ImageIcon,
  Layers,
  Plus,
  Save,
  Search,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { saveCustomFrontSlides, saveFrontSliderSelection } from './actions';
import {
  MAX_FRONT_SLIDER_ITEMS,
  sortSliderCourses,
  type CustomFrontSliderItem,
} from '@/lib/front-slider';
import { actionErrorText, STALE_BUILD_MESSAGE } from '@/lib/stale-build';

export interface FrontSliderCourseItem {
  id: string;
  title: string;
  category: string | null;
  contentType: string;
  accessLevel: string;
  thumbnailUrl: string | null;
  isPrivate: boolean;
  featuredInSlider: boolean;
  views: number;
  episodeCount: number;
  createdAtIso: string;
}

export default function FrontSliderClient({
  initialCourses,
  initialOrderIds,
  initialCustomSlides = [],
}: {
  initialCourses: FrontSliderCourseItem[];
  initialOrderIds: string[];
  initialCustomSlides?: CustomFrontSliderItem[];
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const initialSelectedIds = useMemo(() => {
    const featured = initialCourses
      .filter((c) => c.featuredInSlider)
      .map((c) => ({ ...c, createdAt: c.createdAtIso }));
    return sortSliderCourses(featured, initialOrderIds).map((c) => c.id);
  }, [initialCourses, initialOrderIds]);

  const [selectedIds, setSelectedIds] = useState<string[]>(initialSelectedIds);
  const [savedIds, setSavedIds] = useState<string[]>(initialSelectedIds);

  const [searchQuery, setSearchQuery] = useState('');
  const [contentTypeFilter, setContentTypeFilter] = useState('ALL');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [selectionFilter, setSelectionFilter] = useState<
    'ALL' | 'IN_SLIDER' | 'NOT_IN_SLIDER' | 'PUBLIC_ONLY'
  >('ALL');
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const [activeSubMenu, setActiveSubMenu] = useState<'CATALOG' | 'MANUAL'>('CATALOG');
  const [showInlineManualForm, setShowInlineManualForm] = useState(false);
  const [customSlides, setCustomSlides] = useState<CustomFrontSliderItem[]>(initialCustomSlides);
  const [customTitle, setCustomTitle] = useState('');
  const [customDescription, setCustomDescription] = useState('');
  const [customImageMode, setCustomImageMode] = useState<'UPLOAD' | 'URL'>('UPLOAD');
  const [customImageUrl, setCustomImageUrl] = useState('');
  const [imageUploading, setImageUploading] = useState(false);
  const [customLinkUrl, setCustomLinkUrl] = useState('');
  const [customIsLive, setCustomIsLive] = useState(false);

  const handleCustomImageFile = (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setFeedback({ type: 'error', text: 'Please select a valid image file.' });
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setFeedback({ type: 'error', text: 'Image is larger than 5 MB. Please choose a smaller image.' });
      return;
    }
    // Upload the file to media storage and keep only its link. (Sending the image itself with the
    // slide list went over the 1 MB Server Action limit and failed for normal photos.)
    setImageUploading(true);
    setFeedback(null);
    const fd = new FormData();
    fd.append('file', file);
    fd.append('folder', 'slides');
    fd.append('label', customTitle || file.name.replace(/\.[^/.]+$/, ''));
    fetch('/api/upload', { method: 'POST', body: fd })
      .then(async (res) => {
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data?.success || !data?.url) throw new Error(data?.error || 'Image upload failed. Please try again.');
        setCustomImageUrl(data.url);
      })
      .catch((err) => {
        setCustomImageUrl('');
        setFeedback({ type: 'error', text: actionErrorText(err) || 'Image upload failed. Please try again.' });
      })
      .finally(() => setImageUploading(false));
  };

  const handleAddCustomSlide = () => {
    if (imageUploading) {
      setFeedback({ type: 'error', text: 'The image is still uploading. Please wait a moment.' });
      return;
    }
    if (!customImageUrl.trim()) {
      setFeedback({ type: 'error', text: 'Please upload an image or enter an image URL.' });
      return;
    }
    if (!customTitle.trim()) {
      setFeedback({ type: 'error', text: 'Please enter a title for the custom slide.' });
      return;
    }
    const nextSlides: CustomFrontSliderItem[] = [
      ...customSlides,
      {
        id: `custom_${Date.now()}`,
        title: customTitle.trim(),
        description: customDescription.trim(),
        imageUrl: customImageUrl.trim(),
        linkUrl: customLinkUrl.trim(),
        isLive: customIsLive,
        createdAtIso: new Date().toISOString(),
      },
    ];
    setCustomSlides(nextSlides);
    setCustomTitle('');
    setCustomDescription('');
    setCustomImageUrl('');
    setCustomLinkUrl('');
    setCustomIsLive(false);
    startTransition(async () => {
      try {
        await saveCustomFrontSlides(nextSlides);
        setFeedback({ type: 'success', text: 'Custom slide saved.' });
      } catch (err: any) {
        setFeedback({ type: 'error', text: actionErrorText(err) || 'Failed to save custom slide.' });
      }
    });
  };

  const handleToggleCustomSlideLive = (id: string) => {
    const nextSlides = customSlides.map((s) => (s.id === id ? { ...s, isLive: !s.isLive } : s));
    setCustomSlides(nextSlides);
    startTransition(async () => {
      try {
        await saveCustomFrontSlides(nextSlides);
        setFeedback({ type: 'success', text: 'Custom slide visibility updated.' });
      } catch (err: any) {
        setFeedback({ type: 'error', text: err?.message || 'Failed to update custom slide.' });
      }
    });
  };

  const handleRemoveCustomSlide = (id: string) => {
    const nextSlides = customSlides.filter((s) => s.id !== id);
    setCustomSlides(nextSlides);
    startTransition(async () => {
      try {
        await saveCustomFrontSlides(nextSlides);
        setFeedback({ type: 'success', text: 'Custom slide removed.' });
      } catch (err: any) {
        setFeedback({ type: 'error', text: actionErrorText(err) || 'Failed to remove custom slide.' });
      }
    });
  };

  const courseById = useMemo(() => {
    const map = new Map<string, FrontSliderCourseItem>();
    for (const c of initialCourses) {
      map.set(c.id, c);
    }
    return map;
  }, [initialCourses]);

  const selectedCourses = useMemo(
    () =>
      selectedIds
        .map((id) => courseById.get(id))
        .filter((c): c is FrontSliderCourseItem => Boolean(c)),
    [selectedIds, courseById]
  );

  const isDirty = useMemo(() => {
    if (selectedIds.length !== savedIds.length) return true;
    return selectedIds.some((id, idx) => id !== savedIds[idx]);
  }, [selectedIds, savedIds]);

  const categoriesList = useMemo(() => {
    const set = new Set<string>();
    for (const c of initialCourses) {
      if (c.category) set.add(c.category);
    }
    return Array.from(set).sort();
  }, [initialCourses]);

  const contentTypesList = useMemo(() => {
    const set = new Set<string>();
    for (const c of initialCourses) {
      if (c.contentType) set.add(c.contentType);
    }
    return Array.from(set).sort();
  }, [initialCourses]);

  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);

  const filteredCatalog = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    return initialCourses.filter((c) => {
      const matchesText =
        !q ||
        c.title.toLowerCase().includes(q) ||
        (c.category && c.category.toLowerCase().includes(q)) ||
        (c.contentType && c.contentType.toLowerCase().includes(q));
      const matchesType =
        contentTypeFilter === 'ALL' || c.contentType === contentTypeFilter;
      const matchesCat =
        categoryFilter === 'ALL' || c.category === categoryFilter;
      const inSlider = selectedSet.has(c.id);
      const matchesSel =
        selectionFilter === 'ALL' ||
        (selectionFilter === 'IN_SLIDER' && inSlider) ||
        (selectionFilter === 'NOT_IN_SLIDER' && !inSlider) ||
        (selectionFilter === 'PUBLIC_ONLY' && !c.isPrivate);
      return matchesText && matchesType && matchesCat && matchesSel;
    });
  }, [
    initialCourses,
    searchQuery,
    contentTypeFilter,
    categoryFilter,
    selectionFilter,
    selectedSet,
  ]);

  function toggleCourse(courseId: string) {
    setFeedback(null);
    setSelectedIds((prev) => {
      if (prev.includes(courseId)) {
        return prev.filter((id) => id !== courseId);
      }
      return [...prev, courseId];
    });
  }

  function moveSlide(index: number, direction: -1 | 1) {
    setFeedback(null);
    setSelectedIds((prev) => {
      const target = index + direction;
      if (target < 0 || target >= prev.length) return prev;
      const copy = [...prev];
      const [item] = copy.splice(index, 1);
      copy.splice(target, 0, item);
      return copy;
    });
  }

  function moveSlideToTop(index: number) {
    if (index <= 0) return;
    setFeedback(null);
    setSelectedIds((prev) => {
      const copy = [...prev];
      const [item] = copy.splice(index, 1);
      copy.unshift(item);
      return copy;
    });
  }

  function clearAllSlides() {
    setFeedback(null);
    setSelectedIds([]);
  }

  function handleSave() {
    setFeedback(null);
    startTransition(async () => {
      try {
        const res = await saveFrontSliderSelection(selectedIds);
        setSavedIds(selectedIds);
        router.refresh();
        setFeedback({
          type: 'success',
          text:
            res.selectedCount > 0
              ? `Front Slider updated with ${res.selectedCount} slide${res.selectedCount === 1 ? '' : 's'} in exact display order.`
              : 'Front Slider cleared. Homepage will automatically display top popular courses until slides are selected.',
        });
      } catch (err: any) {
        setFeedback({
          type: 'error',
          text: actionErrorText(err) || 'Failed to save Front Slider selection.',
        });
      }
    });
  }

  const publicSelectedCount = selectedCourses.filter((c) => !c.isPrivate).length;

  return (
    <div style={{ paddingBottom: '60px' }}>
      {/* HEADER BAR */}
      <div
        className="admin-header"
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'flex-end',
          flexWrap: 'wrap',
          gap: '16px',
          marginBottom: '24px',
        }}
      >
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '6px' }}>
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                padding: '4px 10px',
                borderRadius: '999px',
                background: 'rgba(242, 100, 34, 0.14)',
                border: '1px solid rgba(242, 100, 34, 0.35)',
                color: '#fb923c',
                fontSize: '0.72rem',
                fontWeight: 800,
                letterSpacing: '0.5px',
                textTransform: 'uppercase',
              }}
            >
              <Sparkles size={13} /> Homepage Hero Carousel
            </span>
            <span style={{ fontSize: '0.78rem', color: '#94a3b8', fontWeight: 700 }}>
              {publicSelectedCount} Public Active • {selectedCourses.length} Total Selected
            </span>
          </div>
          <h1 style={{ fontSize: '2rem', fontWeight: 900, margin: 0 }}>
            Front Slider Manager
          </h1>
          <p style={{ color: '#94a3b8', fontSize: '0.88rem', marginTop: '6px', maxWidth: '680px' }}>
            Select which courses, ebooks, audios, or games appear in the primary homepage Front Slider and arrange their exact playback order.
          </p>
        </div>

        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center' }}>
          <Link
            href="/"
            target="_blank"
            rel="noopener noreferrer"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '7px',
              padding: '10px 16px',
              borderRadius: '8px',
              background: 'rgba(255,255,255,0.05)',
              border: '1px solid rgba(255,255,255,0.14)',
              color: '#e2e8f0',
              fontWeight: 700,
              fontSize: '0.86rem',
              textDecoration: 'none',
            }}
          >
            <ExternalLink size={15} /> Preview Homepage
          </Link>

          <button
            type="button"
            disabled={isPending || !isDirty}
            onClick={handleSave}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '8px',
              padding: '11px 22px',
              borderRadius: '8px',
              border: 'none',
              background: isDirty
                ? 'linear-gradient(135deg, #f26422 0%, #ff8c53 100%)'
                : 'rgba(70, 211, 105, 0.14)',
              color: isDirty ? '#ffffff' : '#46d369',
              fontWeight: 800,
              fontSize: '0.9rem',
              cursor: isPending || !isDirty ? 'default' : 'pointer',
              opacity: isPending ? 0.7 : 1,
              boxShadow: isDirty ? '0 4px 18px rgba(242, 100, 34, 0.35)' : 'none',
            }}
          >
            <Save size={16} />
            {isPending
              ? 'Saving Front Slider...'
              : isDirty
              ? 'Save Front Slider'
              : 'All Changes Saved'}
          </button>
        </div>
      </div>

      {/* SUB-MENU TABS */}
      <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', marginBottom: '20px', borderBottom: '1px solid rgba(255,255,255,0.08)', paddingBottom: '12px' }}>
        <button
          type="button"
          onClick={() => setActiveSubMenu('CATALOG')}
          style={{
            padding: '9px 18px',
            borderRadius: '10px',
            border: activeSubMenu === 'CATALOG' ? '1px solid #f26422' : '1px solid rgba(255,255,255,0.12)',
            background: activeSubMenu === 'CATALOG' ? 'rgba(242,100,34,0.18)' : 'rgba(255,255,255,0.04)',
            color: activeSubMenu === 'CATALOG' ? '#fff' : '#94a3b8',
            fontWeight: 800,
            fontSize: '0.85rem',
            cursor: 'pointer',
          }}
        >
          Course Catalog Slides ({selectedCourses.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveSubMenu('MANUAL')}
          style={{
            padding: '9px 18px',
            borderRadius: '10px',
            border: activeSubMenu === 'MANUAL' ? '1px solid #f26422' : '1px solid rgba(255,255,255,0.12)',
            background: activeSubMenu === 'MANUAL' ? 'rgba(242,100,34,0.18)' : 'rgba(255,255,255,0.04)',
            color: activeSubMenu === 'MANUAL' ? '#fff' : '#94a3b8',
            fontWeight: 800,
            fontSize: '0.85rem',
            cursor: 'pointer',
          }}
        >
          Manual Custom Slides ({customSlides.length})
        </button>
      </div>

      {activeSubMenu === 'CATALOG' && (
      <>
      {/* FEEDBACK BANNER */}
      {feedback && (
        <div
          style={{
            marginBottom: '20px',
            padding: '14px 18px',
            borderRadius: '10px',
            background:
              feedback.type === 'success'
                ? 'rgba(70, 211, 105, 0.12)'
                : 'rgba(239, 68, 68, 0.12)',
            border:
              feedback.type === 'success'
                ? '1px solid rgba(70, 211, 105, 0.38)'
                : '1px solid rgba(239, 68, 68, 0.38)',
            color: feedback.type === 'success' ? '#46d369' : '#f87171',
            fontWeight: 700,
            fontSize: '0.88rem',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '12px',
          }}
        >
          <span>{feedback.text}</span>
          {feedback.text === STALE_BUILD_MESSAGE && (
            <button
              type="button"
              onClick={() => window.location.reload()}
              style={{ marginLeft: 'auto', padding: '8px 14px', minHeight: '36px', borderRadius: '8px', border: '1px solid rgba(248, 113, 113, 0.5)', background: 'transparent', color: '#fca5a5', fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit' }}
            >
              Reload page
            </button>
          )}
          <button aria-label="Close"
            type="button"
            onClick={() => setFeedback(null)}
            style={{
              background: 'none',
              border: 'none',
              color: 'inherit',
              cursor: 'pointer',
              fontWeight: 900,
              fontSize: '1rem',
            }}
          >
            ✕
          </button>
        </div>
      )}

      {isDirty && (
        <div
          style={{
            marginBottom: '20px',
            padding: '11px 16px',
            borderRadius: '10px',
            background: 'rgba(251, 191, 36, 0.1)',
            border: '1px solid rgba(251, 191, 36, 0.32)',
            color: '#fbbf24',
            fontSize: '0.83rem',
            fontWeight: 700,
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '12px',
            flexWrap: 'wrap',
          }}
        >
          <span>You have unsaved Front Slider changes. Click &ldquo;Save Front Slider&rdquo; to publish them to the homepage.</span>
          <button
            type="button"
            onClick={() => {
              setSelectedIds(savedIds);
              setFeedback(null);
            }}
            style={{
              background: 'rgba(255,255,255,0.08)',
              border: '1px solid rgba(255,255,255,0.16)',
              color: '#fff',
              padding: '5px 12px',
              borderRadius: '6px',
              fontSize: '0.78rem',
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            Discard Changes
          </button>
        </div>
      )}

      {/* SECTION 1: SELECTED SLIDES LINEUP */}
      <section
        style={{
          background: 'var(--card-bg, #0b121e)',
          border: '1px solid rgba(255,255,255,0.08)',
          borderRadius: '14px',
          padding: '22px',
          marginBottom: '28px',
        }}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '12px',
            marginBottom: '16px',
          }}
        >
          <div>
            <h2 style={{ fontSize: '1.15rem', fontWeight: 800, margin: 0, display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Layers size={18} color="#f26422" />
              Active Front Slider Sequence ({selectedCourses.length + customSlides.filter((s) => s.isLive).length}/{MAX_FRONT_SLIDER_ITEMS} max shown)
            </h2>
            <p style={{ color: '#94a3b8', fontSize: '0.8rem', margin: '4px 0 0' }}>
              Slide #1 renders immediately on page load. Up to {MAX_FRONT_SLIDER_ITEMS} public items are displayed in this exact order.
            </p>
          </div>

          <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={() => setShowInlineManualForm((prev) => !prev)}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                padding: '7px 14px',
                borderRadius: '8px',
                border: '1px solid rgba(242,100,34,0.45)',
                background: showInlineManualForm ? 'rgba(242,100,34,0.22)' : 'rgba(242,100,34,0.12)',
                color: '#fb923c',
                fontSize: '0.8rem',
                fontWeight: 800,
                cursor: 'pointer',
              }}
            >
              <Plus size={14} /> {showInlineManualForm ? 'Close Manual Form' : 'Add Manual Slide'}
            </button>
            {selectedCourses.length > 0 && (
            <button
              type="button"
              onClick={clearAllSlides}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                background: 'rgba(239, 68, 68, 0.1)',
                border: '1px solid rgba(239, 68, 68, 0.28)',
                color: '#f87171',
                padding: '7px 12px',
                borderRadius: '8px',
                fontSize: '0.78rem',
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              <Trash2 size={14} /> Clear All
            </button>
          )}
          </div>
        </div>

        {showInlineManualForm && (
          <div
            style={{
              marginBottom: '18px',
              padding: '16px',
              borderRadius: '12px',
              background: 'rgba(2, 6, 14, 0.55)',
              border: '1px solid rgba(242, 100, 34, 0.3)',
            }}
          >
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '12px', marginBottom: '12px' }}>
              <input
                type="text"
                value={customTitle}
                onChange={(e) => setCustomTitle(e.target.value)}
                placeholder="Slide Title *"
                style={{ width: '100%', padding: '9px 12px', borderRadius: '8px', border: '1px solid rgba(255,255,255,0.12)', background: 'rgba(15, 23, 42, 0.7)', color: '#fff', fontSize: '0.85rem' }}
              />
              <input
                type="url"
                value={customLinkUrl}
                onChange={(e) => setCustomLinkUrl(e.target.value)}
                placeholder="Optional Link URL (https://...)"
                style={{ width: '100%', padding: '9px 12px', borderRadius: '8px', border: '1px solid rgba(255,255,255,0.12)', background: 'rgba(15, 23, 42, 0.7)', color: '#fff', fontSize: '0.85rem' }}
              />
            </div>
            <textarea
              rows={2}
              value={customDescription}
              onChange={(e) => setCustomDescription(e.target.value)}
              placeholder="Slide Description..."
              style={{ width: '100%', padding: '9px 12px', borderRadius: '8px', border: '1px solid rgba(255,255,255,0.12)', background: 'rgba(15, 23, 42, 0.7)', color: '#fff', fontSize: '0.85rem', marginBottom: '12px', resize: 'vertical' }}
            />
            <div style={{ display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap', marginBottom: '12px' }}>
              <button
                type="button"
                onClick={() => setCustomImageMode('UPLOAD')}
                style={{
                  padding: '5px 10px',
                  borderRadius: '6px',
                  border: customImageMode === 'UPLOAD' ? '1px solid #f26422' : '1px solid rgba(255,255,255,0.15)',
                  background: customImageMode === 'UPLOAD' ? 'rgba(242,100,34,0.18)' : 'transparent',
                  color: customImageMode === 'UPLOAD' ? '#fb923c' : '#cbd5e1',
                  fontWeight: 700,
                  fontSize: '0.75rem',
                  cursor: 'pointer',
                }}
              >
                Upload Image
              </button>
              <button
                type="button"
                onClick={() => setCustomImageMode('URL')}
                style={{
                  padding: '5px 10px',
                  borderRadius: '6px',
                  border: customImageMode === 'URL' ? '1px solid #f26422' : '1px solid rgba(255,255,255,0.15)',
                  background: customImageMode === 'URL' ? 'rgba(242,100,34,0.18)' : 'transparent',
                  color: customImageMode === 'URL' ? '#fb923c' : '#cbd5e1',
                  fontWeight: 700,
                  fontSize: '0.75rem',
                  cursor: 'pointer',
                }}
              >
                Image URL
              </button>
              {customImageMode === 'UPLOAD' ? (
                <>
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => handleCustomImageFile(e.target.files?.[0])}
                  style={{ color: '#cbd5e1', fontSize: '0.8rem' }}
                />
                  {imageUploading && <div role="status" style={{ color: '#fb923c', fontSize: '0.8rem', marginTop: '6px' }}>Uploading image…</div>}
                </>
              ) : (
                <input
                  type="url"
                  value={customImageUrl}
                  onChange={(e) => setCustomImageUrl(e.target.value)}
                  placeholder="Paste image URL (https://...)"
                  style={{ flex: 1, minWidth: '220px', padding: '8px 10px', borderRadius: '8px', border: '1px solid rgba(255,255,255,0.12)', background: 'rgba(15, 23, 42, 0.7)', color: '#fff', fontSize: '0.84rem' }}
                />
              )}
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', color: '#e2e8f0', fontSize: '0.82rem', fontWeight: 700, cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={customIsLive}
                  onChange={(e) => setCustomIsLive(e.target.checked)}
                  style={{ width: '15px', height: '15px', accentColor: '#22c55e' }}
                />
                Make Live on Homepage Slider
              </label>
              <button
                type="button"
                onClick={handleAddCustomSlide}
                disabled={isPending}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  padding: '8px 16px',
                  borderRadius: '8px',
                  border: 'none',
                  background: 'linear-gradient(135deg, #f26422, #ea580c)',
                  color: '#fff',
                  fontWeight: 800,
                  fontSize: '0.82rem',
                  cursor: isPending ? 'wait' : 'pointer',
                }}
              >
                <Plus size={14} /> Save Custom Slide
              </button>
            </div>
          </div>
        )}

        {selectedCourses.length > MAX_FRONT_SLIDER_ITEMS && (
          <div
            style={{
              marginBottom: '14px',
              padding: '10px 14px',
              borderRadius: '8px',
              background: 'rgba(245, 158, 11, 0.12)',
              border: '1px solid rgba(245, 158, 11, 0.35)',
              color: '#fbbf24',
              fontSize: '0.8rem',
              fontWeight: 700,
            }}
          >
            More than {MAX_FRONT_SLIDER_ITEMS} courses are selected. Only the top {MAX_FRONT_SLIDER_ITEMS} public slides appear on the homepage banner.
          </div>
        )}

        {selectedCourses.length === 0 && customSlides.filter((s) => s.isLive).length === 0 ? (
          <div
            style={{
              padding: '32px 20px',
              textAlign: 'center',
              borderRadius: '10px',
              border: '1px dashed rgba(255,255,255,0.14)',
              background: 'rgba(0,0,0,0.2)',
              color: '#94a3b8',
              fontSize: '0.88rem',
            }}
          >
            No courses are explicitly pinned to the Front Slider yet. Select items from the catalog list below to curate your homepage hero slider.
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            {customSlides
              .filter((s) => s.isLive)
              .map((slide, idx) => (
                <div
                  key={slide.id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '14px',
                    flexWrap: 'wrap',
                    padding: '12px 14px',
                    borderRadius: '10px',
                    background: 'rgba(34, 197, 94, 0.08)',
                    border: '1px solid rgba(34, 197, 94, 0.28)',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flex: '1 1 280px', minWidth: 0 }}>
                    <span style={{ fontWeight: 900, color: '#4ade80', fontSize: '0.88rem', minWidth: '28px' }}>
                      #{idx + 1}
                    </span>
                    <img
                      src={slide.imageUrl}
                      alt={slide.title}
                      style={{ width: '56px', height: '36px', objectFit: 'cover', borderRadius: '6px', flexShrink: 0 }}
                    />
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontWeight: 800, color: '#fff', fontSize: '0.9rem', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {slide.title}
                      </div>
                      <div style={{ fontSize: '0.72rem', color: '#4ade80', fontWeight: 700 }}>
                        CUSTOM MANUAL SLIDE • LIVE ON HOMEPAGE
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleToggleCustomSlideLive(slide.id)}
                    style={{
                      padding: '6px 12px',
                      borderRadius: '8px',
                      border: '1px solid rgba(255,255,255,0.18)',
                      background: 'rgba(2,6,14,0.6)',
                      color: '#cbd5e1',
                      fontSize: '0.76rem',
                      fontWeight: 700,
                      cursor: 'pointer',
                    }}
                  >
                    Remove from Live
                  </button>
                </div>
              ))}
            {selectedCourses.map((course, idx) => {
              const overCap = idx >= MAX_FRONT_SLIDER_ITEMS;
              return (
                <div
                  key={course.id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '14px',
                    flexWrap: 'wrap',
                    padding: '12px 14px',
                    borderRadius: '10px',
                    background: 'rgba(255,255,255,0.03)',
                    border: course.isPrivate
                      ? '1px solid rgba(251, 191, 36, 0.35)'
                      : overCap
                      ? '1px solid rgba(148, 163, 184, 0.2)'
                      : '1px solid rgba(242, 100, 34, 0.25)',
                    opacity: overCap ? 0.65 : 1,
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '12px', minWidth: 0, flex: 1 }}>
                    <span
                      style={{
                        width: '30px',
                        height: '30px',
                        borderRadius: '8px',
                        background: idx === 0 ? '#f26422' : 'rgba(255,255,255,0.08)',
                        color: '#fff',
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontWeight: 900,
                        fontSize: '0.8rem',
                        flexShrink: 0,
                      }}
                    >
                      #{idx + 1}
                    </span>

                    {course.thumbnailUrl ? (
                      <img
                        src={course.thumbnailUrl}
                        alt=""
                        style={{
                          width: '84px',
                          height: '48px',
                          objectFit: 'cover',
                          borderRadius: '6px',
                          border: '1px solid rgba(255,255,255,0.12)',
                          flexShrink: 0,
                        }}
                      />
                    ) : (
                      <div
                        style={{
                          width: '84px',
                          height: '48px',
                          borderRadius: '6px',
                          background: '#111827',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          color: '#64748b',
                          flexShrink: 0,
                        }}
                      >
                        <ImageIcon size={18} />
                      </div>
                    )}

                    <div style={{ minWidth: 0 }}>
                      <div
                        style={{
                          fontWeight: 800,
                          color: '#fff',
                          fontSize: '0.94rem',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {course.title}
                      </div>
                      <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginTop: '4px', fontSize: '0.74rem', color: '#94a3b8' }}>
                        <span>{course.contentType || 'VIDEO'}</span>
                        <span>• {course.category || 'Uncategorized'}</span>
                        <span>• {course.accessLevel.replace(/_/g, ' ')}</span>
                        {course.isPrivate && (
                          <span style={{ color: '#fbbf24', fontWeight: 700 }}>
                            • Private (hidden on homepage until made Public)
                          </span>
                        )}
                        {overCap && (
                          <span style={{ color: '#f87171', fontWeight: 700 }}>
                            • Over {MAX_FRONT_SLIDER_ITEMS}-slide limit
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexShrink: 0 }}>
                    {idx > 0 && (
                      <button
                        type="button"
                        onClick={() => moveSlideToTop(idx)}
                        title="Move to Slide #1"
                        style={{
                          background: 'rgba(255,255,255,0.06)',
                          border: '1px solid rgba(255,255,255,0.14)',
                          color: '#e2e8f0',
                          padding: '6px 10px',
                          borderRadius: '6px',
                          fontSize: '0.74rem',
                          fontWeight: 700,
                          cursor: 'pointer',
                        }}
                      >
                        Make #1
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => moveSlide(idx, -1)}
                      title="Move Up"
                      style={{
                        background: 'rgba(255,255,255,0.06)',
                        border: '1px solid rgba(255,255,255,0.14)',
                        color: idx === 0 ? '#475569' : '#fff',
                        padding: '6px 8px',
                        borderRadius: '6px',
                        cursor: idx === 0 ? 'default' : 'pointer',
                        display: 'inline-flex',
                        alignItems: 'center',
                      }}
                    >
                      <ArrowUp size={14} />
                    </button>
                    <button
                      type="button"
                      disabled={idx === selectedCourses.length - 1}
                      onClick={() => moveSlide(idx, 1)}
                      title="Move Down"
                      style={{
                        background: 'rgba(255,255,255,0.06)',
                        border: '1px solid rgba(255,255,255,0.14)',
                        color: idx === selectedCourses.length - 1 ? '#475569' : '#fff',
                        padding: '6px 8px',
                        borderRadius: '6px',
                        cursor: idx === selectedCourses.length - 1 ? 'default' : 'pointer',
                        display: 'inline-flex',
                        alignItems: 'center',
                      }}
                    >
                      <ArrowDown size={14} />
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleCourse(course.id)}
                      title="Remove from Front Slider"
                      style={{
                        background: 'rgba(239, 68, 68, 0.12)',
                        border: '1px solid rgba(239, 68, 68, 0.3)',
                        color: '#f87171',
                        padding: '6px 10px',
                        borderRadius: '6px',
                        fontSize: '0.75rem',
                        fontWeight: 700,
                        cursor: 'pointer',
                      }}
                    >
                      Remove
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* SECTION 2: CATALOG PICKER */}
      <section
        style={{
          background: 'var(--card-bg, #0b121e)',
          border: '1px solid rgba(255,255,255,0.08)',
          borderRadius: '14px',
          padding: '22px',
        }}
      >
        <div style={{ marginBottom: '16px' }}>
          <h2 style={{ fontSize: '1.15rem', fontWeight: 800, margin: 0 }}>
            Catalog Courses &amp; Assets ({filteredCatalog.length} of {initialCourses.length})
          </h2>
          <p style={{ color: '#94a3b8', fontSize: '0.8rem', margin: '4px 0 0' }}>
            Click &ldquo;Add to Slider&rdquo; or &ldquo;Selected&rdquo; to include or remove any item from the homepage Front Slider.
          </p>
        </div>

        {/* SEARCH & FILTERS */}
        <div
          style={{
            display: 'flex',
            gap: '12px',
            flexWrap: 'wrap',
            alignItems: 'center',
            marginBottom: '18px',
          }}
        >
          <div style={{ position: 'relative', flex: '1 1 260px' }}>
            <Search
              size={16}
              style={{
                position: 'absolute',
                left: '13px',
                top: '50%',
                transform: 'translateY(-50%)',
                color: '#64748b',
                pointerEvents: 'none',
              }}
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search courses by title, genre, type..."
              style={{
                width: '100%',
                padding: '10px 14px 10px 38px',
                background: '#000',
                border: '1px solid rgba(255,255,255,0.18)',
                borderRadius: '8px',
                color: '#fff',
                fontSize: '0.88rem',
              }}
            />
          </div>

          <select
            value={contentTypeFilter}
            onChange={(e) => setContentTypeFilter(e.target.value)}
            style={{
              background: '#000',
              border: '1px solid rgba(255,255,255,0.18)',
              borderRadius: '8px',
              color: '#fff',
              padding: '10px 12px',
              fontSize: '0.84rem',
              fontWeight: 700,
            }}
          >
            <option value="ALL">All Formats</option>
            {contentTypesList.map((type) => (
              <option key={type} value={type}>
                {type}
              </option>
            ))}
          </select>

          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            style={{
              background: '#000',
              border: '1px solid rgba(255,255,255,0.18)',
              borderRadius: '8px',
              color: '#fff',
              padding: '10px 12px',
              fontSize: '0.84rem',
              fontWeight: 700,
            }}
          >
            <option value="ALL">All Categories</option>
            {categoriesList.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>

          <select
            value={selectionFilter}
            onChange={(e) =>
              setSelectionFilter(
                e.target.value as 'ALL' | 'IN_SLIDER' | 'NOT_IN_SLIDER' | 'PUBLIC_ONLY'
              )
            }
            style={{
              background: '#000',
              border: '1px solid rgba(255,255,255,0.18)',
              borderRadius: '8px',
              color: '#fff',
              padding: '10px 12px',
              fontSize: '0.84rem',
              fontWeight: 700,
            }}
          >
            <option value="ALL">All Status ({initialCourses.length})</option>
            <option value="IN_SLIDER">In Front Slider ({selectedIds.length})</option>
            <option value="NOT_IN_SLIDER">
              Not in Slider ({initialCourses.length - selectedIds.length})
            </option>
            <option value="PUBLIC_ONLY">Public Courses Only</option>
          </select>
        </div>

        {/* CATALOG TABLE */}
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', minWidth: '760px', borderCollapse: 'collapse' }}>
            <thead>
              <tr
                style={{
                  borderBottom: '1px solid rgba(255,255,255,0.1)',
                  textAlign: 'left',
                  fontSize: '0.76rem',
                  textTransform: 'uppercase',
                  color: '#94a3b8',
                }}
              >
                <th style={{ padding: '12px 10px', width: '90px' }}>Banner</th>
                <th style={{ padding: '12px 10px' }}>Course / Asset</th>
                <th style={{ padding: '12px 10px' }}>Format &amp; Category</th>
                <th style={{ padding: '12px 10px' }}>Visibility</th>
                <th style={{ padding: '12px 10px', textAlign: 'right' }}>Front Slider</th>
              </tr>
            </thead>
            <tbody>
              {filteredCatalog.length === 0 ? (
                <tr>
                  <td colSpan={5} style={{ padding: '36px', textAlign: 'center', color: '#94a3b8' }}>
                    No catalog courses match your current filters.
                  </td>
                </tr>
              ) : (
                filteredCatalog.map((course) => {
                  const slidePos = selectedIds.indexOf(course.id);
                  const inSlider = slidePos !== -1;

                  return (
                    <tr
                      key={course.id}
                      style={{
                        borderBottom: '1px solid rgba(255,255,255,0.05)',
                        background: inSlider ? 'rgba(242, 100, 34, 0.05)' : 'transparent',
                      }}
                    >
                      <td style={{ padding: '10px' }}>
                        {course.thumbnailUrl ? (
                          <img
                            src={course.thumbnailUrl}
                            alt=""
                            style={{
                              width: '74px',
                              height: '42px',
                              objectFit: 'cover',
                              borderRadius: '6px',
                              border: '1px solid rgba(255,255,255,0.1)',
                            }}
                          />
                        ) : (
                          <div
                            style={{
                              width: '74px',
                              height: '42px',
                              borderRadius: '6px',
                              background: '#111827',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              color: '#64748b',
                              fontSize: '0.7rem',
                            }}
                          >
                            No Banner
                          </div>
                        )}
                      </td>
                      <td style={{ padding: '12px 10px' }}>
                        <div style={{ fontWeight: 700, color: '#fff', fontSize: '0.9rem' }}>
                          {course.title}
                        </div>
                        <div style={{ fontSize: '0.74rem', color: '#94a3b8', marginTop: '3px' }}>
                          {course.accessLevel.replace(/_/g, ' ')} • {course.episodeCount} modules •{' '}
                          <Link
                            href={`/admin/courses/${course.id}`}
                            style={{ color: '#38bdf8', textDecoration: 'none', fontWeight: 600 }}
                          >
                            Edit Course
                          </Link>
                        </div>
                      </td>
                      <td style={{ padding: '12px 10px', fontSize: '0.82rem', color: '#cbd5e1' }}>
                        <span
                          style={{
                            display: 'inline-block',
                            padding: '2px 8px',
                            borderRadius: '5px',
                            background: 'rgba(255,255,255,0.07)',
                            fontSize: '0.72rem',
                            fontWeight: 700,
                            marginRight: '6px',
                          }}
                        >
                          {course.contentType || 'VIDEO'}
                        </span>
                        <span style={{ color: '#94a3b8' }}>
                          {course.category || 'Uncategorized'}
                        </span>
                      </td>
                      <td style={{ padding: '12px 10px', fontSize: '0.78rem', fontWeight: 700 }}>
                        {course.isPrivate ? (
                          <span style={{ color: '#fbbf24' }}>🔒 Private</span>
                        ) : (
                          <span style={{ color: '#46d369' }}>🌐 Public</span>
                        )}
                      </td>
                      <td style={{ padding: '12px 10px', textAlign: 'right', whiteSpace: 'nowrap' }}>
                        <button
                          type="button"
                          onClick={() => toggleCourse(course.id)}
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '6px',
                            padding: '8px 14px',
                            borderRadius: '8px',
                            border: inSlider
                              ? '1px solid rgba(70, 211, 105, 0.45)'
                              : '1px solid rgba(242, 100, 34, 0.4)',
                            background: inSlider
                              ? 'rgba(70, 211, 105, 0.14)'
                              : 'rgba(242, 100, 34, 0.14)',
                            color: inSlider ? '#46d369' : '#fb923c',
                            fontWeight: 800,
                            fontSize: '0.8rem',
                            cursor: 'pointer',
                          }}
                        >
                          {inSlider ? (
                            <>
                              <Check size={14} /> Selected (#{slidePos + 1})
                            </>
                          ) : (
                            <>
                              <Plus size={14} /> Add to Slider
                            </>
                          )}
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>
      </>
      )}

      {activeSubMenu === 'MANUAL' && (
      /* INDEPENDENT CUSTOM SLIDES (FRONT SLIDER MANAGER SUB-MENU) */
      <section
        style={{
          marginTop: '28px',
          background: 'rgba(15, 23, 42, 0.55)',
          border: '1px solid rgba(255, 255, 255, 0.08)',
          borderRadius: '18px',
          padding: '22px',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', marginBottom: '16px' }}>
          <div>
            <h2 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 800, color: '#fff' }}>
              Custom Banner Slides (Front Slider Manager Only)
            </h2>
            <p style={{ margin: '4px 0 0', fontSize: '0.82rem', color: '#94a3b8' }}>
              Add custom slides via image upload or URL. Automatically sized to match the Front Slider hero dimensions and kept independent from the homepage.
            </p>
          </div>
          <span style={{ fontSize: '0.75rem', fontWeight: 700, padding: '4px 10px', borderRadius: '20px', background: 'rgba(56, 189, 248, 0.14)', color: '#38bdf8', border: '1px solid rgba(56, 189, 248, 0.3)' }}>
            {customSlides.length} Custom {customSlides.length === 1 ? 'Slide' : 'Slides'}
          </span>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '14px', marginBottom: '14px' }}>
          <div>
            <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, color: '#cbd5e1', marginBottom: '6px' }}>
              Slide Title *
            </label>
            <input
              type="text"
              value={customTitle}
              onChange={(e) => setCustomTitle(e.target.value)}
              placeholder="Enter slide title..."
              style={{ width: '100%', padding: '10px 12px', borderRadius: '10px', border: '1px solid rgba(255,255,255,0.12)', background: 'rgba(2, 6, 14, 0.6)', color: '#fff', fontSize: '0.88rem' }}
            />
          </div>

          <div>
            <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, color: '#cbd5e1', marginBottom: '6px' }}>
              Optional Link URL
            </label>
            <input
              type="url"
              value={customLinkUrl}
              onChange={(e) => setCustomLinkUrl(e.target.value)}
              placeholder="https://..."
              style={{ width: '100%', padding: '10px 12px', borderRadius: '10px', border: '1px solid rgba(255,255,255,0.12)', background: 'rgba(2, 6, 14, 0.6)', color: '#fff', fontSize: '0.88rem' }}
            />
          </div>
        </div>

        <div style={{ marginBottom: '14px' }}>
          <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, color: '#cbd5e1', marginBottom: '6px' }}>
            Description
          </label>
          <textarea
            rows={2}
            value={customDescription}
            onChange={(e) => setCustomDescription(e.target.value)}
            placeholder="Enter slide description..."
            style={{ width: '100%', padding: '10px 12px', borderRadius: '10px', border: '1px solid rgba(255,255,255,0.12)', background: 'rgba(2, 6, 14, 0.6)', color: '#fff', fontSize: '0.88rem', resize: 'vertical' }}
          />
        </div>

        <div style={{ marginBottom: '16px' }}>
          <div style={{ display: 'flex', gap: '8px', marginBottom: '10px' }}>
            <button
              type="button"
              onClick={() => setCustomImageMode('UPLOAD')}
              style={{
                padding: '6px 12px',
                borderRadius: '8px',
                border: customImageMode === 'UPLOAD' ? '1px solid #f26422' : '1px solid rgba(255,255,255,0.15)',
                background: customImageMode === 'UPLOAD' ? 'rgba(242,100,34,0.18)' : 'transparent',
                color: customImageMode === 'UPLOAD' ? '#fb923c' : '#cbd5e1',
                fontWeight: 700,
                fontSize: '0.78rem',
                cursor: 'pointer',
              }}
            >
              Upload Image
            </button>
            <button
              type="button"
              onClick={() => setCustomImageMode('URL')}
              style={{
                padding: '6px 12px',
                borderRadius: '8px',
                border: customImageMode === 'URL' ? '1px solid #f26422' : '1px solid rgba(255,255,255,0.15)',
                background: customImageMode === 'URL' ? 'rgba(242,100,34,0.18)' : 'transparent',
                color: customImageMode === 'URL' ? '#fb923c' : '#cbd5e1',
                fontWeight: 700,
                fontSize: '0.78rem',
                cursor: 'pointer',
              }}
            >
              Image URL Link
            </button>
          </div>

          {customImageMode === 'UPLOAD' ? (
            <>
            <input
              type="file"
              accept="image/*"
              onChange={(e) => handleCustomImageFile(e.target.files?.[0])}
              style={{ color: '#cbd5e1', fontSize: '0.84rem' }}
            />
              {imageUploading && <div role="status" style={{ color: '#fb923c', fontSize: '0.8rem', marginTop: '6px' }}>Uploading image…</div>}
            </>
          ) : (
            <input
              type="url"
              value={customImageUrl}
              onChange={(e) => setCustomImageUrl(e.target.value)}
              placeholder="Paste image URL (https://...)"
              style={{ width: '100%', padding: '10px 12px', borderRadius: '10px', border: '1px solid rgba(255,255,255,0.12)', background: 'rgba(2, 6, 14, 0.6)', color: '#fff', fontSize: '0.88rem' }}
            />
          )}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '14px', flexWrap: 'wrap', marginBottom: '16px' }}>
          <label style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', color: '#e2e8f0', fontSize: '0.84rem', fontWeight: 700, cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={customIsLive}
              onChange={(e) => setCustomIsLive(e.target.checked)}
              style={{ width: '16px', height: '16px', accentColor: '#22c55e' }}
            />
            Make Live on Homepage Slider
          </label>
        </div>

        <button
          type="button"
          onClick={handleAddCustomSlide}
          disabled={isPending}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '8px',
            padding: '10px 18px',
            borderRadius: '10px',
            border: 'none',
            background: 'linear-gradient(135deg, #f26422, #ea580c)',
            color: '#fff',
            fontWeight: 800,
            fontSize: '0.85rem',
            cursor: isPending ? 'wait' : 'pointer',
          }}
        >
          <Plus size={16} /> Add Custom Slide
        </button>

        {customSlides.length > 0 && (
          <div style={{ display: 'grid', gap: '16px', marginTop: '20px' }}>
            {customSlides.map((slide) => (
              <div
                key={slide.id}
                style={{
                  position: 'relative',
                  width: '100%',
                  height: 'clamp(220px, 32vw, 340px)',
                  borderRadius: '16px',
                  overflow: 'hidden',
                  border: '1px solid rgba(255,255,255,0.12)',
                  background: '#050811',
                }}
              >
                <img
                  src={slide.imageUrl}
                  alt={slide.title}
                  style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                />
                <div
                  style={{
                    position: 'absolute',
                    inset: 0,
                    background: 'linear-gradient(90deg, rgba(2,6,14,0.88) 0%, rgba(2,6,14,0.45) 55%, rgba(2,6,14,0.15) 100%)',
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'flex-end',
                    padding: '24px',
                  }}
                >
                  <div style={{ maxWidth: '580px' }}>
                    <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', marginBottom: '8px', padding: '3px 10px', borderRadius: '20px', fontSize: '0.72rem', fontWeight: 800, background: slide.isLive ? 'rgba(34,197,94,0.2)' : 'rgba(148,163,184,0.2)', color: slide.isLive ? '#4ade80' : '#cbd5e1', border: `1px solid ${slide.isLive ? 'rgba(34,197,94,0.45)' : 'rgba(148,163,184,0.35)'}` }}>
                      {slide.isLive ? 'LIVE ON HOMEPAGE' : 'MANAGER ONLY (HIDDEN)'}
                    </div>
                    <h3 style={{ margin: '0 0 6px', fontSize: '1.35rem', fontWeight: 800, color: '#fff' }}>{slide.title}</h3>
                    {slide.description && (
                      <p style={{ margin: 0, fontSize: '0.9rem', color: '#cbd5e1', lineHeight: 1.5 }}>{slide.description}</p>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleToggleCustomSlideLive(slide.id)}
                  style={{
                    position: 'absolute',
                    top: '14px',
                    right: '56px',
                    padding: '6px 12px',
                    borderRadius: '20px',
                    border: slide.isLive ? '1px solid rgba(34,197,94,0.5)' : '1px solid rgba(255,255,255,0.25)',
                    background: slide.isLive ? 'rgba(34,197,94,0.22)' : 'rgba(2,6,14,0.8)',
                    color: slide.isLive ? '#4ade80' : '#e2e8f0',
                    fontSize: '0.75rem',
                    fontWeight: 800,
                    cursor: 'pointer',
                  }}
                >
                  {slide.isLive ? 'Live ✓' : 'Make Live'}
                </button>
                <button
                  type="button"
                  onClick={() => handleRemoveCustomSlide(slide.id)}
                  title="Remove custom slide"
                  style={{
                    position: 'absolute',
                    top: '14px',
                    right: '14px',
                    width: '34px',
                    height: '34px',
                    borderRadius: '50%',
                    border: '1px solid rgba(239,68,68,0.45)',
                    background: 'rgba(2,6,14,0.8)',
                    color: '#f87171',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    cursor: 'pointer',
                  }}
                >
                  <Trash2 size={15} />
                </button>
              </div>
            ))}
          </div>
        )}
      </section>
      )}
    </div>
  );
}
