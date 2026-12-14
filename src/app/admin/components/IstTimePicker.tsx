'use client';

import React from 'react';
import { from12HourParts, to12HourParts } from '@/lib/subhashita-schedule';

const HOURS_12 = Array.from({ length: 12 }, (_, idx) => String(idx + 1).padStart(2, '0'));
const MINUTES_60 = Array.from({ length: 60 }, (_, idx) => String(idx).padStart(2, '0'));

interface IstTimePickerProps {
  value: string | null | undefined;
  onChange: (next24h: string) => void;
  ariaLabel?: string;
  compact?: boolean;
  disabled?: boolean;
}

/**
 * Deterministic 12-hour IST time picker backed by canonical 24h `HH:mm` values.
 * Avoids native `<input type="time">` partial-edit resets and hidden AM/PM segment traps.
 */
export default function IstTimePicker({
  value,
  onChange,
  ariaLabel = 'Publish time (IST)',
  compact = false,
  disabled = false,
}: IstTimePickerProps) {
  const parts = to12HourParts(value, '06:00');

  const selectStyle: React.CSSProperties = {
    background: '#0f172a',
    border: '1px solid rgba(255,255,255,0.16)',
    borderRadius: compact ? '6px' : '8px',
    color: '#fff',
    padding: compact ? '4px 5px' : '10px 8px',
    fontSize: compact ? '0.74rem' : '0.88rem',
    fontWeight: 700,
    cursor: disabled ? 'not-allowed' : 'pointer',
    opacity: disabled ? 0.55 : 1,
    minWidth: 0,
  };

  return (
    <div
      role="group"
      aria-label={ariaLabel}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: compact ? '3px' : '6px',
        flexWrap: 'nowrap',
      }}
    >
      <select
        aria-label={`${ariaLabel} hour`}
        disabled={disabled}
        value={parts.hour12}
        onChange={(e) => onChange(from12HourParts(e.target.value, parts.minute, parts.period))}
        style={selectStyle}
      >
        {HOURS_12.map((h) => (
          <option key={h} value={h}>
            {h}
          </option>
        ))}
      </select>
      <span style={{ color: '#94a3b8', fontWeight: 800, fontSize: compact ? '0.74rem' : '0.9rem' }}>:</span>
      <select
        aria-label={`${ariaLabel} minute`}
        disabled={disabled}
        value={parts.minute}
        onChange={(e) => onChange(from12HourParts(parts.hour12, e.target.value, parts.period))}
        style={selectStyle}
      >
        {MINUTES_60.map((m) => (
          <option key={m} value={m}>
            {m}
          </option>
        ))}
      </select>
      <select
        aria-label={`${ariaLabel} AM/PM`}
        disabled={disabled}
        value={parts.period}
        onChange={(e) =>
          onChange(from12HourParts(parts.hour12, parts.minute, e.target.value === 'PM' ? 'PM' : 'AM'))
        }
        style={{
          ...selectStyle,
          color: parts.period === 'PM' ? '#fdba74' : '#93c5fd',
        }}
      >
        <option value="AM">AM</option>
        <option value="PM">PM</option>
      </select>
    </div>
  );
}
