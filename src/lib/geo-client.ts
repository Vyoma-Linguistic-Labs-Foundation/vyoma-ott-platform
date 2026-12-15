import type { GeoResolution } from './geo-region';

let cachedGeo: GeoResolution | null = null;
let inFlightPromise: Promise<GeoResolution> | null = null;

const FALLBACK_GEO: GeoResolution = {
  country: 'IN',
  currency: 'INR',
  isAbroad: false,
};

/** Fetches region/currency once per session from our own `/api/geo` endpoint (never 429s). */
export async function detectClientGeo(): Promise<GeoResolution> {
  if (cachedGeo) return cachedGeo;
  if (inFlightPromise) return inFlightPromise;

  inFlightPromise = fetch('/api/geo', { credentials: 'same-origin' })
    .then(async (res) => {
      if (!res.ok) return FALLBACK_GEO;
      const data = (await res.json()) as Partial<GeoResolution>;
      const country = typeof data.country === 'string' && data.country ? data.country.toUpperCase() : 'IN';
      const isAbroad = typeof data.isAbroad === 'boolean' ? data.isAbroad : country !== 'IN';
      const resolved: GeoResolution = {
        country,
        currency: isAbroad ? 'USD' : 'INR',
        isAbroad,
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
