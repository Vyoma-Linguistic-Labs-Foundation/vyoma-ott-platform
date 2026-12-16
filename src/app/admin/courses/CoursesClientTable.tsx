"use client";

import { useEffect, useState, useMemo } from 'react';
import Link from 'next/link';
import BroadcastButton from './BroadcastButton';
import { handleDeleteCourse } from './actions';
import { showVyomaConfirm, showVyomaAlert } from '@/lib/app-dialog';
import EmojiIcon from '@/app/components/EmojiIcon';

interface CourseItem {
  id: string;
  title: string;
  hasDescription?: boolean;
  descriptionPreview?: string;
  category: string | null;
  accessLevel: string;
  contentType?: string | null;
  thumbnailUrl: string | null;
  isPrivate?: boolean;
  previewPath?: string | null;
  createdAt: Date | string;
  announcedAt?: Date | string | null;
  _count: {
    episodes: number;
  };
}

export default function CoursesClientTable({ initialCourses }: { initialCourses: CourseItem[] }) {
  const [courses, setCourses] = useState<CourseItem[]>(initialCourses);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('ALL');
  const [selectedAccessLevel, setSelectedAccessLevel] = useState('ALL');
  const [selectedVisibility, setSelectedVisibility] = useState<'ALL' | 'PUBLIC' | 'PRIVATE'>('ALL');
  const [selectedDescriptionStatus, setSelectedDescriptionStatus] = useState<'ALL' | 'HAS_DESC' | 'MISSING_DESC'>('ALL');
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  useEffect(() => {
    setCourses(initialCourses);
  }, [initialCourses]);

  async function toggleVisibility(course: CourseItem) {
    const nextPrivate = !Boolean(course.isPrivate);
    setTogglingId(course.id);
    try {
      const res = await fetch('/api/admin/courses/visibility', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ courseId: course.id, isPrivate: nextPrivate }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.success) {
        await showVyomaAlert({
          title: 'Visibility update failed',
          message: data?.error || 'Could not update course visibility.',
          variant: 'error',
        });
        return;
      }
      setCourses((prev) =>
        prev.map((c) =>
          c.id === course.id
            ? { ...c, isPrivate: Boolean(data.isPrivate), previewPath: data.previewPath || null }
            : c
        )
      );
    } catch (err: any) {
      await showVyomaAlert({
        title: 'Visibility update failed',
        message: err?.message || 'Could not update course visibility.',
        variant: 'error',
      });
    } finally {
      setTogglingId(null);
    }
  }

  async function copyPreviewLink(course: CourseItem) {
    if (!course.previewPath || typeof window === 'undefined') return;
    const fullUrl = `${window.location.origin}${course.previewPath}`;
    try {
      await navigator.clipboard.writeText(fullUrl);
      setCopiedId(course.id);
      setTimeout(() => setCopiedId((cur) => (cur === course.id ? null : cur)), 2500);
    } catch {
      await showVyomaAlert({
        title: 'Private Preview Link',
        message: fullUrl,
        variant: 'info',
      });
    }
  }

  // Extract unique categories for dropdown filter
  const categoriesList = useMemo(() => {
    const set = new Set<string>();
    courses.forEach(c => {
      if (c.category) set.add(c.category);
    });
    return Array.from(set).sort();
  }, [courses]);

  // Extract unique access levels for dropdown filter
  const accessLevelsList = useMemo(() => {
    const set = new Set<string>();
    courses.forEach(c => {
      if (c.accessLevel) set.add(c.accessLevel);
    });
    return Array.from(set).sort();
  }, [courses]);

  // Filter courses dynamically based on search query and selected filters
  const filteredCourses = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    return courses.filter(course => {
      // 1. Text search matching title, category, accessLevel, or contentType
      const matchText = !q || (
        course.title.toLowerCase().includes(q) ||
        (course.category && course.category.toLowerCase().includes(q)) ||
        (course.accessLevel && course.accessLevel.toLowerCase().includes(q)) ||
        (course.contentType && course.contentType.toLowerCase().includes(q))
      );

      // 2. Category filter
      const matchCat = selectedCategory === 'ALL' || course.category === selectedCategory;

      // 3. Access Level filter
      const matchAccess = selectedAccessLevel === 'ALL' || course.accessLevel === selectedAccessLevel;

      // 4. Visibility filter
      const isPriv = Boolean(course.isPrivate);
      const matchVis =
        selectedVisibility === 'ALL' ||
        (selectedVisibility === 'PRIVATE' && isPriv) ||
        (selectedVisibility === 'PUBLIC' && !isPriv);

      // 5. Description filter
      const hasDesc = course.hasDescription !== false;
      const matchDesc =
        selectedDescriptionStatus === 'ALL' ||
        (selectedDescriptionStatus === 'HAS_DESC' && hasDesc) ||
        (selectedDescriptionStatus === 'MISSING_DESC' && !hasDesc);

      return matchText && matchCat && matchAccess && matchVis && matchDesc;
    });
  }, [courses, searchQuery, selectedCategory, selectedAccessLevel, selectedVisibility, selectedDescriptionStatus]);

  return (
    <div>
      {/* SEARCH & FILTER CONTROLS BAR */}
      <div 
        style={{ 
          background: 'var(--card-bg, #0b121e)', 
          border: '1px solid rgba(255,255,255,0.1)', 
          borderRadius: '12px', 
          padding: '20px', 
          marginBottom: '25px',
          boxShadow: '0 8px 25px rgba(0,0,0,0.3)',
          display: 'flex',
          flexDirection: 'column',
          gap: '15px'
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '15px' }}>
          
          {/* SEARCH INPUT BAR */}
          <div style={{ position: 'relative', flex: 1, minWidth: '280px' }}>
            <span 
              style={{ 
                position: 'absolute', 
                left: '14px', 
                top: '50%', 
                transform: 'translateY(-50%)', 
                fontSize: '1.1rem', 
                color: '#777',
                pointerEvents: 'none'
              }}
            >
              <EmojiIcon char="🔍" />
            </span>
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search courses by title, category, access tier..."
              style={{
                width: '100%',
                padding: '12px 40px 12px 42px',
                background: '#000',
                border: '1px solid rgba(255,255,255,0.2)',
                borderRadius: '30px',
                color: '#fff',
                fontSize: '0.95rem',
                outline: 'none',
                boxShadow: 'inset 0 2px 4px rgba(0,0,0,0.5)',
                transition: 'border-color 0.2s ease'
              }}
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                style={{
                  position: 'absolute',
                  right: '12px',
                  top: '50%',
                  transform: 'translateY(-50%)',
                  background: 'rgba(255,255,255,0.15)',
                  border: 'none',
                  borderRadius: '50%',
                  color: '#fff',
                  width: '24px',
                  height: '24px',
                  fontSize: '0.75rem',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center'
                }}
                title="Clear Search"
              >
                <EmojiIcon char="✕" />
              </button>
            )}
          </div>

          {/* FILTER DROPDOWNS */}
          <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap', alignItems: 'center' }}>
            
            {/* Category Filter */}
            <select
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
              style={{
                background: '#000',
                border: '1px solid rgba(255,255,255,0.2)',
                borderRadius: '8px',
                color: '#fff',
                padding: '10px 14px',
                fontSize: '0.85rem',
                fontWeight: 'bold',
                outline: 'none',
                cursor: 'pointer'
              }}
            >
              <option value="ALL">All Genres ({initialCourses.length})</option>
              {categoriesList.map(cat => (
                <option key={cat} value={cat}>{cat}</option>
              ))}
            </select>

            {/* Access Level Filter */}
            <select
              value={selectedAccessLevel}
              onChange={(e) => setSelectedAccessLevel(e.target.value)}
              style={{
                background: '#000',
                border: '1px solid rgba(255,255,255,0.2)',
                borderRadius: '8px',
                color: '#fff',
                padding: '10px 14px',
                fontSize: '0.85rem',
                fontWeight: 'bold',
                outline: 'none',
                cursor: 'pointer'
              }}
            >
              <option value="ALL">All Access Tiers</option>
              {accessLevelsList.map(lvl => (
                <option key={lvl} value={lvl}>{lvl}</option>
              ))}
            </select>

            {/* Visibility Filter */}
            <select
              value={selectedVisibility}
              onChange={(e) => setSelectedVisibility(e.target.value as 'ALL' | 'PUBLIC' | 'PRIVATE')}
              style={{
                background: '#000',
                border: '1px solid rgba(255,255,255,0.2)',
                borderRadius: '8px',
                color: '#fff',
                padding: '10px 14px',
                fontSize: '0.85rem',
                fontWeight: 'bold',
                outline: 'none',
                cursor: 'pointer'
              }}
            >
              <option value="ALL">All Visibility ({courses.length})</option>
              <option value="PUBLIC">Public Only</option>
              <option value="PRIVATE">Private Only ({courses.filter((c) => c.isPrivate).length})</option>
            </select>

            {/* Description Status Filter */}
            <select
              value={selectedDescriptionStatus}
              onChange={(e) => setSelectedDescriptionStatus(e.target.value as 'ALL' | 'HAS_DESC' | 'MISSING_DESC')}
              style={{
                background: '#000',
                border: '1px solid rgba(255,255,255,0.2)',
                borderRadius: '8px',
                color: '#fff',
                padding: '10px 14px',
                fontSize: '0.85rem',
                fontWeight: 'bold',
                outline: 'none',
                cursor: 'pointer'
              }}
            >
              <option value="ALL">All Descriptions</option>
              <option value="HAS_DESC">Has Description ({courses.filter((c) => c.hasDescription !== false).length})</option>
              <option value="MISSING_DESC">Missing Description ({courses.filter((c) => c.hasDescription === false).length})</option>
            </select>

            {/* Clear All Filters Button */}
            {(searchQuery || selectedCategory !== 'ALL' || selectedAccessLevel !== 'ALL' || selectedVisibility !== 'ALL' || selectedDescriptionStatus !== 'ALL') && (
              <button
                onClick={() => {
                  setSearchQuery('');
                  setSelectedCategory('ALL');
                  setSelectedAccessLevel('ALL');
                  setSelectedVisibility('ALL');
                  setSelectedDescriptionStatus('ALL');
                }}
                style={{
                  background: 'rgba(242, 100, 34, 0.15)',
                  border: '1px solid rgba(242, 100, 34, 0.3)',
                  color: 'var(--primary, #f26422)',
                  borderRadius: '8px',
                  padding: '10px 14px',
                  fontSize: '0.85rem',
                  fontWeight: 'bold',
                  cursor: 'pointer'
                }}
              >
                Reset Filters
              </button>
            )}

          </div>
        </div>

        {/* RESULTS SUMMARY BAR */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.8rem', color: '#888', paddingTop: '5px' }}>
          <span>
            Showing <strong style={{ color: '#fff' }}>{filteredCourses.length}</strong> of <strong style={{ color: '#fff' }}>{courses.length}</strong> catalog items
          </span>
          {searchQuery && (
            <span>Filtering by query: &ldquo;<strong style={{ color: 'var(--primary, #f26422)' }}>{searchQuery}</strong>&rdquo;</span>
          )}
        </div>
      </div>

      {/* COURSES TABLE CONTAINER WITH HORIZONTAL SCROLL SAFETY */}
      <div style={{ background: 'var(--card-bg, #0b121e)', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '12px', overflowX: 'auto', boxShadow: '0 10px 30px rgba(0,0,0,0.3)' }}>
        <table style={{ width: '100%', minWidth: '1060px', borderCollapse: 'collapse' }}>
          <thead>
            <tr style={{ background: 'rgba(255,255,255,0.05)', borderBottom: '1px solid rgba(255,255,255,0.1)', textAlign: 'left' }}>
              <th style={{ padding: '15px 12px', whiteSpace: 'nowrap', width: '90px' }}>Thumbnail</th>
              <th style={{ padding: '15px 12px', whiteSpace: 'nowrap' }}>Title</th>
              <th style={{ padding: '15px 12px', whiteSpace: 'nowrap' }}>Category</th>
              <th style={{ padding: '15px 12px', whiteSpace: 'nowrap' }}>Access Tier</th>
              <th style={{ padding: '15px 12px', whiteSpace: 'nowrap' }}>Visibility &amp; Preview</th>
              <th style={{ padding: '15px 12px', whiteSpace: 'nowrap' }}>Modules</th>
              <th style={{ padding: '15px 20px 15px 12px', whiteSpace: 'nowrap', textAlign: 'right' }}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {filteredCourses.length === 0 ? (
              <tr>
                <td colSpan={7} style={{ padding: '40px', textAlign: 'center', color: '#777' }}>
                  {searchQuery || selectedCategory !== 'ALL' || selectedAccessLevel !== 'ALL' || selectedVisibility !== 'ALL' || selectedDescriptionStatus !== 'ALL' ? (
                    <div>
                      <div style={{ fontSize: '1.5rem', marginBottom: '8px' }}><EmojiIcon char="🔍" /></div>
                      <div>No courses matching your search criteria.</div>
                      <button
                        onClick={() => {
                          setSearchQuery('');
                          setSelectedCategory('ALL');
                          setSelectedAccessLevel('ALL');
                          setSelectedVisibility('ALL');
                          setSelectedDescriptionStatus('ALL');
                        }}
                        style={{ marginTop: '12px', background: 'var(--primary, #f26422)', color: '#fff', border: 'none', padding: '8px 16px', borderRadius: '6px', cursor: 'pointer', fontWeight: 'bold', fontSize: '0.85rem' }}
                      >
                        Clear Search & Filters
                      </button>
                    </div>
                  ) : (
                    'No course catalog records available.'
                  )}
                </td>
              </tr>
            ) : (
              filteredCourses.map((course) => (
                <tr key={course.id} style={{ borderBottom: '1px solid rgba(255,255,255,0.05)', transition: 'background 0.2s' }}>
                  <td style={{ padding: '10px 12px' }}>
                    {course.thumbnailUrl ? (
                      <img src={course.thumbnailUrl} alt="" style={{ width: '70px', height: '40px', objectFit: 'cover', borderRadius: '4px', border: '1px solid rgba(255,255,255,0.1)' }} />
                    ) : (
                      <div style={{ width: '70px', height: '40px', background: '#222', borderRadius: '4px', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '0.7rem', color: '#555' }}>No Banner</div>
                    )}
                  </td>
                  <td style={{ padding: '15px 12px', fontWeight: 'bold', minWidth: '180px' }}>
                    <div>{course.title}</div>
                    {course.hasDescription === false ? (
                      <span
                        style={{
                          display: 'inline-block',
                          marginTop: '4px',
                          background: 'rgba(245, 158, 11, 0.14)',
                          border: '1px solid rgba(245, 158, 11, 0.35)',
                          color: '#fbbf24',
                          fontSize: '0.68rem',
                          fontWeight: 700,
                          padding: '2px 7px',
                          borderRadius: '999px',
                        }}
                      >
                        <EmojiIcon char="⚠" /> Needs Description
                      </span>
                    ) : course.descriptionPreview ? (
                      <div style={{ fontSize: '0.73rem', fontWeight: 400, color: '#94a3b8', marginTop: '3px', lineHeight: '1.35' }}>
                        {course.descriptionPreview}
                      </div>
                    ) : null}
                  </td>
                  <td style={{ padding: '15px 12px', color: '#aaa', minWidth: '140px' }}>{course.category || 'Uncategorized'}</td>
                  <td style={{ padding: '15px 12px', whiteSpace: 'nowrap' }}>
                    <span 
                      style={{ 
                        background: (course.accessLevel?.startsWith('PLATINUM'))
                          ? 'linear-gradient(135deg, #ffffff 0%, #e5e4e2 50%, #b0b0b0 100%)' 
                          : (course.accessLevel?.startsWith('GOLD'))
                            ? 'linear-gradient(135deg, #ffd700 0%, #ffaa00 50%, #b8860b 100%)' 
                            : course.accessLevel === 'FREE'
                              ? 'linear-gradient(135deg, #4ade80 0%, #22c55e 50%, #16a34a 100%)'
                              : 'var(--primary, #f26422)',
                        color: (course.accessLevel?.startsWith('PLATINUM') || course.accessLevel?.startsWith('GOLD') || course.accessLevel === 'FREE') ? '#000' : '#fff',
                        border: course.accessLevel?.startsWith('PLATINUM')
                          ? '1px solid rgba(255,255,255,0.6)'
                          : course.accessLevel?.startsWith('GOLD')
                            ? '1px solid rgba(255,235,100,0.6)'
                            : course.accessLevel === 'FREE'
                              ? '1px solid rgba(134,239,172,0.7)'
                              : 'none',
                        padding: '4px 10px',
                        borderRadius: '6px',
                        fontSize: '0.75rem',
                        fontWeight: 900,
                        letterSpacing: '0.5px',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '5px',
                        whiteSpace: 'nowrap'
                      }}
                    >
                      <span><EmojiIcon char={course.accessLevel?.startsWith('PLATINUM') ? '💎' : course.accessLevel?.startsWith('GOLD') ? '👑' : course.accessLevel === 'FREE' ? '🔓' : '🏷️'} /></span>
                      <span>{course.accessLevel ? course.accessLevel.replace(/_/g, ' ') : ''}</span>
                    </span>
                  </td>
                  <td style={{ padding: '15px 12px', whiteSpace: 'nowrap' }}>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', alignItems: 'flex-start' }}>
                      <button
                        type="button"
                        disabled={togglingId === course.id}
                        onClick={() => toggleVisibility(course)}
                        title={course.isPrivate ? 'Click to make Public on frontend' : 'Click to hide in Private Mode'}
                        style={{
                          background: course.isPrivate ? 'rgba(251,191,36,0.14)' : 'rgba(70,211,105,0.12)',
                          border: course.isPrivate ? '1px solid rgba(251,191,36,0.4)' : '1px solid rgba(70,211,105,0.35)',
                          color: course.isPrivate ? '#fbbf24' : '#46d369',
                          padding: '4px 10px',
                          borderRadius: '999px',
                          fontSize: '0.74rem',
                          fontWeight: 800,
                          cursor: togglingId === course.id ? 'wait' : 'pointer',
                        }}
                      >
                        {togglingId === course.id ? 'Saving...' : course.isPrivate ? 'Private' : 'Public'}
                      </button>
                      {course.isPrivate && course.previewPath && (
                        <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
                          <button
                            type="button"
                            onClick={() => copyPreviewLink(course)}
                            style={{
                              background: 'rgba(56,189,248,0.12)',
                              border: '1px solid rgba(56,189,248,0.35)',
                              color: '#38bdf8',
                              padding: '3px 8px',
                              borderRadius: '6px',
                              fontSize: '0.7rem',
                              fontWeight: 700,
                              cursor: 'pointer',
                            }}
                          >
                            {copiedId === course.id ? 'Copied!' : 'Copy Preview'}
                          </button>
                          <a
                            href={course.previewPath}
                            target="_blank"
                            rel="noopener noreferrer"
                            style={{
                              background: 'rgba(255,255,255,0.06)',
                              border: '1px solid rgba(255,255,255,0.14)',
                              color: '#e2e8f0',
                              padding: '3px 8px',
                              borderRadius: '6px',
                              fontSize: '0.7rem',
                              fontWeight: 700,
                              textDecoration: 'none',
                            }}
                          >
                            ↗ Test
                          </a>
                        </div>
                      )}
                    </div>
                  </td>
                  <td style={{ padding: '15px 12px', fontWeight: 'bold', color: '#46d369' }}>{course._count?.episodes || 0}</td>
                  <td style={{ padding: '15px 20px 15px 12px', whiteSpace: 'nowrap' }}>
                    <div style={{ display: 'flex', gap: '8px', alignItems: 'center', justifyContent: 'flex-end', flexWrap: 'nowrap' }}>
                      <BroadcastButton courseId={course.id} courseTitle={course.title} isPrivate={Boolean(course.isPrivate)} announcedAt={course.announcedAt ? new Date(course.announcedAt).toISOString() : null} />
                      <Link href={`/admin/courses/${course.id}`} style={{ background: 'rgba(70,211,105,0.1)', border: '1px solid rgba(70,211,105,0.3)', color: '#46d369', padding: '6px 14px', borderRadius: '6px', cursor: 'pointer', textDecoration: 'none', fontSize: '0.8rem', fontWeight: 'bold', whiteSpace: 'nowrap' }}>
                        <EmojiIcon char="✎" /> Edit
                      </Link>
                      
                      <form onSubmit={async (e) => {
                        e.preventDefault();
                        const fd = new FormData(e.currentTarget);
                        const confirmed = await showVyomaConfirm({
                          title: 'Delete Course',
                          message: `Are you sure you want to delete "${course.title}"?`,
                          variant: 'error',
                          confirmLabel: 'Delete',
                        });
                        if (!confirmed) return;
                        await handleDeleteCourse(fd);
                      }} style={{ margin: 0 }}>
                          <input type="hidden" name="courseId" value={course.id} />
                          <button style={{ background: 'rgba(229,9,20,0.1)', border: '1px solid rgba(229,9,20,0.3)', color: '#e50914', padding: '6px 12px', borderRadius: '6px', cursor: 'pointer', fontSize: '0.8rem', fontWeight: 'bold', whiteSpace: 'nowrap' }} type="submit">
                            <EmojiIcon char="✕" /> Trash
                          </button>
                      </form>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
