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

const fxRateCache = new Map<string, { rate: number; fetchedAt: number }>();
const CACHE_TTL_MS = 60 * 60 * 1000;

/**
 * Fetches live or date-historical FX rate -> INR via Frankfurter (ECB reference rates),
 * falling back safely to env / default rate so checkout never blocks on third-party network latency.
 */
export async function fetchFxRateToInr(
  currency: string,
  date?: Date
): Promise<{ rate: number; source: string }> {
  const cur = normalizeCurrencyCode(currency);
  if (cur === 'INR') return { rate: 1, source: 'DOMESTIC_INR' };

  const dateKey = date ? date.toISOString().slice(0, 10) : 'latest';
  const cacheKey = `${cur}_${dateKey}`;
  const cached = fxRateCache.get(cacheKey);
  if (cached && Date.now() - cached.fetchedAt < CACHE_TTL_MS) {
    return { rate: cached.rate, source: date ? 'HISTORICAL_FX_API' : 'LIVE_FX_API' };
  }

  try {
    const endpoint = date
      ? `https://api.frankfurter.app/${dateKey}?from=${encodeURIComponent(cur)}&to=INR`
      : `https://api.frankfurter.app/latest?from=${encodeURIComponent(cur)}&to=INR`;
    const res = await fetch(endpoint, { signal: AbortSignal.timeout(2500) });
    if (res.ok) {
      const json = (await res.json()) as { rates?: Record<string, number> };
      const apiRate = Number(json?.rates?.INR);
      if (Number.isFinite(apiRate) && apiRate > 0) {
        const rate = roundRate4(apiRate);
        fxRateCache.set(cacheKey, { rate, fetchedAt: Date.now() });
        return { rate, source: date ? 'HISTORICAL_FX_API' : 'LIVE_FX_API' };
      }
    }
  } catch {
    // Silent fallback below
  }

  return { rate: getFallbackExchangeRate(cur), source: 'FALLBACK_RATE' };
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

  const live = await fetchFxRateToInr(currency, input.date);
  return computeForexFromConversion({
    ...input,
    explicitRate: live.rate,
    fxSource: live.source,
  });
}
