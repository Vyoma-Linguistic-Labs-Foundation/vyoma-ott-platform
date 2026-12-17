'use client';

import React, { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import type { YearCalendarSummary } from '@/lib/order-filters';

interface ActiveFilterValues {
  view: string;
  month: string;
  year: string;
  fy: string;
  startDate: string;
  endDate: string;
  type: string;
  status: string;
  method: string;
  q: string;
}

interface MasterSalesFilterBarProps {
  basePath?: string;
  includeLegacyMethod?: boolean;
  activeFilters: ActiveFilterValues;
  calendarByYear: Record<string, YearCalendarSummary>;
  availableYears: string[];
  availableFys: string[];
  currentMonthIst: string;
  lastMonthIst: string;
}

function buildFilterUrl(
  params: Partial<ActiveFilterValues>,
  base?: ActiveFilterValues,
  basePath = '/admin/orders'
): string {
  const sp = new URLSearchParams();
  const merged = { ...(base || {}), ...params };

  const setIf = (key: string, val?: string, ignoreVal?: string) => {
    const clean = (val || '').trim();
    if (clean && clean !== ignoreVal) {
      sp.set(key, clean);
    }
  };

  setIf('view', merged.view, 'ALL');
  setIf('month', merged.month);
  setIf('year', merged.year);
  setIf('fy', merged.fy, 'ALL');
  setIf('start', merged.startDate);
  setIf('end', merged.endDate);
  setIf('type', merged.type, 'ALL');
  setIf('status', merged.status, 'ALL');
  setIf('method', merged.method, 'ALL');
  setIf('q', merged.q);

  const qs = sp.toString();
  return qs ? `${basePath}?${qs}` : basePath;
}

export default function MasterSalesFilterBar({
  basePath = '/admin/orders',
  includeLegacyMethod = false,
  activeFilters,
  calendarByYear,
  availableYears,
  availableFys,
  currentMonthIst,
  lastMonthIst,
}: MasterSalesFilterBarProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const defaultCalendarYear =
    activeFilters.month?.slice(0, 4) ||
    activeFilters.year ||
    availableYears[0] ||
    currentMonthIst.slice(0, 4);

  const [calendarYear, setCalendarYear] = useState<string>(defaultCalendarYear);
  const [showCalendar, setShowCalendar] = useState<boolean>(true);
  const [monthInput, setMonthInput] = useState<string>(activeFilters.month);
  const [startInput, setStartInput] = useState<string>(activeFilters.startDate);
  const [endInput, setEndInput] = useState<string>(activeFilters.endDate);
  const [fyInput, setFyInput] = useState<string>(activeFilters.fy);
  const [typeInput, setTypeInput] = useState<string>(activeFilters.type);
  const [statusInput, setStatusInput] = useState<string>(activeFilters.status);
  const [methodInput, setMethodInput] = useState<string>(activeFilters.method);
  const [qInput, setQInput] = useState<string>(activeFilters.q);

  const yearIdx = availableYears.indexOf(calendarYear);
  const activeCalSummary = calendarByYear[calendarYear] || {
    year: calendarYear,
    totalOrders: 0,
    paidOrders: 0,
    inrCollected: 0,
    months: Array.from({ length: 12 }, (_, idx) => {
      const mm = String(idx + 1).padStart(2, '0');
      const names = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
      return {
        monthKey: `${calendarYear}-${mm}`,
        monthIndex: idx + 1,
        shortLabel: names[idx],
        fullLabel: names[idx],
        totalOrders: 0,
        paidOrders: 0,
        cancelledOrders: 0,
        inrCollected: 0,
      };
    }),
  };

  const nonPeriodBase: ActiveFilterValues = {
    view: 'ALL',
    month: '',
    year: '',
    fy: 'ALL',
    startDate: '',
    endDate: '',
    type: typeInput,
    status: statusInput,
    method: methodInput,
    q: qInput,
  };

  const navigatePreset = (periodParams: Partial<ActiveFilterValues>) => {
    startTransition(() => {
      router.push(buildFilterUrl(periodParams, nonPeriodBase, basePath));
    });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    let view: string = 'ALL';
    if (monthInput) view = 'MONTH';
    else if (startInput || endInput) view = 'RANGE';
    else if (fyInput && fyInput !== 'ALL') view = 'FY';
    else if (activeFilters.view === 'YEAR' && activeFilters.year) view = 'YEAR';

    startTransition(() => {
      router.push(
        buildFilterUrl(
          {
            view,
            month: view === 'MONTH' ? monthInput : '',
            year: view === 'YEAR' ? activeFilters.year : '',
            fy: view === 'FY' ? fyInput : 'ALL',
            startDate: view === 'RANGE' ? startInput : '',
            endDate: view === 'RANGE' ? endInput : '',
            type: typeInput,
            status: statusInput,
            method: methodInput,
            q: qInput,
          },
          undefined,
          basePath
        )
      );
    });
  };

  const pillBtn = (active: boolean): React.CSSProperties => ({
    padding: '6px 12px',
    borderRadius: '999px',
    border: active ? '1px solid #f26422' : '1px solid #2b2b2b',
    background: active ? 'rgba(242, 100, 34, 0.16)' : '#161616',
    color: active ? '#ff9d70' : '#cbd5e1',
    fontSize: '0.76rem',
    fontWeight: 700,
    cursor: 'pointer',
    whiteSpace: 'nowrap',
  });

  const hasActiveFilter =
    activeFilters.view !== 'ALL' ||
    activeFilters.type !== 'ALL' ||
    activeFilters.status !== 'ALL' ||
    activeFilters.method !== 'ALL' ||
    Boolean(activeFilters.q);

  return (
    <div
      style={{
        background: '#111',
        border: '1px solid rgba(255,255,255,0.1)',
        borderRadius: '14px',
        padding: '18px',
        marginBottom: '20px',
      }}
    >
      {/* Quick Period Presets + Calendar Toggle */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '10px',
          marginBottom: showCalendar ? '14px' : '12px',
        }}
      >
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
          <span style={{ fontSize: '0.72rem', color: '#888', fontWeight: 800, textTransform: 'uppercase' }}>
            Period:
          </span>
          <button
            type="button"
            style={pillBtn(activeFilters.view === 'ALL')}
            onClick={() => {
              setMonthInput('');
              setStartInput('');
              setEndInput('');
              setFyInput('ALL');
              navigatePreset({ view: 'ALL' });
            }}
          >
            All Time
          </button>
          <button
            type="button"
            style={pillBtn(activeFilters.view === 'MONTH' && activeFilters.month === currentMonthIst)}
            onClick={() => {
              setMonthInput(currentMonthIst);
              navigatePreset({ view: 'MONTH', month: currentMonthIst });
            }}
          >
            This Month ({currentMonthIst})
          </button>
          <button
            type="button"
            style={pillBtn(activeFilters.view === 'MONTH' && activeFilters.month === lastMonthIst)}
            onClick={() => {
              setMonthInput(lastMonthIst);
              navigatePreset({ view: 'MONTH', month: lastMonthIst });
            }}
          >
            Last Month ({lastMonthIst})
          </button>
          <button
            type="button"
            style={pillBtn(activeFilters.view === 'YEAR' && activeFilters.year === calendarYear)}
            onClick={() => {
              setMonthInput('');
              navigatePreset({ view: 'YEAR', year: calendarYear });
            }}
          >
            Full Year {calendarYear}
          </button>
          {availableFys.slice(0, 3).map((fyCode) => (
            <button
              key={fyCode}
              type="button"
              style={pillBtn(activeFilters.view === 'FY' && activeFilters.fy === fyCode)}
              onClick={() => {
                setMonthInput('');
                setFyInput(fyCode);
                navigatePreset({ view: 'FY', fy: fyCode });
              }}
            >
              FY {fyCode}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => setShowCalendar((prev) => !prev)}
          style={{
            padding: '7px 13px',
            borderRadius: '8px',
            border: '1px solid rgba(56, 189, 248, 0.35)',
            background: showCalendar ? 'rgba(56, 189, 248, 0.14)' : 'rgba(255,255,255,0.04)',
            color: '#38bdf8',
            fontSize: '0.78rem',
            fontWeight: 800,
            cursor: 'pointer',
          }}
        >
          {showCalendar ? '📅 Hide Calendar View' : '📅 Open Month Calendar View'}
        </button>
      </div>

      {/* Interactive 12-Month Calendar Picker */}
      {showCalendar && (
        <div
          style={{
            background: '#0b0e14',
            border: '1px solid #1f2937',
            borderRadius: '12px',
            padding: '14px',
            marginBottom: '14px',
          }}
        >
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: '10px',
              marginBottom: '12px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <button
                type="button"
                onClick={() => {
                  const prevYear =
                    yearIdx >= 0 && yearIdx + 1 < availableYears.length
                      ? availableYears[yearIdx + 1]
                      : String(Number(calendarYear) - 1);
                  setCalendarYear(prevYear);
                }}
                style={{
                  background: '#161b26',
                  border: '1px solid #2b3446',
                  color: '#fff',
                  borderRadius: '6px',
                  padding: '4px 10px',
                  cursor: 'pointer',
                  fontWeight: 700,
                }}
                aria-label="Previous calendar year"
              >
                ←
              </button>
              <span style={{ fontWeight: 900, fontSize: '0.98rem', color: '#fff', minWidth: '80px', textAlign: 'center' }}>
                {calendarYear}
              </span>
              <button
                type="button"
                onClick={() => {
                  const nextYear =
                    yearIdx > 0
                      ? availableYears[yearIdx - 1]
                      : String(Number(calendarYear) + 1);
                  setCalendarYear(nextYear);
                }}
                style={{
                  background: '#161b26',
                  border: '1px solid #2b3446',
                  color: '#fff',
                  borderRadius: '6px',
                  padding: '4px 10px',
                  cursor: 'pointer',
                  fontWeight: 700,
                }}
                aria-label="Next calendar year"
              >
                →
              </button>
              <span style={{ fontSize: '0.76rem', color: '#9ca3af', marginLeft: '6px' }}>
                {activeCalSummary.totalOrders.toLocaleString('en-IN')} orders • ₹{activeCalSummary.inrCollected.toLocaleString('en-IN', { maximumFractionDigits: 2 })}
              </span>
            </div>

            <button
              type="button"
              onClick={() => {
                setMonthInput('');
                navigatePreset({ view: 'YEAR', year: calendarYear });
              }}
              style={{
                padding: '6px 12px',
                borderRadius: '7px',
                border:
                  activeFilters.view === 'YEAR' && activeFilters.year === calendarYear
                    ? '1px solid #46d369'
                    : '1px solid #2b3446',
                background:
                  activeFilters.view === 'YEAR' && activeFilters.year === calendarYear
                    ? 'rgba(70, 211, 105, 0.16)'
                    : '#161b26',
                color:
                  activeFilters.view === 'YEAR' && activeFilters.year === calendarYear
                    ? '#46d369'
                    : '#e2e8f0',
                fontSize: '0.76rem',
                fontWeight: 800,
                cursor: 'pointer',
              }}
            >
              ✓ Select Full Year {calendarYear}
            </button>
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(110px, 1fr))',
              gap: '8px',
            }}
          >
            {activeCalSummary.months.map((cell) => {
              const isSelected =
                activeFilters.view === 'MONTH' && activeFilters.month === cell.monthKey;
              const isFullYearSelected =
                activeFilters.view === 'YEAR' && activeFilters.year === calendarYear;
              const hasOrders = cell.totalOrders > 0;
              return (
                <button
                  key={cell.monthKey}
                  type="button"
                  onClick={() => {
                    setMonthInput(cell.monthKey);
                    navigatePreset({ view: 'MONTH', month: cell.monthKey });
                  }}
                  style={{
                    textAlign: 'left',
                    padding: '9px 10px',
                    borderRadius: '9px',
                    border: isSelected
                      ? '1.5px solid #f26422'
                      : isFullYearSelected && hasOrders
                        ? '1px solid rgba(70, 211, 105, 0.45)'
                        : hasOrders
                          ? '1px solid #263143'
                          : '1px solid #181c24',
                    background: isSelected
                      ? 'rgba(242, 100, 34, 0.18)'
                      : hasOrders
                        ? '#131823'
                        : '#0d1016',
                    cursor: 'pointer',
                    opacity: hasOrders ? 1 : 0.55,
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span
                      style={{
                        fontSize: '0.8rem',
                        fontWeight: 800,
                        color: isSelected ? '#ff9d70' : '#f1f5f9',
                      }}
                    >
                      {cell.shortLabel} {calendarYear.slice(-2)}
                    </span>
                    <span
                      style={{
                        fontSize: '0.67rem',
                        fontWeight: 800,
                        color: hasOrders ? '#38bdf8' : '#475569',
                      }}
                    >
                      {cell.totalOrders.toLocaleString('en-IN')}
                    </span>
                  </div>
                  <div
                    style={{
                      fontSize: '0.69rem',
                      marginTop: '3px',
                      color: hasOrders ? '#46d369' : '#475569',
                      fontWeight: 700,
                      whiteSpace: 'nowrap',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                    }}
                  >
                    {hasOrders ? `₹${cell.inrCollected.toLocaleString('en-IN', { maximumFractionDigits: 0 })}` : 'No orders'}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Granular Filters Form */}
      <form
        onSubmit={handleSubmit}
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))',
          gap: '10px',
          alignItems: 'end',
        }}
      >
        <div>
          <label style={{ display: 'block', fontSize: '0.68rem', color: '#888', fontWeight: 700, marginBottom: '4px', textTransform: 'uppercase' }}>
            Exact Month
          </label>
          <input
            type="month"
            value={monthInput}
            onChange={(e) => {
              setMonthInput(e.target.value);
              if (e.target.value) {
                setStartInput('');
                setEndInput('');
              }
            }}
            style={{ width: '100%', background: '#000', border: '1px solid #333', color: '#fff', padding: '7px 10px', borderRadius: '7px', fontSize: '0.8rem' }}
          />
        </div>

        <div>
          <label style={{ display: 'block', fontSize: '0.68rem', color: '#888', fontWeight: 700, marginBottom: '4px', textTransform: 'uppercase' }}>
            From Date
          </label>
          <input
            type="date"
            value={startInput}
            onChange={(e) => {
              setStartInput(e.target.value);
              if (e.target.value) setMonthInput('');
            }}
            style={{ width: '100%', background: '#000', border: '1px solid #333', color: '#fff', padding: '7px 10px', borderRadius: '7px', fontSize: '0.8rem' }}
          />
        </div>

        <div>
          <label style={{ display: 'block', fontSize: '0.68rem', color: '#888', fontWeight: 700, marginBottom: '4px', textTransform: 'uppercase' }}>
            To Date
          </label>
          <input
            type="date"
            value={endInput}
            onChange={(e) => {
              setEndInput(e.target.value);
              if (e.target.value) setMonthInput('');
            }}
            style={{ width: '100%', background: '#000', border: '1px solid #333', color: '#fff', padding: '7px 10px', borderRadius: '7px', fontSize: '0.8rem' }}
          />
        </div>

        <div>
          <label style={{ display: 'block', fontSize: '0.68rem', color: '#888', fontWeight: 700, marginBottom: '4px', textTransform: 'uppercase' }}>
            Financial Year
          </label>
          <select
            value={fyInput}
            onChange={(e) => {
              setFyInput(e.target.value);
              if (e.target.value !== 'ALL') {
                setMonthInput('');
                setStartInput('');
                setEndInput('');
              }
            }}
            style={{ width: '100%', background: '#000', border: '1px solid #333', color: '#fff', padding: '8px 10px', borderRadius: '7px', fontSize: '0.8rem' }}
          >
            <option value="ALL">All FYs</option>
            {availableFys.map((f) => (
              <option key={f} value={f}>
                FY {f}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label style={{ display: 'block', fontSize: '0.68rem', color: '#888', fontWeight: 700, marginBottom: '4px', textTransform: 'uppercase' }}>
            Order Type
          </label>
          <select
            value={typeInput}
            onChange={(e) => setTypeInput(e.target.value)}
            style={{ width: '100%', background: '#000', border: '1px solid #333', color: '#fff', padding: '8px 10px', borderRadius: '7px', fontSize: '0.8rem' }}
          >
            <option value="ALL">All Types</option>
            <option value="SUBSCRIPTION">SUBSCRIPTION (incl. WP)</option>
            <option value="COURSE">COURSE</option>
            <option value="BUNDLE">BUNDLE</option>
            <option value="GIFT">GIFT</option>
          </select>
        </div>

        <div>
          <label style={{ display: 'block', fontSize: '0.68rem', color: '#888', fontWeight: 700, marginBottom: '4px', textTransform: 'uppercase' }}>
            Status
          </label>
          <select
            value={statusInput}
            onChange={(e) => setStatusInput(e.target.value)}
            style={{ width: '100%', background: '#000', border: '1px solid #333', color: '#fff', padding: '8px 10px', borderRadius: '7px', fontSize: '0.8rem' }}
          >
            <option value="ALL">All Statuses</option>
            <option value="PAID">PAID</option>
            <option value="REFUNDED">REFUNDED</option>
            <option value="PARTIAL_REFUND">PARTIAL_REFUND</option>
            <option value="CANCELLED">CANCELLED</option>
            <option value="PENDING">PENDING</option>
          </select>
        </div>

        <div>
          <label style={{ display: 'block', fontSize: '0.68rem', color: '#888', fontWeight: 700, marginBottom: '4px', textTransform: 'uppercase' }}>
            Method
          </label>
          <select
            value={methodInput}
            onChange={(e) => setMethodInput(e.target.value)}
            style={{ width: '100%', background: '#000', border: '1px solid #333', color: '#fff', padding: '8px 10px', borderRadius: '7px', fontSize: '0.8rem' }}
          >
            <option value="ALL">All Methods</option>
            {includeLegacyMethod && (
              <option value="LEGACY_WP">LEGACY_WP (WordPress)</option>
            )}
            <option value="RAZORPAY">RAZORPAY</option>
            <option value="RAZORPAY_MANDATE">RAZORPAY_MANDATE</option>
            <option value="ADMIN_SYSTEM">ADMIN_SYSTEM</option>
          </select>
        </div>

        <div>
          <label style={{ display: 'block', fontSize: '0.68rem', color: '#888', fontWeight: 700, marginBottom: '4px', textTransform: 'uppercase' }}>
            Search All Finance Fields
          </label>
          <input
            type="text"
            placeholder="Order, Invoice, Pay ID, Name, Email, State, GSTIN, SAC..."
            value={qInput}
            onChange={(e) => setQInput(e.target.value)}
            style={{ width: '100%', background: '#000', border: '1px solid #333', color: '#fff', padding: '7px 10px', borderRadius: '7px', fontSize: '0.8rem' }}
          />
        </div>

        <div style={{ display: 'flex', gap: '8px' }}>
          <button
            type="submit"
            disabled={isPending}
            style={{
              background: '#f26422',
              color: '#fff',
              border: 'none',
              padding: '8px 14px',
              borderRadius: '7px',
              fontWeight: 800,
              cursor: isPending ? 'wait' : 'pointer',
              opacity: isPending ? 0.75 : 1,
              fontSize: '0.8rem',
              whiteSpace: 'nowrap',
            }}
          >
            {isPending ? 'Loading...' : 'Apply Filters'}
          </button>
          {hasActiveFilter && (
            <button
              type="button"
              disabled={isPending}
              onClick={() => {
                setMonthInput('');
                setStartInput('');
                setEndInput('');
                setFyInput('ALL');
                setTypeInput('ALL');
                setStatusInput('ALL');
                setMethodInput('ALL');
                setQInput('');
                startTransition(() => {
                  router.push(basePath);
                });
              }}
              style={{
                background: '#1f2937',
                color: '#cbd5e1',
                border: '1px solid #374151',
                padding: '8px 12px',
                borderRadius: '7px',
                fontWeight: 700,
                cursor: 'pointer',
                fontSize: '0.78rem',
                whiteSpace: 'nowrap',
              }}
            >
              Reset
            </button>
          )}
        </div>
      </form>
    </div>
  );
}
