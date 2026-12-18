import { headers } from 'next/headers';
import geoip from 'geoip-lite';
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

    // Fallback to open-source geoip-lite when CDN geo headers are absent
    if (!geo.countryCode || !geo.city) {
      const forwarded = hdrs.get('x-forwarded-for')?.split(',')[0]?.trim();
      const clientIp = forwarded || hdrs.get('x-real-ip')?.trim();
      if (clientIp && clientIp !== '127.0.0.1' && clientIp !== '::1') {
        const lookup = geoip.lookup(clientIp);
        if (lookup) {
          if (!geo.countryCode && lookup.country) geo.countryCode = lookup.country;
          if (!geo.regionCode && lookup.region) geo.regionCode = lookup.region;
          if (!geo.city && lookup.city) geo.city = lookup.city;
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
