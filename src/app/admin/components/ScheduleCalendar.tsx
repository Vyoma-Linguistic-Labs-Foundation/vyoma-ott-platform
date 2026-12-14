'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  buildMonthCalendarGrid,
  formatTime12h,
  getIstDateAndTime,
  isSubhashitaLiveAt,
  normalizeSubhashitaStatus,
  type SubhashitaStatus,
} from '@/lib/subhashita-schedule';
import { showVyomaConfirm } from '@/lib/app-dialog';

export interface SchedulableCalendarEntry {
  id: string;
  sanskrit: string;
  title?: string;
  status?: string | null;
  scheduledDate?: string | null;
  scheduledTime?: string | null;
  createdAt?: any;
}

interface ScheduleCalendarProps<T extends SchedulableCalendarEntry> {
  items: T[];
  todayIst: string;
  selectedDateFilter: string;
  onSelectDateFilter: (dateStr: string) => void;
  onQuickCreateForDate: (dateStr: string, defaultStatus: SubhashitaStatus, defaultTime: string) => void;
  onEditFull: (item: T) => void;
  onUpdateSchedule: (
    id: string,
    payload: { status: SubhashitaStatus; scheduledDate: string | null; scheduledTime: string | null }
  ) => Promise<void>;
  busyId: string | null;
  calendarHeading?: string;
  itemLabel?: string;
  getChipText?: (item: T) => string;
  getSecondaryText?: (item: T) => string | null;
}

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function formatHumanDate(dateStr: string): string {
  const parts = dateStr.split('-').map((n) => parseInt(n, 10));
  if (parts.length !== 3 || parts.some(Number.isNaN)) return dateStr;
  const d = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
  return d.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

export default function ScheduleCalendar<T extends SchedulableCalendarEntry>({
  items,
  todayIst,
  selectedDateFilter,
  onSelectDateFilter,
  onQuickCreateForDate,
  onEditFull,
  onUpdateSchedule,
  busyId,
  calendarHeading = '📅 Subhashita Publishing Calendar',
  itemLabel = 'Shloka',
  getChipText,
  getSecondaryText,
}: ScheduleCalendarProps<T>) {
  const initialParts = todayIst.split('-').map((n) => parseInt(n, 10));
  const [viewYear, setViewYear] = useState(initialParts[0] || new Date().getFullYear());
  const [viewMonth0, setViewMonth0] = useState((initialParts[1] || new Date().getMonth() + 1) - 1);
  const [activeDay, setActiveDay] = useState(selectedDateFilter || todayIst);
  const [openPopupDay, setOpenPopupDay] = useState<string | null>(null);
  const [popupPos, setPopupPos] = useState<{ top: number; left: number } | null>(null);

  const [assignId, setAssignId] = useState('');
  const [assignTime, setAssignTime] = useState('06:00');
  const [assignStatus, setAssignStatus] = useState<SubhashitaStatus>('SCHEDULED');
  const [draftTimes, setDraftTimes] = useState<Record<string, string>>({});

  // Sync draft time inputs whenever server items refresh or popup opens on a day
  useEffect(() => {
    setDraftTimes({});
  }, [items, openPopupDay]);

  useEffect(() => {
    if (!openPopupDay) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpenPopupDay(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [openPopupDay]);

  const cells = useMemo(() => buildMonthCalendarGrid(viewYear, viewMonth0), [viewYear, viewMonth0]);
  const nowSnapshot = useMemo(() => new Date(), [items]);

  const itemsByDate = useMemo(() => {
    const map = new Map<string, T[]>();
    for (const item of items) {
      if (!item.scheduledDate) continue;
      const list = map.get(item.scheduledDate) || [];
      list.push(item);
      map.set(item.scheduledDate, list);
    }
    for (const [key, list] of map.entries()) {
      list.sort((a, b) => (a.scheduledTime || '00:00').localeCompare(b.scheduledTime || '00:00'));
      map.set(key, list);
    }
    return map;
  }, [items]);

  const popupDay = openPopupDay || activeDay;
  const popupDayItems = useMemo(() => itemsByDate.get(popupDay) || [], [itemsByDate, popupDay]);

  const assignableItems = useMemo(
    () => items.filter((item) => item.scheduledDate !== popupDay),
    [items, popupDay]
  );

  const navigateMonth = (delta: number) => {
    const d = new Date(Date.UTC(viewYear, viewMonth0 + delta, 1));
    setViewYear(d.getUTCFullYear());
    setViewMonth0(d.getUTCMonth());
    setOpenPopupDay(null);
  };

  const jumpToToday = () => {
    const { dateIst } = getIstDateAndTime();
    const parts = dateIst.split('-').map((n) => parseInt(n, 10));
    setViewYear(parts[0]);
    setViewMonth0(parts[1] - 1);
    setActiveDay(dateIst);
    setOpenPopupDay(null);
    onSelectDateFilter('');
  };

  const computePopupCoords = (rect?: DOMRect) => {
    if (typeof window === 'undefined' || !rect || window.innerWidth < 640) {
      return null;
    }
    const popupW = 396;
    const popupMaxH = Math.min(window.innerHeight * 0.8, 520);
    const gap = 10;

    // Prefer opening right next to the clicked day like Google Calendar, else left, else clamped
    let left = rect.right + gap;
    if (left + popupW > window.innerWidth - 16) {
      left = rect.left - popupW - gap;
    }
    if (left < 16) {
      left = Math.max(16, Math.min(rect.left, window.innerWidth - popupW - 16));
    }

    let top = rect.top - 12;
    if (top + popupMaxH > window.innerHeight - 16) {
      top = Math.max(16, window.innerHeight - popupMaxH - 16);
    }
    top = Math.max(16, top);

    return { top, left };
  };

  const handleOpenDayPopup = (dateStr: string, targetEl?: HTMLElement | null) => {
    setActiveDay(dateStr);
    setAssignId('');
    const rect = targetEl?.getBoundingClientRect();
    setPopupPos(computePopupCoords(rect));
    setOpenPopupDay(dateStr);
  };

  const labelFor = (entry: T) =>
    (getChipText ? getChipText(entry) : entry.title || entry.sanskrit.split('\n')[0]).trim();

  const getBadgeMeta = (item: T) => {
    const st = normalizeSubhashitaStatus(item.status);
    if (st === 'DRAFT') {
      return {
        label: 'DRAFT',
        shortLabel: 'Draft',
        dotColor: '#fbbf24',
        bg: 'rgba(251, 191, 36, 0.14)',
        border: 'rgba(251, 191, 36, 0.35)',
        color: '#fbbf24',
      };
    }
    if (st === 'SCHEDULED') {
      const liveNow = isSubhashitaLiveAt(item, nowSnapshot);
      return liveNow
        ? {
            label: 'LIVE',
            shortLabel: 'Live',
            dotColor: '#46d369',
            bg: 'rgba(70, 211, 105, 0.15)',
            border: 'rgba(70, 211, 105, 0.38)',
            color: '#46d369',
          }
        : {
            label: 'SCHEDULED',
            shortLabel: 'Scheduled',
            dotColor: '#38bdf8',
            bg: 'rgba(56, 189, 248, 0.15)',
            border: 'rgba(56, 189, 248, 0.38)',
            color: '#38bdf8',
          };
    }
    return {
      label: 'PUBLISHED',
      shortLabel: 'Live',
      dotColor: '#46d369',
      bg: 'rgba(70, 211, 105, 0.15)',
      border: 'rgba(70, 211, 105, 0.38)',
      color: '#46d369',
    };
  };

  return (
    <div
      className="admin-card"
      style={{
        padding: '22px',
        marginBottom: '26px',
        background: 'linear-gradient(135deg, rgba(15, 23, 42, 0.85) 0%, rgba(7, 11, 20, 0.95) 100%)',
        border: '1px solid rgba(242, 100, 34, 0.22)',
      }}
    >
      {/* Calendar Header Controls */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '12px',
          marginBottom: '18px',
        }}
      >
        <div>
          <h2 style={{ margin: 0, fontSize: '1.22rem', fontWeight: 800, color: '#fff', display: 'flex', alignItems: 'center', gap: '8px' }}>
            {calendarHeading}
          </h2>
          <p style={{ margin: '4px 0 0', fontSize: '0.8rem', color: '#94a3b8' }}>
            Click any date to open the popup preview with full {itemLabel.toLowerCase()} text, schedule time (IST), keep drafts, or publish live.
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          <button
            type="button"
            onClick={() => navigateMonth(-1)}
            style={{
              background: 'rgba(255,255,255,0.06)',
              border: '1px solid rgba(255,255,255,0.12)',
              color: '#fff',
              padding: '7px 12px',
              borderRadius: '8px',
              fontWeight: 700,
              cursor: 'pointer',
              fontSize: '0.82rem',
            }}
          >
            ‹ Prev
          </button>
          <span
            style={{
              minWidth: '148px',
              textAlign: 'center',
              fontWeight: 800,
              fontSize: '0.95rem',
              color: '#ffaf85',
            }}
          >
            {MONTH_NAMES[viewMonth0]} {viewYear}
          </span>
          <button
            type="button"
            onClick={() => navigateMonth(1)}
            style={{
              background: 'rgba(255,255,255,0.06)',
              border: '1px solid rgba(255,255,255,0.12)',
              color: '#fff',
              padding: '7px 12px',
              borderRadius: '8px',
              fontWeight: 700,
              cursor: 'pointer',
              fontSize: '0.82rem',
            }}
          >
            Next ›
          </button>
          <button
            type="button"
            onClick={jumpToToday}
            style={{
              background: 'rgba(242, 100, 34, 0.16)',
              border: '1px solid rgba(242, 100, 34, 0.35)',
              color: '#ff9d70',
              padding: '7px 12px',
              borderRadius: '8px',
              fontWeight: 700,
              cursor: 'pointer',
              fontSize: '0.82rem',
            }}
          >
            Today
          </button>
        </div>
      </div>

      {/* Full-Width Equal-Column Google Calendar Grid */}
      <div style={{ overflowX: 'auto', WebkitOverflowScrolling: 'touch' }}>
        <div style={{ minWidth: '580px' }}>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(7, minmax(0, 1fr))',
              gap: '8px',
              marginBottom: '8px',
            }}
          >
            {WEEKDAYS.map((wd) => (
              <div
                key={wd}
                style={{
                  textAlign: 'center',
                  fontSize: '0.72rem',
                  fontWeight: 800,
                  color: '#64748b',
                  textTransform: 'uppercase',
                  letterSpacing: '0.6px',
                  padding: '4px 0',
                }}
              >
                {wd}
              </div>
            ))}
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(7, minmax(0, 1fr))',
              gap: '8px',
            }}
          >
            {cells.map((cell) => {
              const dayItems = itemsByDate.get(cell.dateStr) || [];
              const isToday = cell.dateStr === todayIst;
              const isSelected = cell.dateStr === activeDay || cell.dateStr === openPopupDay;
              const isFiltered = selectedDateFilter === cell.dateStr;

              return (
                <div
                  key={cell.dateStr}
                  onClick={(e) => handleOpenDayPopup(cell.dateStr, e.currentTarget)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      handleOpenDayPopup(cell.dateStr, e.currentTarget);
                    }
                  }}
                  style={{
                    minWidth: 0,
                    minHeight: '92px',
                    padding: '8px',
                    borderRadius: '10px',
                    cursor: 'pointer',
                    overflow: 'hidden',
                    opacity: cell.inCurrentMonth ? 1 : 0.4,
                    background: isSelected
                      ? 'rgba(242, 100, 34, 0.14)'
                      : isToday
                      ? 'rgba(70, 211, 105, 0.08)'
                      : 'rgba(255, 255, 255, 0.025)',
                    border: isSelected
                      ? '1.5px solid #f26422'
                      : isFiltered
                      ? '1.5px solid #38bdf8'
                      : isToday
                      ? '1px solid rgba(70, 211, 105, 0.45)'
                      : '1px solid rgba(255, 255, 255, 0.06)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '5px',
                    transition: 'all 0.15s ease',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span
                      style={{
                        fontSize: '0.78rem',
                        fontWeight: isToday || isSelected ? 800 : 600,
                        color: isSelected ? '#ff9d70' : isToday ? '#46d369' : '#cbd5e1',
                        width: isToday ? '22px' : undefined,
                        height: isToday ? '22px' : undefined,
                        borderRadius: isToday ? '999px' : undefined,
                        background: isToday ? 'rgba(70, 211, 105, 0.16)' : undefined,
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      {cell.dayNumber}
                    </span>
                    <button
                      type="button"
                      title={`Add / Schedule ${itemLabel} on ${cell.dateStr}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        setActiveDay(cell.dateStr);
                        setOpenPopupDay(null);
                        onQuickCreateForDate(cell.dateStr, 'SCHEDULED', '06:00');
                      }}
                      style={{
                        background: 'rgba(255,255,255,0.06)',
                        border: 'none',
                        color: '#94a3b8',
                        width: '18px',
                        height: '18px',
                        borderRadius: '4px',
                        fontSize: '0.75rem',
                        lineHeight: 1,
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        flexShrink: 0,
                      }}
                    >
                      +
                    </button>
                  </div>

                  {/* Clean compact Google Calendar-style indicator chips (never stretching grid width) */}
                  {dayItems.slice(0, 2).map((entry) => {
                    const meta = getBadgeMeta(entry);
                    const timeText = entry.scheduledTime ? formatTime12h(entry.scheduledTime) : '';
                    const shortTime = timeText ? timeText.replace(':00 ', '').replace(' ', '') : '';
                    return (
                      <div
                        key={entry.id}
                        title={`Click to view ${itemLabel}: ${labelFor(entry)}`}
                        style={{
                          fontSize: '0.68rem',
                          padding: '3px 6px',
                          borderRadius: '5px',
                          background: meta.bg,
                          border: `1px solid ${meta.border}`,
                          color: meta.color,
                          whiteSpace: 'nowrap',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          fontWeight: 700,
                          display: 'flex',
                          alignItems: 'center',
                          gap: '5px',
                          minWidth: 0,
                        }}
                      >
                        <span
                          style={{
                            width: '6px',
                            height: '6px',
                            borderRadius: '999px',
                            background: meta.dotColor,
                            flexShrink: 0,
                          }}
                        />
                        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>
                          {shortTime ? `${shortTime} · ` : ''}
                          {meta.shortLabel}
                        </span>
                      </div>
                    );
                  })}
                  {dayItems.length > 2 && (
                    <div style={{ fontSize: '0.65rem', color: '#94a3b8', fontWeight: 700, paddingLeft: '2px' }}>
                      +{dayItems.length - 2} more
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: '12px',
              marginTop: '12px',
              fontSize: '0.75rem',
              color: '#94a3b8',
            }}
          >
            <div style={{ display: 'flex', gap: '14px', flexWrap: 'wrap' }}>
              <span style={{ color: '#38bdf8' }}>● Scheduled (Auto-Publish at Time)</span>
              <span style={{ color: '#fbbf24' }}>● Draft (Saved Privately on Day)</span>
              <span style={{ color: '#46d369' }}>● Published / Live</span>
            </div>
            {selectedDateFilter && (
              <button
                type="button"
                onClick={() => onSelectDateFilter('')}
                style={{
                  background: 'rgba(56, 189, 248, 0.14)',
                  border: '1px solid rgba(56, 189, 248, 0.35)',
                  color: '#38bdf8',
                  padding: '4px 10px',
                  borderRadius: '999px',
                  fontSize: '0.72rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                Filtered: {selectedDateFilter} ✕
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Google Calendar-Style Floating Day Popup */}
      {openPopupDay && (
        <div
          role="presentation"
          onClick={() => setOpenPopupDay(null)}
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(2, 6, 14, 0.45)',
            backdropFilter: 'blur(2px)',
            zIndex: 1200,
            display: popupPos ? 'block' : 'flex',
            alignItems: popupPos ? undefined : 'center',
            justifyContent: popupPos ? undefined : 'center',
            padding: popupPos ? undefined : '16px',
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`${itemLabel} details for ${openPopupDay}`}
            onClick={(e) => e.stopPropagation()}
            style={{
              position: popupPos ? 'fixed' : 'relative',
              top: popupPos ? `${popupPos.top}px` : undefined,
              left: popupPos ? `${popupPos.left}px` : undefined,
              width: 'min(396px, calc(100vw - 24px))',
              maxHeight: 'min(80vh, 520px)',
              overflowY: 'auto',
              background: 'linear-gradient(160deg, #0f172a 0%, #060b16 100%)',
              border: '1px solid rgba(242, 100, 34, 0.38)',
              borderRadius: '16px',
              boxShadow: '0 24px 60px rgba(0, 0, 0, 0.78)',
              padding: '16px',
              display: 'flex',
              flexDirection: 'column',
              gap: '12px',
              zIndex: 1201,
            }}
          >
            {/* Popup Header */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '8px', borderBottom: '1px solid rgba(255,255,255,0.08)', paddingBottom: '10px' }}>
              <div>
                <div style={{ fontSize: '0.68rem', color: '#94a3b8', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.6px' }}>
                  {openPopupDay === todayIst ? 'Today • Calendar Details' : 'Calendar Day Details'}
                </div>
                <div style={{ fontSize: '1.02rem', fontWeight: 800, color: '#fff', marginTop: '2px' }}>
                  {formatHumanDate(openPopupDay)}
                </div>
                <div style={{ fontSize: '0.72rem', color: '#64748b', marginTop: '1px' }}>
                  {openPopupDay} (IST)
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <button
                  type="button"
                  onClick={() =>
                    onSelectDateFilter(selectedDateFilter === openPopupDay ? '' : openPopupDay)
                  }
                  title="Filter the full library list below to this date"
                  style={{
                    background:
                      selectedDateFilter === openPopupDay
                        ? 'rgba(56, 189, 248, 0.2)'
                        : 'rgba(255,255,255,0.06)',
                    border:
                      selectedDateFilter === openPopupDay
                        ? '1px solid rgba(56, 189, 248, 0.45)'
                        : '1px solid rgba(255,255,255,0.12)',
                    color: selectedDateFilter === openPopupDay ? '#38bdf8' : '#cbd5e1',
                    padding: '5px 9px',
                    borderRadius: '7px',
                    fontSize: '0.7rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  {selectedDateFilter === openPopupDay ? 'Unfilter' : 'Filter List'}
                </button>
                <button
                  type="button"
                  aria-label="Close calendar popup"
                  onClick={() => setOpenPopupDay(null)}
                  style={{
                    background: 'rgba(255,255,255,0.08)',
                    border: '1px solid rgba(255,255,255,0.12)',
                    color: '#fff',
                    width: '28px',
                    height: '28px',
                    borderRadius: '8px',
                    fontSize: '0.85rem',
                    fontWeight: 800,
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  ✕
                </button>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                setOpenPopupDay(null);
                onQuickCreateForDate(openPopupDay, 'SCHEDULED', '06:00');
              }}
              className="btn btn-primary"
              style={{ width: '100%', padding: '8px 12px', fontSize: '0.8rem', justifyContent: 'center' }}
            >
              ➕ New {itemLabel} on This Day
            </button>

            {/* Full Word / Shloka Cards Inside Popup */}
            {popupDayItems.length === 0 ? (
              <div
                style={{
                  padding: '16px 12px',
                  borderRadius: '10px',
                  border: '1px dashed rgba(255,255,255,0.14)',
                  textAlign: 'center',
                  color: '#94a3b8',
                  fontSize: '0.82rem',
                }}
              >
                No {itemLabel} scheduled or drafted for <strong>{openPopupDay}</strong> yet.
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                {popupDayItems.map((item) => {
                  const meta = getBadgeMeta(item);
                  const curTime = draftTimes[item.id] ?? (item.scheduledTime || '06:00');
                  const isBusy = busyId === item.id;
                  const st = normalizeSubhashitaStatus(item.status);
                  const sub = getSecondaryText ? getSecondaryText(item) : null;
                  const fullVerse = item.sanskrit?.trim();
                  const primaryLabel = labelFor(item);

                  return (
                    <div
                      key={item.id}
                      style={{
                        padding: '12px',
                        borderRadius: '10px',
                        background: 'rgba(255,255,255,0.035)',
                        border: '1px solid rgba(255,255,255,0.1)',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '8px',
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '6px' }}>
                        <span
                          style={{
                            fontSize: '0.68rem',
                            fontWeight: 800,
                            padding: '2px 8px',
                            borderRadius: '999px',
                            background: meta.bg,
                            border: `1px solid ${meta.border}`,
                            color: meta.color,
                          }}
                        >
                          {meta.label}
                        </span>
                        <span style={{ fontSize: '0.74rem', color: '#cbd5e1', fontWeight: 600 }}>
                          ⏰ {item.scheduledTime ? `${formatTime12h(item.scheduledTime)} IST` : 'Any time'}
                        </span>
                      </div>

                      <div
                        style={{
                          fontSize: '0.92rem',
                          color: '#ffd700',
                          fontWeight: 600,
                          lineHeight: 1.5,
                          whiteSpace: 'pre-line',
                          overflowWrap: 'anywhere',
                        }}
                      >
                        {fullVerse || primaryLabel}
                      </div>

                      {item.title && item.title !== fullVerse && (
                        <div style={{ fontSize: '0.78rem', color: '#e2e8f0', fontWeight: 600 }}>
                          {item.title}
                        </div>
                      )}

                      {sub && sub !== fullVerse && (
                        <div style={{ fontSize: '0.76rem', color: '#94a3b8', lineHeight: 1.4, overflowWrap: 'anywhere' }}>
                          {sub}
                        </div>
                      )}

                      <div style={{ display: 'flex', gap: '6px', alignItems: 'center', flexWrap: 'wrap' }}>
                        <input
                          type="time"
                          aria-label="Publish time"
                          value={curTime}
                          onChange={(e) => setDraftTimes((prev) => ({ ...prev, [item.id]: e.target.value }))}
                          style={{
                            background: '#0f172a',
                            border: '1px solid rgba(255,255,255,0.16)',
                            borderRadius: '6px',
                            color: '#fff',
                            padding: '4px 6px',
                            fontSize: '0.74rem',
                          }}
                        />
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() =>
                            onUpdateSchedule(item.id, {
                              status: 'SCHEDULED',
                              scheduledDate: openPopupDay,
                              scheduledTime: curTime,
                            })
                          }
                          style={{
                            background: 'rgba(56,189,248,0.15)',
                            border: '1px solid rgba(56,189,248,0.35)',
                            color: '#38bdf8',
                            padding: '4px 8px',
                            borderRadius: '6px',
                            fontSize: '0.72rem',
                            fontWeight: 700,
                            cursor: 'pointer',
                          }}
                        >
                          🕒 Schedule
                        </button>
                        {st !== 'DRAFT' ? (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() =>
                              onUpdateSchedule(item.id, {
                                status: 'DRAFT',
                                scheduledDate: openPopupDay,
                                scheduledTime: curTime,
                              })
                            }
                            style={{
                              background: 'rgba(251,191,36,0.15)',
                              border: '1px solid rgba(251,191,36,0.35)',
                              color: '#fbbf24',
                              padding: '4px 8px',
                              borderRadius: '6px',
                              fontSize: '0.72rem',
                              fontWeight: 700,
                              cursor: 'pointer',
                            }}
                          >
                            📝 Draft
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() =>
                              onUpdateSchedule(item.id, {
                                status: 'PUBLISHED',
                                scheduledDate: openPopupDay,
                                scheduledTime: curTime,
                              })
                            }
                            style={{
                              background: 'rgba(70,211,105,0.15)',
                              border: '1px solid rgba(70,211,105,0.35)',
                              color: '#46d369',
                              padding: '4px 8px',
                              borderRadius: '6px',
                              fontSize: '0.72rem',
                              fontWeight: 700,
                              cursor: 'pointer',
                            }}
                          >
                            ✅ Publish
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => {
                            setOpenPopupDay(null);
                            onEditFull(item);
                          }}
                          style={{
                            background: 'rgba(255,255,255,0.06)',
                            border: '1px solid rgba(255,255,255,0.12)',
                            color: '#fff',
                            padding: '4px 8px',
                            borderRadius: '6px',
                            fontSize: '0.72rem',
                            cursor: 'pointer',
                          }}
                        >
                          ✏️ Edit
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          title="Remove from this calendar day"
                          onClick={async () => {
                            const snippet = labelFor(item).slice(0, 48);
                            const confirmed = await showVyomaConfirm({
                              title: `Unschedule ${itemLabel}?`,
                              message: `Are you sure you want to remove "${snippet}" from ${openPopupDay} and move it to Drafts?`,
                              variant: 'warning',
                              confirmLabel: 'Yes, Unschedule',
                              cancelLabel: 'Cancel',
                            });
                            if (!confirmed) return;
                            await onUpdateSchedule(item.id, {
                              status: 'DRAFT',
                              scheduledDate: null,
                              scheduledTime: null,
                            });
                          }}
                          style={{
                            background: 'rgba(255,77,79,0.12)',
                            border: '1px solid rgba(255,77,79,0.28)',
                            color: '#f87171',
                            padding: '4px 8px',
                            borderRadius: '6px',
                            fontSize: '0.72rem',
                            cursor: 'pointer',
                          }}
                        >
                          Unschedule
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Quick-Assign Existing Pool Item inside Popup */}
            {assignableItems.length > 0 && (
              <div style={{ borderTop: '1px solid rgba(255,255,255,0.08)', paddingTop: '10px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                <div style={{ fontSize: '0.72rem', fontWeight: 700, color: '#cbd5e1' }}>
                  Assign Existing {itemLabel} / Draft to {openPopupDay}
                </div>
                <select
                  value={assignId}
                  onChange={(e) => setAssignId(e.target.value)}
                  style={{
                    width: '100%',
                    background: '#0f172a',
                    border: '1px solid rgba(255,255,255,0.16)',
                    borderRadius: '8px',
                    color: '#fff',
                    padding: '7px 10px',
                    fontSize: '0.78rem',
                  }}
                >
                  <option value="">-- Choose a {itemLabel} from Pool --</option>
                  {assignableItems.map((it) => (
                    <option key={it.id} value={it.id}>
                      [{normalizeSubhashitaStatus(it.status)}] {labelFor(it).replace(/\n/g, ' ').slice(0, 44)}
                    </option>
                  ))}
                </select>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                  <input
                    type="time"
                    aria-label="Assign publish time"
                    value={assignTime}
                    onChange={(e) => setAssignTime(e.target.value)}
                    style={{
                      width: '100%',
                      background: '#0f172a',
                      border: '1px solid rgba(255,255,255,0.16)',
                      borderRadius: '8px',
                      color: '#fff',
                      padding: '6px 8px',
                      fontSize: '0.78rem',
                    }}
                  />
                  <select
                    aria-label="Assign save mode"
                    value={assignStatus}
                    onChange={(e) => setAssignStatus(normalizeSubhashitaStatus(e.target.value))}
                    style={{
                      width: '100%',
                      background: '#0f172a',
                      border: '1px solid rgba(255,255,255,0.16)',
                      borderRadius: '8px',
                      color: '#fff',
                      padding: '6px 8px',
                      fontSize: '0.78rem',
                    }}
                  >
                    <option value="SCHEDULED">🕒 Auto-Publish</option>
                    <option value="DRAFT">📝 Keep as Draft</option>
                    <option value="PUBLISHED">✅ Published</option>
                  </select>
                </div>

                <button
                  type="button"
                  disabled={!assignId || busyId === assignId}
                  onClick={async () => {
                    if (!assignId) return;
                    await onUpdateSchedule(assignId, {
                      status: assignStatus,
                      scheduledDate: openPopupDay,
                      scheduledTime: assignTime || '06:00',
                    });
                    setAssignId('');
                  }}
                  style={{
                    background: assignId ? 'linear-gradient(135deg, #f26422 0%, #ff8c53 100%)' : 'rgba(255,255,255,0.06)',
                    color: '#fff',
                    border: 'none',
                    borderRadius: '8px',
                    padding: '8px 12px',
                    fontSize: '0.78rem',
                    fontWeight: 700,
                    cursor: assignId ? 'pointer' : 'not-allowed',
                  }}
                >
                  {busyId === assignId ? 'Saving...' : `Save to ${openPopupDay} (${formatTime12h(assignTime)})`}
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
