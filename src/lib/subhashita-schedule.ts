/**
 * Subhashita Calendar Scheduling, Draft & IST Time Evaluation Helpers
 */

export type SubhashitaStatus = 'DRAFT' | 'SCHEDULED' | 'PUBLISHED';

export interface SchedulableSubhashita {
  id: string;
  status?: string | null;
  scheduledDate?: string | null;
  scheduledTime?: string | null;
  createdAt?: Date | string | null;
}

export function normalizeSubhashitaStatus(value: string | null | undefined): SubhashitaStatus {
  const upper = (value || '').trim().toUpperCase();
  if (upper === 'DRAFT') return 'DRAFT';
  if (upper === 'SCHEDULED') return 'SCHEDULED';
  return 'PUBLISHED';
}

export function normalizeScheduledDate(value: string | null | undefined): string | null {
  const clean = (value || '').trim();
  return /^\d{4}-\d{2}-\d{2}$/.test(clean) ? clean : null;
}

export function normalizeScheduledTime(value: string | null | undefined): string | null {
  const clean = (value || '').trim();
  if (!clean) return null;

  const amPm = clean.match(/^(\d{1,2}):([0-5]\d)\s*(AM|PM)$/i);
  if (amPm) {
    let hours = parseInt(amPm[1], 10);
    const mins = amPm[2];
    const period = amPm[3].toUpperCase();
    if (hours < 1 || hours > 12) return null;
    if (period === 'AM') {
      if (hours === 12) hours = 0;
    } else if (hours !== 12) {
      hours += 12;
    }
    return `${String(hours).padStart(2, '0')}:${mins}`;
  }

  const m24 = clean.match(/^(\d{1,2}):([0-5]\d)$/);
  if (!m24) return null;
  const hours = parseInt(m24[1], 10);
  if (hours < 0 || hours > 23) return null;
  return `${String(hours).padStart(2, '0')}:${m24[2]}`;
}

