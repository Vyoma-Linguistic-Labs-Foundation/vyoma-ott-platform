import Script from 'next/script';
import type { AnalyticsConfig } from '@/lib/analytics-config';

/**
 * Google Tag Manager and/or GA4, configured in Admin → Tracking. Renders nothing until an ID is set.
 * Consent Mode v2: analytics storage starts "denied" unless the visitor already accepted cookies;
 * the cookie banner updates it. Ads storage stays denied (no ad tracking).
 */
export default function AnalyticsTags({ config }: { config: AnalyticsConfig }) {
  const { gtmId, ga4Id, linkerDomains } = config;
  if (!gtmId && !ga4Id) return null;

  const gaConfig = JSON.stringify(linkerDomains.length ? { linker: { domains: linkerDomains } } : {});
  const bootstrap = `
window.dataLayer = window.dataLayer || [];
function gtag(){dataLayer.push(arguments);}
window.gtag = gtag;
var c = null; try { c = localStorage.getItem('cookieConsent'); } catch (e) {}
gtag('consent', 'default', {
  analytics_storage: c === 'accept' ? 'granted' : 'denied',
  ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied',
  wait_for_update: 500
});
${ga4Id ? `gtag('js', new Date()); gtag('config', '${ga4Id}', ${gaConfig});` : ''}
${gtmId ? `dataLayer.push({'gtm.start': new Date().getTime(), event: 'gtm.js'});` : ''}
`;

  return (
    <>
      <Script id="analytics-bootstrap" strategy="afterInteractive" dangerouslySetInnerHTML={{ __html: bootstrap }} />
      {ga4Id && <Script id="ga4" strategy="afterInteractive" src={`https://www.googletagmanager.com/gtag/js?id=${ga4Id}`} />}
      {gtmId && <Script id="gtm" strategy="afterInteractive" src={`https://www.googletagmanager.com/gtm.js?id=${gtmId}`} />}
    </>
  );
}
