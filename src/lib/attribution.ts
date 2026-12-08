/**
 * Sign-up source tracking (first-touch attribution).
 *
 * On a visitor's first page view, proxy.ts records where they came from in a cookie:
 * UTM parameters, the referring website and the landing page. The first visit wins; later
 * visits never overwrite it. When the visitor creates an account (email or Google sign-up),
 * these details are copied onto the User (signup* fields) and shown in Admin → Users.
 *
 * Same rules as Digital Sanskrit Guru (DSG 2.0):
 *   - utm_source present            → source = utm_source, medium = utm_medium
 *   - else another website referred → source = that website's host, medium = "referral"
 *   - else                          → source = "direct", medium = "none"
 *
 * This file has no server-only imports, so the proxy can use it.
 */

export const ATTRIBUTION_COOKIE = 'ds_attr';
export const ATTRIBUTION_MAX_AGE_SECONDS = 90 * 24 * 60 * 60; // 90 days

export interface SignupAttribution {
  source: string;
  medium: string;
  campaign: string;
  term: string;
  content: string;
  referrerHost: string;
  landingPath: string;
  firstSeenAt: string; // ISO date
}

const LIMITS = {
  source: 100,
  medium: 100,
  campaign: 150,
  term: 150,
  content: 150,
  referrerHost: 255,
  landingPath: 255,
} as const;

/** Trims, removes control characters and caps the length. */
function clean(value: unknown, maxLength: number): string {
  if (typeof value !== 'string') return '';
  // eslint-disable-next-line no-control-regex
  return value.replace(/[\u0000-\u001F\u007F]/g, '').trim().slice(0, maxLength);
}

/** "www.example.com" → "example.com" so www and bare domains count as the same site. */
function baseHost(host: string): string {
  return host.toLowerCase().replace(/^www\./, '');
}

/** True when the referrer is this site (including its subdomains, e.g. new.digitalsanskrit.com). */
function isSameSite(referrerHost: string, currentHost: string): boolean {
  const ref = baseHost(referrerHost);
  const cur = baseHost(currentHost);
  return ref === cur || ref.endsWith(`.${cur}`) || cur.endsWith(`.${ref}`);
}

/** Builds the first-touch record for a page request. */
export function buildAttribution(url: URL, referer: string | null): SignupAttribution {
  const params = url.searchParams;
  const utmSource = clean(params.get('utm_source'), LIMITS.source);
  const utmMedium = clean(params.get('utm_medium'), LIMITS.medium);

  let referrerHost = '';
  if (referer) {
    try {
      const host = new URL(referer).hostname;
      if (host && !isSameSite(host, url.hostname)) referrerHost = clean(host, LIMITS.referrerHost);
    } catch {
      referrerHost = '';
    }
  }

  let source = utmSource;
  let medium = utmMedium;
  if (!source) {
    if (referrerHost) {
      source = referrerHost;
      medium = 'referral';
    } else {
      source = 'direct';
      medium = 'none';
    }
  }

  return {
    source,
    medium,
    campaign: clean(params.get('utm_campaign'), LIMITS.campaign),
    term: clean(params.get('utm_term'), LIMITS.term),
    content: clean(params.get('utm_content'), LIMITS.content),
    referrerHost,
    landingPath: clean(url.pathname || '/', LIMITS.landingPath),
    firstSeenAt: new Date().toISOString(),
  };
}

export function encodeAttribution(a: SignupAttribution): string {
  return encodeURIComponent(JSON.stringify(a));
}

/**
 * Reads the cookie value back. The cookie is set by the server but can be edited by the
 * visitor, so every field is cleaned again and anything malformed is ignored.
 */
export function decodeAttribution(raw: string | undefined | null): SignupAttribution | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(decodeURIComponent(raw));
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;

    const source = clean(parsed.source, LIMITS.source);
    if (!source) return null;

    let firstSeenAt = '';
    const seen = new Date(typeof parsed.firstSeenAt === 'string' ? parsed.firstSeenAt : '');
    if (!Number.isNaN(seen.getTime()) && seen.getTime() <= Date.now() + 60_000) {
      firstSeenAt = seen.toISOString();
    }

    return {
      source,
      medium: clean(parsed.medium, LIMITS.medium),
      campaign: clean(parsed.campaign, LIMITS.campaign),
      term: clean(parsed.term, LIMITS.term),
      content: clean(parsed.content, LIMITS.content),
      referrerHost: clean(parsed.referrerHost, LIMITS.referrerHost),
      landingPath: clean(parsed.landingPath, LIMITS.landingPath),
      firstSeenAt,
    };
  } catch {
    return null;
  }
}

/** Fields to store on User at account creation. Empty object when nothing was recorded. */
export function attributionToUserData(a: SignupAttribution | null) {
  if (!a) return {};
  const orNull = (v: string) => (v ? v : null);
  return {
    signupSource: a.source,
    signupMedium: orNull(a.medium),
    signupCampaign: orNull(a.campaign),
    signupTerm: orNull(a.term),
    signupContent: orNull(a.content),
    signupReferrer: orNull(a.referrerHost),
    signupLandingPath: orNull(a.landingPath),
    signupFirstSeenAt: a.firstSeenAt ? new Date(a.firstSeenAt) : null,
  };
}