export function getIstDateAndTime(now: Date = new Date()): { dateIst: string; timeIst: string; dayOfMonth: number } {
  const dateIst = now.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
  // en-GB 24-hour clock in Asia/Kolkata gives HH:mm reliably
  const timeIst = now.toLocaleTimeString('en-GB', {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
  const dayOfMonth = parseInt(dateIst.split('-')[2] || '1', 10) || now.getDate();
  return { dateIst, timeIst, dayOfMonth };
}

/**
 * Returns true if the Subhashita is eligible for live public display at `now`:
 * - `DRAFT`: never live (hidden in admin drafts / calendar).
 * - `SCHEDULED`: live ONLY once scheduledDate is set and `(scheduledDate, scheduledTime || '00:00') <= (todayIst, nowTimeIst)`.
 * - `PUBLISHED`: live immediately unless assigned a future `scheduledDate`/`scheduledTime` slot.
 */
export function isSubhashitaLiveAt(item: SchedulableSubhashita, now: Date = new Date()): boolean {
  const status = normalizeSubhashitaStatus(item.status);
  if (status === 'DRAFT') return false;

  const schedDate = normalizeScheduledDate(item.scheduledDate);
  const schedTime = normalizeScheduledTime(item.scheduledTime) || '00:00';
  const { dateIst, timeIst } = getIstDateAndTime(now);

  if (status === 'SCHEDULED') {
    if (!schedDate) return false;
    if (schedDate < dateIst) return true;
    if (schedDate > dateIst) return false;
    return schedTime <= timeIst;
  }

  // status === 'PUBLISHED': if scheduled for a future date/time slot, respect that slot; otherwise live
  if (schedDate) {
    if (schedDate > dateIst) return false;
    if (schedDate === dateIst && schedTime > timeIst) return false;
  }
  return true;
}

/**
 * Picks the Subhashita of the Day for `now`:
 * 1. Highest-priority item explicitly scheduled for today whose publish time has arrived (`scheduledTime <= timeIst`).
 *    (If multiple entries are scheduled on today, picks the one with the latest elapsed `scheduledTime`.)
 * 2. Otherwise rotates deterministically across all currently live entries (excluding drafts and future-scheduled items).
 */
export function selectSubhashitaOfTheDay<T extends SchedulableSubhashita>(
  items: T[],
  now: Date = new Date()
): T | null {
  if (!items || items.length === 0) return null;

  const { dateIst, dayOfMonth } = getIstDateAndTime(now);
  const liveItems = items.filter((item) => isSubhashitaLiveAt(item, now));
  if (liveItems.length === 0) return null;

  const todaysScheduled = liveItems
    .filter((item) => normalizeScheduledDate(item.scheduledDate) === dateIst)
    .sort((a, b) => {
      const timeA = normalizeScheduledTime(a.scheduledTime) || '00:00';
      const timeB = normalizeScheduledTime(b.scheduledTime) || '00:00';
      if (timeB !== timeA) return timeB.localeCompare(timeA);
      const createdA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
      const createdB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
      return createdB - createdA;
    });

  if (todaysScheduled.length > 0) {
    return todaysScheduled[0];
  }

  // Exclude unreached or past explicitly date-pinned entries from fallback rotation only if undated items exist;
  // otherwise rotate cleanly across all live entries.
  const sortedAsc = [...liveItems].sort((a, b) => {
    const createdA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
    const createdB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
    return createdA - createdB;
  });

  return sortedAsc[dayOfMonth % sortedAsc.length] || sortedAsc[0];
}

/**
 * Filters and orders scheduled/published Memorizer games that are live at `now` (IST).
 * Games scheduled for today's IST date appear first (sorted by scheduledTime), followed by live pool games.
 */
export function selectLiveMemorizerShlokas<T extends SchedulableSubhashita>(
  items: T[],
  now: Date = new Date()
): T[] {
  if (!items || items.length === 0) return [];
  const { dateIst } = getIstDateAndTime(now);
  const live = items.filter((item) => isSubhashitaLiveAt(item, now));
  return live.sort((a, b) => {
    const aToday = normalizeScheduledDate(a.scheduledDate) === dateIst ? 1 : 0;
    const bToday = normalizeScheduledDate(b.scheduledDate) === dateIst ? 1 : 0;
    if (bToday !== aToday) return bToday - aToday;

    const aDate = normalizeScheduledDate(a.scheduledDate) || '';
    const bDate = normalizeScheduledDate(b.scheduledDate) || '';
    if (bDate !== aDate) return bDate.localeCompare(aDate);

    const aTime = normalizeScheduledTime(a.scheduledTime) || '00:00';
    const bTime = normalizeScheduledTime(b.scheduledTime) || '00:00';
    if (bTime !== aTime) return bTime.localeCompare(aTime);

    const createdA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
    const createdB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
    return createdB - createdA;
  });
}

export function formatTime12h(hhmm: string | null | undefined): string {
  const norm = normalizeScheduledTime(hhmm);
  if (!norm) return '12:00 AM';
  const [hStr, mStr] = norm.split(':');
  const h = parseInt(hStr, 10);
  const suffix = h >= 12 ? 'PM' : 'AM';
  const hour12 = h % 12 === 0 ? 12 : h % 12;
  return `${hour12}:${mStr} ${suffix}`;
}

export interface Time12HourParts {
  hour12: string; // '01'..'12'
  minute: string; // '00'..'59'
  period: 'AM' | 'PM';
}

export function to12HourParts(
  hhmm: string | null | undefined,
  fallback: string = '06:00'
): Time12HourParts {
  const norm = normalizeScheduledTime(hhmm) || normalizeScheduledTime(fallback) || '06:00';
  const [hStr, mStr] = norm.split(':');
  const h24 = parseInt(hStr, 10);
  const period: 'AM' | 'PM' = h24 >= 12 ? 'PM' : 'AM';
  const h12Num = h24 % 12 === 0 ? 12 : h24 % 12;
  return {
    hour12: String(h12Num).padStart(2, '0'),
    minute: mStr,
    period,
  };
}

export function from12HourParts(
  hour12: string | number,
  minute: string | number,
  period: 'AM' | 'PM'
): string {
  const rawHour = typeof hour12 === 'number' ? hour12 : parseInt(String(hour12), 10);
  const rawMin = typeof minute === 'number' ? minute : parseInt(String(minute), 10);
  const safeH12 = Number.isFinite(rawHour) && rawHour >= 1 && rawHour <= 12 ? rawHour : 6;
  const safeMin = Number.isFinite(rawMin) && rawMin >= 0 && rawMin <= 59 ? rawMin : 0;

  let h24 = safeH12;
  if (period === 'AM') {
    if (safeH12 === 12) h24 = 0;
  } else if (safeH12 !== 12) {
    h24 = safeH12 + 12;
  }

  return `${String(h24).padStart(2, '0')}:${String(safeMin).padStart(2, '0')}`;
}

/**
 * Normalizes and preserves admin-selected publish time (`HH:mm`).
 * Keeps explicit valid times (e.g. '20:00') even when no calendar date is attached yet,
 * while returning `null` when explicitly cleared (`null`) during unschedule.
 */
export function resolvePreservedScheduledTime(
  requestedTime: string | null | undefined,
  hasDate: boolean,
  defaultIfDated: string = '06:00'
): string | null {
  if (requestedTime === null) return null;
  const norm = normalizeScheduledTime(requestedTime);
  if (norm) return norm;
  return hasDate ? normalizeScheduledTime(defaultIfDated) || '06:00' : null;
}

export interface CalendarCellDay {
  dateStr: string;
  dayNumber: number;
  inCurrentMonth: boolean;
}

/**
 * Generates a 35- or 42-cell Sunday-first month matrix for an embedded calendar UI.
 */
export function buildMonthCalendarGrid(year: number, monthIndex0: number): CalendarCellDay[] {
  const firstOfMonth = new Date(Date.UTC(year, monthIndex0, 1));
  const startWeekday = firstOfMonth.getUTCDay(); // 0 = Sun..6 = Sat
  const daysInMonth = new Date(Date.UTC(year, monthIndex0 + 1, 0)).getUTCDate();
  const totalCells = startWeekday + daysInMonth > 35 ? 42 : 35;

  const cells: CalendarCellDay[] = [];
  for (let i = 0; i < totalCells; i++) {
    const dayOffset = i - startWeekday + 1;
    const d = new Date(Date.UTC(year, monthIndex0, dayOffset));
    const y = d.getUTCFullYear();
    const m = String(d.getUTCMonth() + 1).padStart(2, '0');
    const day = String(d.getUTCDate()).padStart(2, '0');
    cells.push({
      dateStr: `${y}-${m}-${day}`,
      dayNumber: d.getUTCDate(),
      inCurrentMonth: d.getUTCMonth() === (monthIndex0 + 12) % 12,
    });
  }
  return cells;
}
