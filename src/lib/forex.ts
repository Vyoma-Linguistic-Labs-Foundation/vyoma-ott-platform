export function roundInr2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function roundRate4(value: number): number {
  return Math.round((value + Number.EPSILON) * 10000) / 10000;
}

export function normalizeCurrencyCode(raw?: string | null): string {
  const clean = (raw || 'INR').trim().toUpperCase();
  return clean || 'INR';
}

export function normalizeCountryCode(raw?: string | null): string {
  const clean = (raw || 'IN').trim().toUpperCase();
  if (!clean || clean === 'INDIA') return 'IN';
  return clean;
}

export function isOverseasCountry(country?: string | null): boolean {
  return normalizeCountryCode(country) !== 'IN';
}

export function resolveTaxCountryLabel(country?: string | null): string {
  const normalized = normalizeCountryCode(country);
  if (normalized === 'IN') {
    return 'India (GST 18%)';
  }
  return `${normalized} (Export Zero-Rated 0% GST)`;
}

const DEFAULT_FALLBACK_RATES: Record<string, number> = {
  INR: 1,
  USD: 85.0,
  EUR: 92.0,
  GBP: 108.0,
  SGD: 63.5,
  AUD: 55.5,
  CAD: 61.0,
  AED: 23.15,
};

export function getFallbackExchangeRate(currency: string): number {
  const cur = normalizeCurrencyCode(currency);
  if (cur === 'INR') return 1;
  const envKey = `FX_RATE_${cur}_INR`;
  const envVal = typeof process !== 'undefined' && process.env ? Number(process.env[envKey]) : NaN;
  if (Number.isFinite(envVal) && envVal > 0) {
    return roundRate4(envVal);
  }
  return DEFAULT_FALLBACK_RATES[cur] ?? 85.0;
}

export function computeForexFromConversion(input: {
  currency?: string | null;
  majorAmount: number;
  baseAmountSubunits?: number | null;
  baseCurrency?: string | null;
  explicitRate?: number | null;
  explicitInrAmount?: number | null;
  country?: string | null;
  fxSource?: string | null;
}): {
  currency: string;
  amountForeign: number;
  exchangeRate: number;
  inrAmount: number;
  fxSource: string;
  customerCountry: string;
  taxCountry: string;
  isOverseasZeroRated: boolean;
} {
  const currency = normalizeCurrencyCode(input.currency);
  const customerCountry = normalizeCountryCode(input.country);
  const isOverseasZeroRated = customerCountry !== 'IN';
  const taxCountry = resolveTaxCountryLabel(customerCountry);
  const paid = Math.max(0, roundInr2(Number(input.majorAmount) || 0));

  if (currency === 'INR') {
    return {
      currency: 'INR',
      amountForeign: 0,
      exchangeRate: 1,
      inrAmount: paid,
      fxSource: input.fxSource || 'DOMESTIC_INR',
      customerCountry,
      taxCountry,
      isOverseasZeroRated,
    };
  }

  // 1. Razorpay merchant conversion (`base_amount` in paise + `base_currency === 'INR'`)
  if (
    normalizeCurrencyCode(input.baseCurrency) === 'INR' &&
    typeof input.baseAmountSubunits === 'number' &&
    input.baseAmountSubunits > 0 &&
    paid > 0
  ) {
    const inrAmount = roundInr2(input.baseAmountSubunits / 100);
    const exchangeRate = roundRate4(inrAmount / paid);
    return {
      currency,
      amountForeign: paid,
      exchangeRate,
      inrAmount,
      fxSource: input.fxSource || 'RAZORPAY_BASE_AMOUNT',
      customerCountry,
      taxCountry,
      isOverseasZeroRated,
    };
  }

  // 2. Stored or explicitly passed FX rate
  if (typeof input.explicitRate === 'number' && input.explicitRate > 0) {
    const rate = roundRate4(input.explicitRate);
    const inrAmount =
      typeof input.explicitInrAmount === 'number' && input.explicitInrAmount > 0
        ? roundInr2(input.explicitInrAmount)
        : roundInr2(paid * rate);
    return {
      currency,
      amountForeign: paid,
      exchangeRate: rate,
      inrAmount,
      fxSource: input.fxSource || 'RECORDED_FX',
      customerCountry,
      taxCountry,
      isOverseasZeroRated,
    };
  }

  const fallback = getFallbackExchangeRate(currency);
  return {
    currency,
    amountForeign: paid,
    exchangeRate: fallback,
    inrAmount: roundInr2(paid * fallback),
    fxSource: input.fxSource || 'FALLBACK_RATE',
    customerCountry,
    taxCountry,
    isOverseasZeroRated,
  };
}

