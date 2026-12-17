/** Pure geo/currency helpers shared between request proxy, `/api/geo`, and tests. */

export interface GeoResolution {
  country: string;
  currency: 'INR' | 'USD';
  isAbroad: boolean;
}

export interface DetailedGeoResolution extends GeoResolution {
  regionCode: string | null;
  regionName: string | null;
  city: string | null;
}

const UNKNOWN_GEO_CODES = new Set(['', 'XX', 'T1', 'UNKNOWN']);

function cleanGeoText(raw?: string | null): string | null {
  if (!raw) return null;
  let trimmed = raw.trim();
  if (!trimmed) return null;
  if (trimmed.includes('%')) {
    try {
      trimmed = decodeURIComponent(trimmed).trim();
    } catch {
      // Keep original string if malformed percent-encoding
    }
  }
  if (UNKNOWN_GEO_CODES.has(trimmed.toUpperCase())) return null;
  return trimmed;
}

export function resolveDetailedGeoFromHeaders(
  headers: Pick<Headers, 'get'>
): DetailedGeoResolution {
  const candidates = [
    headers.get('cloudfront-viewer-country'),
    headers.get('cf-ipcountry'),
    headers.get('x-vercel-ip-country'),
  ];

  let country = 'IN';
  for (const candidate of candidates) {
    const clean = (candidate || '').trim().toUpperCase();
    if (clean && !UNKNOWN_GEO_CODES.has(clean) && /^[A-Z]{2}$/.test(clean)) {
      country = clean;
      break;
    }
  }

  const regionCodeRaw =
    cleanGeoText(headers.get('cloudfront-viewer-country-region')) ||
    cleanGeoText(headers.get('cf-region-code')) ||
    cleanGeoText(headers.get('x-vercel-ip-country-region'));
  const regionCode = regionCodeRaw ? regionCodeRaw.toUpperCase() : null;

  const regionName =
    cleanGeoText(headers.get('cloudfront-viewer-country-region-name')) ||
    cleanGeoText(headers.get('cf-region'));

  const city =
    cleanGeoText(headers.get('cloudfront-viewer-city')) ||
    cleanGeoText(headers.get('cf-ipcity')) ||
    cleanGeoText(headers.get('x-vercel-ip-city'));

  const isAbroad = country !== 'IN';
  return {
    country,
    currency: isAbroad ? 'USD' : 'INR',
    isAbroad,
    regionCode,
    regionName,
    city,
  };
}

export function resolveGeoFromHeaders(headers: Pick<Headers, 'get'>): GeoResolution {
  const { country, currency, isAbroad } = resolveDetailedGeoFromHeaders(headers);
  return { country, currency, isAbroad };
}
