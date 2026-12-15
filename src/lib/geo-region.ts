/** Pure geo/currency helpers shared between request proxy, `/api/geo`, and tests. */

export interface GeoResolution {
  country: string;
  currency: 'INR' | 'USD';
  isAbroad: boolean;
}

const UNKNOWN_GEO_CODES = new Set(['', 'XX', 'T1', 'UNKNOWN']);

export function resolveGeoFromHeaders(headers: Pick<Headers, 'get'>): GeoResolution {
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

  const isAbroad = country !== 'IN';
  return {
    country,
    currency: isAbroad ? 'USD' : 'INR',
    isAbroad,
  };
}
