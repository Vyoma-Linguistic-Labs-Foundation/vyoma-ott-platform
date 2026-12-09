'use client';

import React, { useMemo, useState } from 'react';
import {
  buildMonthCalendarGrid,
  formatTime12h,
  getIstDateAndTime,
  isSubhashitaLiveAt,
  normalizeSubhashitaStatus,
  type SubhashitaStatus,
} from '@/lib/subhashita-schedule';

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

  const [assignId, setAssignId] = useState('');
  const [assignTime, setAssignTime] = useState('06:00');
  const [assignStatus, setAssignStatus] = useState<SubhashitaStatus>('SCHEDULED');
  const [draftTimes, setDraftTimes] = useState<Record<string, string>>({});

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

  const activeDayItems = useMemo(() => itemsByDate.get(activeDay) || [], [itemsByDate, activeDay]);

  const assignableItems = useMemo(
    () => items.filter((item) => item.scheduledDate !== activeDay),
    [items, activeDay]
  );

  const navigateMonth = (delta: number) => {
    const d = new Date(Date.UTC(viewYear, viewMonth0 + delta, 1));
    setViewYear(d.getUTCFullYear());
    setViewMonth0(d.getUTCMonth());
  };

  const jumpToToday = () => {
    const { dateIst } = getIstDateAndTime();
    const parts = dateIst.split('-').map((n) => parseInt(n, 10));
    setViewYear(parts[0]);
    setViewMonth0(parts[1] - 1);
    setActiveDay(dateIst);
    onSelectDateFilter('');
  };

  const handleSelectDay = (dateStr: string) => {
    setActiveDay(dateStr);
    onSelectDateFilter(selectedDateFilter === dateStr ? '' : dateStr);
  };

  const labelFor = (entry: T) =>
    (getChipText ? getChipText(entry) : entry.title || entry.sanskrit.split('\n')[0]).trim();

  const getBadgeMeta = (item: T) => {
    const st = normalizeSubhashitaStatus(item.status);
    if (st === 'DRAFT') {
      return {
        label: 'DRAFT',
        bg: 'rgba(251, 191, 36, 0.16)',
        border: 'rgba(251, 191, 36, 0.35)',
        color: '#fbbf24',
      };
    }
    if (st === 'SCHEDULED') {
      const liveNow = isSubhashitaLiveAt(item, nowSnapshot);
      return liveNow
        ? {
            label: 'LIVE',
            bg: 'rgba(70, 211, 105, 0.16)',
            border: 'rgba(70, 211, 105, 0.38)',
            color: '#46d369',
          }
        : {
            label: 'SCHEDULED',
            bg: 'rgba(56, 189, 248, 0.16)',
            border: 'rgba(56, 189, 248, 0.38)',
            color: '#38bdf8',
          };
    }
    return {
      label: 'PUBLISHED',
      bg: 'rgba(70, 211, 105, 0.16)',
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
            Click any date to keep drafts, schedule exact publish day &amp; time (IST • UTC+05:30), or publish live.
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

      {/* Main Split: Calendar Month Grid + Selected Day Scheduler Panel */}
      <div className="responsive-split" style={{ display: 'grid', gridTemplateColumns: '1.65fr 1fr', gap: '20px', alignItems: 'start' }}>
        <div style={{ overflowX: 'auto', WebkitOverflowScrolling: 'touch' }}>
          <div style={{ minWidth: '540px' }}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: '6px', marginBottom: '6px' }}>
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

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: '6px' }}>
              {cells.map((cell) => {
                const dayItems = itemsByDate.get(cell.dateStr) || [];
                const isToday = cell.dateStr === todayIst;
                const isSelected = cell.dateStr === activeDay;

                return (
                  <div
                    key={cell.dateStr}
                    onClick={() => handleSelectDay(cell.dateStr)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        handleSelectDay(cell.dateStr);
                      }
                    }}
                    style={{
                      minHeight: '86px',
                      padding: '6px',
                      borderRadius: '10px',
                      cursor: 'pointer',
                      opacity: cell.inCurrentMonth ? 1 : 0.4,
                      background: isSelected
                        ? 'rgba(242, 100, 34, 0.16)'
                        : isToday
                        ? 'rgba(70, 211, 105, 0.08)'
                        : 'rgba(255, 255, 255, 0.025)',
                      border: isSelected
                        ? '1.5px solid #f26422'
                        : isToday
                        ? '1px solid rgba(70, 211, 105, 0.45)'
                        : '1px solid rgba(255, 255, 255, 0.06)',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '4px',
                      transition: 'all 0.15s ease',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <span
                        style={{
                          fontSize: '0.75rem',
                          fontWeight: isToday || isSelected ? 800 : 600,
                          color: isSelected ? '#ff9d70' : isToday ? '#46d369' : '#cbd5e1',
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
                        }}
                      >
                        +
                      </button>
                    </div>

                    {dayItems.slice(0, 2).map((entry) => {
                      const meta = getBadgeMeta(entry);
                      const timeText = entry.scheduledTime ? formatTime12h(entry.scheduledTime) : '';
                      const chipText = labelFor(entry);
                      return (
                        <div
                          key={entry.id}
                          title={`${meta.label}${timeText ? ` (${timeText})` : ''}: ${chipText}`}
                          style={{
                            fontSize: '0.66rem',
                            padding: '3px 5px',
                            borderRadius: '5px',
                            background: meta.bg,
                            border: `1px solid ${meta.border}`,
                            color: meta.color,
                            whiteSpace: 'nowrap',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            fontWeight: 700,
                          }}
                        >
                          {timeText ? `${timeText.replace(':00 ', '')} ` : ''}
                          {chipText}
                        </div>
                      );
                    })}
                    {dayItems.length > 2 && (
                      <div style={{ fontSize: '0.64rem', color: '#94a3b8', fontWeight: 700 }}>
                        +{dayItems.length - 2} more
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            <div style={{ display: 'flex', gap: '14px', flexWrap: 'wrap', marginTop: '10px', fontSize: '0.74rem', color: '#94a3b8' }}>
              <span style={{ color: '#38bdf8' }}>● Scheduled (Auto-Publish at Time)</span>
              <span style={{ color: '#fbbf24' }}>● Draft (Saved Privately on Day)</span>
              <span style={{ color: '#46d369' }}>● Published / Live</span>
            </div>
          </div>
        </div>

        {/* Right: Selected Day Panel */}
        <div
          style={{
            background: 'rgba(2, 6, 14, 0.65)',
            border: '1px solid rgba(255,255,255,0.08)',
            borderRadius: '14px',
            padding: '16px',
            display: 'flex',
            flexDirection: 'column',
            gap: '14px',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            <div>
              <div style={{ fontSize: '0.72rem', color: '#94a3b8', fontWeight: 700, textTransform: 'uppercase' }}>
                Selected Calendar Day
              </div>
              <div style={{ fontSize: '1.08rem', fontWeight: 800, color: '#fff', marginTop: '2px' }}>
                {activeDay} {activeDay === todayIst ? '(Today)' : ''}
              </div>
            </div>
            <button
              type="button"
              onClick={() => onQuickCreateForDate(activeDay, 'SCHEDULED', '06:00')}
              className="btn btn-primary"
              style={{ padding: '7px 12px', fontSize: '0.78rem' }}
            >
              ➕ New on This Day
            </button>
          </div>

          {activeDayItems.length === 0 ? (
            <div
              style={{
                padding: '16px 12px',
                borderRadius: '10px',
                border: '1px dashed rgba(255,255,255,0.12)',
                textAlign: 'center',
                color: '#94a3b8',
                fontSize: '0.82rem',
              }}
            >
              No {itemLabel} scheduled or drafted for <strong>{activeDay}</strong> yet.
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', maxHeight: '300px', overflowY: 'auto' }}>
              {activeDayItems.map((item) => {
                const meta = getBadgeMeta(item);
                const curTime = draftTimes[item.id] ?? (item.scheduledTime || '06:00');
                const isBusy = busyId === item.id;
                const st = normalizeSubhashitaStatus(item.status);
                const sub = getSecondaryText ? getSecondaryText(item) : null;

                return (
                  <div
                    key={item.id}
                    style={{
                      padding: '12px',
                      borderRadius: '10px',
                      background: 'rgba(255,255,255,0.03)',
                      border: '1px solid rgba(255,255,255,0.08)',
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

                    <div style={{ fontSize: '0.88rem', color: '#ffd700', fontWeight: 600, lineHeight: 1.4 }}>
                      {labelFor(item)}
                    </div>
                    {sub && (
                      <div style={{ fontSize: '0.76rem', color: '#94a3b8', lineHeight: 1.35 }}>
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
                          fontSize: '0.75rem',
                        }}
                      />
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() =>
                          onUpdateSchedule(item.id, {
                            status: 'SCHEDULED',
                            scheduledDate: activeDay,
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
                              scheduledDate: activeDay,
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
                          📝 Keep Draft
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() =>
                            onUpdateSchedule(item.id, {
                              status: 'PUBLISHED',
                              scheduledDate: activeDay,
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
                          ✅ Publish Now
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => onEditFull(item)}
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
                        onClick={() =>
                          onUpdateSchedule(item.id, {
                            status: 'DRAFT',
                            scheduledDate: null,
                            scheduledTime: null,
                          })
                        }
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

          {/* Quick-Assign Existing Library / Draft Item to activeDay + Time */}
          {assignableItems.length > 0 && (
            <div style={{ borderTop: '1px solid rgba(255,255,255,0.08)', paddingTop: '12px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
              <div style={{ fontSize: '0.74rem', fontWeight: 700, color: '#cbd5e1' }}>
                Assign Existing {itemLabel} / Draft to {activeDay}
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
                  fontSize: '0.8rem',
                }}
              >
                <option value="">-- Choose a {itemLabel} from Pool --</option>
                {assignableItems.map((it) => (
                  <option key={it.id} value={it.id}>
                    [{normalizeSubhashitaStatus(it.status)}] {labelFor(it).replace(/\n/g, ' ').slice(0, 46)}
                  </option>
                ))}
              </select>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.7rem', color: '#94a3b8', marginBottom: '3px' }}>
                    Publish Time (IST)
                  </label>
                  <input
                    type="time"
                    value={assignTime}
                    onChange={(e) => setAssignTime(e.target.value)}
                    style={{
                      width: '100%',
                      background: '#0f172a',
                      border: '1px solid rgba(255,255,255,0.16)',
                      borderRadius: '8px',
                      color: '#fff',
                      padding: '6px 8px',
                      fontSize: '0.8rem',
                    }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '0.7rem', color: '#94a3b8', marginBottom: '3px' }}>
                    Save Mode
                  </label>
                  <select
                    value={assignStatus}
                    onChange={(e) => setAssignStatus(normalizeSubhashitaStatus(e.target.value))}
                    style={{
                      width: '100%',
                      background: '#0f172a',
                      border: '1px solid rgba(255,255,255,0.16)',
                      borderRadius: '8px',
                      color: '#fff',
                      padding: '6px 8px',
                      fontSize: '0.8rem',
                    }}
                  >
                    <option value="SCHEDULED">🕒 Auto-Publish</option>
                    <option value="DRAFT">📝 Keep as Draft</option>
                    <option value="PUBLISHED">✅ Published</option>
                  </select>
                </div>
              </div>

              <button
                type="button"
                disabled={!assignId || busyId === assignId}
                onClick={async () => {
                  if (!assignId) return;
                  await onUpdateSchedule(assignId, {
                    status: assignStatus,
                    scheduledDate: activeDay,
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
                  fontSize: '0.8rem',
                  fontWeight: 700,
                  cursor: assignId ? 'pointer' : 'not-allowed',
                }}
              >
                {busyId === assignId ? 'Saving...' : `Save to ${activeDay} (${formatTime12h(assignTime)})`}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
