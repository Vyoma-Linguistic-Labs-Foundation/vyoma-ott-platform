import { headers } from 'next/headers';
import { resolveDetailedGeoFromHeaders } from '@/lib/geo-region';
import { buildGeoUserFields } from '@/lib/invoice';

interface GeoEnrichableUser {
  id: string;
  country?: string | null;
  state?: string | null;
  stateCode?: string | null;
  city?: string | null;
}

/**
 * Fills blank user city/state/country fields from request CDN geo headers during checkout.
 * Never overwrites profile values already set by the user, and safely no-ops outside request scope (e.g. webhooks).
 */
export async function enrichUserLocationFromHeaders<T extends GeoEnrichableUser>(
  tx: { user: { update: (args: any) => Promise<any> } },
  user: T,
  billedCurrency: 'INR' | 'USD' | string
): Promise<T> {
  try {
    const hdrs = await headers();
    const geo = resolveDetailedGeoFromHeaders(hdrs);

    // Fallback to IP geolocation API when CDN geo headers are absent
    if (!geo.countryCode || !geo.city) {
      const forwarded = hdrs.get('x-forwarded-for')?.split(',')[0]?.trim();
      const clientIp = forwarded || hdrs.get('x-real-ip')?.trim();
      if (clientIp && clientIp !== '127.0.0.1' && clientIp !== '::1') {
        try {
          const controller = new AbortController();
          const timer = setTimeout(() => controller.abort(), 2000);
          const res = await fetch(`https://ipwho.is/${encodeURIComponent(clientIp)}`, {
            signal: controller.signal,
            headers: { Accept: 'application/json' },
          });
          clearTimeout(timer);
          if (res.ok) {
            const lookup = await res.json();
            if (lookup?.success !== false) {
              if (!geo.countryCode && lookup.country_code) geo.countryCode = String(lookup.country_code);
              if (!geo.regionName && lookup.region) geo.regionName = String(lookup.region);
              if (!geo.regionCode && lookup.region_code) geo.regionCode = String(lookup.region_code);
              if (!geo.city && lookup.city) geo.city = String(lookup.city);
            }
          }
        } catch {
          // Ignore timeout / network errors so checkout never blocks
        }
      }
    }
    const patch = buildGeoUserFields(geo, user, {
      allowAbroadCountryOverride: String(billedCurrency).toUpperCase() === 'USD',
    });
    if (Object.keys(patch).length > 0) {
      await tx.user.update({
        where: { id: user.id },
        data: patch,
      });
      return { ...user, ...patch };
    }
  } catch {
    // Non-request context (e.g. Razorpay webhook background handler)
  }
  return user;
}
