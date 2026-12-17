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
