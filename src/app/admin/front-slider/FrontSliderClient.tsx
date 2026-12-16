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
import { saveFrontSliderSelection } from './actions';
import { MAX_FRONT_SLIDER_ITEMS, sortSliderCourses } from '@/lib/front-slider';
import EmojiIcon from '@/app/components/EmojiIcon';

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
}: {
  initialCourses: FrontSliderCourseItem[];
  initialOrderIds: string[];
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
          text: err?.message || 'Failed to save Front Slider selection.',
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
            <EmojiIcon char="✕" />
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
              Active Front Slider Sequence ({selectedCourses.length}/{MAX_FRONT_SLIDER_ITEMS} max shown)
            </h2>
            <p style={{ color: '#94a3b8', fontSize: '0.8rem', margin: '4px 0 0' }}>
              Slide #1 renders immediately on page load. Up to {MAX_FRONT_SLIDER_ITEMS} public items are displayed in this exact order.
            </p>
          </div>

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

        {selectedCourses.length === 0 ? (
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
                          <span style={{ color: '#fbbf24' }}><EmojiIcon char="🔒" /> Private</span>
                        ) : (
                          <span style={{ color: '#46d369' }}><EmojiIcon char="🌐" /> Public</span>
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
    </div>
  );
}
