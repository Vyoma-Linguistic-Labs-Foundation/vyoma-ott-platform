import type { DetailedGeoResolution } from './geo-region';

let cachedGeo: DetailedGeoResolution | null = null;
let inFlightPromise: Promise<DetailedGeoResolution> | null = null;

const FALLBACK_GEO: DetailedGeoResolution = {
  country: 'IN',
  currency: 'INR',
  isAbroad: false,
  regionCode: null,
  regionName: null,
  city: null,
};

/** Fetches region/currency once per session from our own `/api/geo` endpoint (never 429s). */
export async function detectClientGeo(): Promise<DetailedGeoResolution> {
  if (cachedGeo) return cachedGeo;
  if (inFlightPromise) return inFlightPromise;

  inFlightPromise = fetch('/api/geo', { credentials: 'same-origin' })
    .then(async (res) => {
      if (!res.ok) return FALLBACK_GEO;
      const data = (await res.json()) as Partial<DetailedGeoResolution>;
      const country = typeof data.country === 'string' && data.country ? data.country.toUpperCase() : 'IN';
      const isAbroad = typeof data.isAbroad === 'boolean' ? data.isAbroad : country !== 'IN';
      const resolved: DetailedGeoResolution = {
        country,
        currency: isAbroad ? 'USD' : 'INR',
        isAbroad,
        regionCode: typeof data.regionCode === 'string' && data.regionCode ? data.regionCode : null,
        regionName: typeof data.regionName === 'string' && data.regionName ? data.regionName : null,
        city: typeof data.city === 'string' && data.city ? data.city : null,
      };
      cachedGeo = resolved;
      return resolved;
    })
    .catch(() => FALLBACK_GEO)
    .finally(() => {
      inFlightPromise = null;
    });

  return inFlightPromise;
}
