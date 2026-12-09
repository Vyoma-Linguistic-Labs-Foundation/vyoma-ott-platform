'use client';

import React from 'react';
import ScheduleCalendar from '@/app/admin/components/ScheduleCalendar';
import { type SubhashitaStatus } from '@/lib/subhashita-schedule';

export interface CalendarSubhashitaItem {
  id: string;
  sanskrit: string;
  transliteration: string;
  translation: string;
  source: string;
  wordsJson: string;
  status?: string | null;
  scheduledDate?: string | null;
  scheduledTime?: string | null;
  createdAt?: any;
}

interface SubhashitaCalendarProps {
  items: CalendarSubhashitaItem[];
  todayIst: string;
  selectedDateFilter: string;
  onSelectDateFilter: (dateStr: string) => void;
  onQuickCreateForDate: (dateStr: string, defaultStatus: SubhashitaStatus, defaultTime: string) => void;
  onEditFull: (item: CalendarSubhashitaItem) => void;
  onUpdateSchedule: (
    id: string,
    payload: { status: SubhashitaStatus; scheduledDate: string | null; scheduledTime: string | null }
  ) => Promise<void>;
  busyId: string | null;
}

export default function SubhashitaCalendar(props: SubhashitaCalendarProps) {
  return (
    <ScheduleCalendar
      {...props}
      calendarHeading="📅 Subhashita Publishing Calendar"
      itemLabel="Shloka"
      getChipText={(entry) => entry.sanskrit.split('\n')[0]}
    />
  );
}
