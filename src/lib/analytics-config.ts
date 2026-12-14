/** Analytics IDs from Admin → Tracking (SystemSetting), validated so nothing odd is injected into the page. */

export type AnalyticsConfig = { gtmId: string | null; ga4Id: string | null; linkerDomains: string[] };

export const ANALYTICS_KEYS = ['ANALYTICS_GTM_ID', 'ANALYTICS_GA4_ID', 'ANALYTICS_LINKER_DOMAINS'] as const;

export function cleanGtmId(v: string | undefined | null): string | null {
  const id = (v || '').trim().toUpperCase();
  return /^GTM-[A-Z0-9]{4,12}$/.test(id) ? id : null;
}

export function cleanGa4Id(v: string | undefined | null): string | null {
  const id = (v || '').trim().toUpperCase();
  return /^G-[A-Z0-9]{4,15}$/.test(id) ? id : null;
}

export function cleanDomains(v: string | undefined | null): string[] {
  return [...new Set((v || '').split(/[\s,]+/).map(d => d.trim().toLowerCase()).filter(d => /^([a-z0-9-]+\.)+[a-z]{2,}$/.test(d)))].slice(0, 10);
}

export function analyticsFromSettings(settings: Map<string, string>): AnalyticsConfig {
  return {
    gtmId: cleanGtmId(settings.get('ANALYTICS_GTM_ID')),
    ga4Id: cleanGa4Id(settings.get('ANALYTICS_GA4_ID')),
    linkerDomains: cleanDomains(settings.get('ANALYTICS_LINKER_DOMAINS')),
  };
}