const fxRateCache = new Map<string, { rate: number; source: string; fetchedAt: number }>();
const FX_CACHE_TTL_MS = 24 * 60 * 60 * 1000;

export type FxRateMode = 'auto' | 'daily' | 'monthly';

function toUtcDateKey(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function clampToTodayDateKey(date: Date): { dateKey: string; isFuture: boolean } {
  const todayKey = toUtcDateKey(new Date());
  const targetKey = toUtcDateKey(date);
  if (targetKey > todayKey) {
    return { dateKey: todayKey, isFuture: true };
  }
  return { dateKey: targetKey, isFuture: false };
}

function getMonthBounds(date: Date): { yearMonth: string; start: string; end: string } {
  const { dateKey } = clampToTodayDateKey(date);
  const yearMonth = dateKey.slice(0, 7);
  const [y, m] = yearMonth.split('-').map(Number);
  const lastDay = new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
  const todayKey = toUtcDateKey(new Date());
  const start = `${yearMonth}-01`;
  const end = lastDay > todayKey ? todayKey : lastDay;
  return { yearMonth, start, end: end < start ? start : end };
}

/**
 * Fetches the monthly average FX rate -> INR (e.g. "2026-08") via Frankfurter ECB time-series.
 */
export async function fetchMonthlyFxRateToInr(
  currency: string,
  date: Date = new Date()
): Promise<{ rate: number; source: string }> {
  const cur = normalizeCurrencyCode(currency);
  if (cur === 'INR') return { rate: 1, source: 'DOMESTIC_INR' };

  const { yearMonth, start, end } = getMonthBounds(date);
  const cacheKey = `${cur}_MONTH_${yearMonth}`;
  const cached = fxRateCache.get(cacheKey);
  if (cached && Date.now() - cached.fetchedAt < FX_CACHE_TTL_MS) {
    return { rate: cached.rate, source: cached.source };
  }

  try {
    const endpoint =
      start === end
        ? `https://api.frankfurter.app/${start}?from=${encodeURIComponent(cur)}&to=INR`
        : `https://api.frankfurter.app/${start}..${end}?from=${encodeURIComponent(cur)}&to=INR`;
    const res = await fetch(endpoint, { signal: AbortSignal.timeout(3000) });
    if (res.ok) {
      const json = (await res.json()) as {
        rates?: Record<string, number | Record<string, number>>;
      };
      const ratesObj = json?.rates;
      if (ratesObj) {
        let sum = 0;
        let count = 0;
        if (typeof ratesObj.INR === 'number') {
          sum = ratesObj.INR;
          count = 1;
        } else {
          for (const dayRates of Object.values(ratesObj)) {
            if (dayRates && typeof dayRates === 'object' && typeof dayRates.INR === 'number' && dayRates.INR > 0) {
              sum += dayRates.INR;
              count += 1;
            }
          }
        }
        if (count > 0 && sum > 0) {
          const rate = roundRate4(sum / count);
          const source = `MONTHLY_FX_AVG (${yearMonth})`;
          fxRateCache.set(cacheKey, { rate, source, fetchedAt: Date.now() });
          return { rate, source };
        }
      }
    }
  } catch {
    // Silent fallback below
  }

  return { rate: getFallbackExchangeRate(cur), source: 'FALLBACK_RATE' };
}

/**
 * Fetches live, daily historical, or monthly-average FX rate -> INR via Frankfurter (ECB reference rates).
 * Automatically falls back from daily date lookup -> monthly average -> live latest -> env/default rate.
 */
export async function fetchFxRateToInr(
  currency: string,
  date?: Date,
  mode: 'daily' | 'monthly' = 'daily'
): Promise<{ rate: number; source: string }> {
  const cur = normalizeCurrencyCode(currency);
  if (cur === 'INR') return { rate: 1, source: 'DOMESTIC_INR' };

  if (mode === 'monthly') {
    return fetchMonthlyFxRateToInr(cur, date || new Date());
  }

  const clamped = date ? clampToTodayDateKey(date) : null;
  const dateKey = clamped && !clamped.isFuture ? clamped.dateKey : 'latest';
  const cacheKey = `${cur}_DAY_${dateKey}`;
  const cached = fxRateCache.get(cacheKey);
  if (cached && Date.now() - cached.fetchedAt < FX_CACHE_TTL_MS) {
    return { rate: cached.rate, source: cached.source };
  }

  try {
    const endpoint =
      dateKey !== 'latest'
        ? `https://api.frankfurter.app/${dateKey}?from=${encodeURIComponent(cur)}&to=INR`
        : `https://api.frankfurter.app/latest?from=${encodeURIComponent(cur)}&to=INR`;
    const res = await fetch(endpoint, { signal: AbortSignal.timeout(2500) });
    if (res.ok) {
      const json = (await res.json()) as { rates?: Record<string, number> };
      const apiRate = Number(json?.rates?.INR);
      if (Number.isFinite(apiRate) && apiRate > 0) {
        const rate = roundRate4(apiRate);
        const source = dateKey !== 'latest' ? 'DAILY_FX_API' : 'LIVE_FX_API';
        fxRateCache.set(cacheKey, { rate, source, fetchedAt: Date.now() });
        return { rate, source };
      }
    }
  } catch {
    // Silent fallback to monthly/latest below
  }

  if (date) {
    const monthly = await fetchMonthlyFxRateToInr(cur, date);
    if (monthly.source !== 'FALLBACK_RATE') {
      fxRateCache.set(cacheKey, { rate: monthly.rate, source: monthly.source, fetchedAt: Date.now() });
      return monthly;
    }
  }

  return { rate: getFallbackExchangeRate(cur), source: 'FALLBACK_RATE' };
}

export function getCachedFxRate(currency: string, date?: Date, mode: 'daily' | 'monthly' = 'daily') {
  const cur = normalizeCurrencyCode(currency);
  if (cur === 'INR') return { rate: 1, source: 'DOMESTIC_INR' };
  if (mode === 'monthly') {
    const { yearMonth } = getMonthBounds(date || new Date());
    const hit = fxRateCache.get(`${cur}_MONTH_${yearMonth}`);
    return hit && Date.now() - hit.fetchedAt < FX_CACHE_TTL_MS
      ? { rate: hit.rate, source: hit.source }
      : null;
  }
  const clamped = date ? clampToTodayDateKey(date) : null;
  const dateKey = clamped && !clamped.isFuture ? clamped.dateKey : 'latest';
  const hit = fxRateCache.get(`${cur}_DAY_${dateKey}`);
  return hit && Date.now() - hit.fetchedAt < FX_CACHE_TTL_MS
    ? { rate: hit.rate, source: hit.source }
    : null;
}

/**
 * Pre-warms and resolves historical daily or monthly FX rates across a batch of foreign orders
 * in deduplicated parallel requests so Forex & Master Sales reports reflect automatic day/month rates.
 */
export async function resolveBatchFxRatesForOrders<
  T extends { currency: string; createdAt: Date | string; fxSource?: string; exchangeRateApplied?: number }
>(
  orders: T[],
  mode: FxRateMode = 'auto'
): Promise<Map<string, { rate: number; source: string }>> {
  const lookupMode: 'daily' | 'monthly' = mode === 'monthly' ? 'monthly' : 'daily';
  const uniqueTasks = new Map<string, { currency: string; date: Date }>();

  for (const o of orders) {
    const cur = normalizeCurrencyCode(o.currency);
    if (cur === 'INR') continue;

    // In 'auto' mode, keep valid gateway settlement or already-recorded API rates;
    // automatically fetch for missing or FALLBACK_RATE entries.
    if (
      mode === 'auto' &&
      o.fxSource &&
      o.fxSource !== 'FALLBACK_RATE' &&
      o.fxSource !== 'RECORDED_FX' &&
      typeof o.exchangeRateApplied === 'number' &&
      o.exchangeRateApplied > 0
    ) {
      continue;
    }
    if (mode === 'daily' && o.fxSource === 'RAZORPAY_BASE_AMOUNT') {
      continue;
    }

    const dt = new Date(o.createdAt);
    const key =
      lookupMode === 'monthly'
        ? `${cur}_MONTH_${getMonthBounds(dt).yearMonth}`
        : `${cur}_DAY_${clampToTodayDateKey(dt).dateKey}`;
    if (!uniqueTasks.has(key) && !getCachedFxRate(cur, dt, lookupMode)) {
      uniqueTasks.set(key, { currency: cur, date: dt });
    }
  }

  const entries = [...uniqueTasks.entries()];
  const CONCURRENCY = 6;
  for (let i = 0; i < entries.length; i += CONCURRENCY) {
    const batch = entries.slice(i, i + CONCURRENCY);
    await Promise.all(
      batch.map(async ([, task]) => {
        await fetchFxRateToInr(task.currency, task.date, lookupMode);
      })
    );
  }

  const resolved = new Map<string, { rate: number; source: string }>();
  for (const o of orders) {
    const cur = normalizeCurrencyCode(o.currency);
    if (cur === 'INR') continue;
    const dt = new Date(o.createdAt);
    const cached = getCachedFxRate(cur, dt, lookupMode);
    if (cached && cached.source !== 'FALLBACK_RATE') {
      const key =
        lookupMode === 'monthly'
          ? `${cur}_MONTH_${getMonthBounds(dt).yearMonth}`
          : `${cur}_DAY_${clampToTodayDateKey(dt).dateKey}`;
      resolved.set(key, cached);
    }
  }
  return resolved;
}

export function buildFxLookupKey(currency: string, date: Date | string, mode: 'daily' | 'monthly'): string {
  const cur = normalizeCurrencyCode(currency);
  const dt = new Date(date);
  return mode === 'monthly'
    ? `${cur}_MONTH_${getMonthBounds(dt).yearMonth}`
    : `${cur}_DAY_${clampToTodayDateKey(dt).dateKey}`;
}

/**
 * Resolves exact FX conversion snapshot at purchase or webhook verification time.
 */
export async function resolvePurchaseForex(input: {
  currency?: string | null;
  majorAmount: number;
  baseAmountSubunits?: number | null;
  baseCurrency?: string | null;
  country?: string | null;
  date?: Date;
}) {
  const currency = normalizeCurrencyCode(input.currency);
  if (
    currency !== 'INR' &&
    normalizeCurrencyCode(input.baseCurrency) === 'INR' &&
    typeof input.baseAmountSubunits === 'number' &&
    input.baseAmountSubunits > 0 &&
    input.majorAmount > 0
  ) {
    return computeForexFromConversion(input);
  }

  const live = await fetchFxRateToInr(currency, input.date, 'daily');
  return computeForexFromConversion({
    ...input,
    explicitRate: live.rate,
    fxSource: live.source,
  });
}
