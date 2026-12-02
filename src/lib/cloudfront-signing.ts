import { createSign } from 'crypto';

/**
 * CloudFront signed URLs and signed cookies for media on our own CDN.
 *
 * Prod CloudFront refuses anything outside /public/* and /u/* without a signature, so the app
 * signs media only for users who passed the access check:
 *   - single files (mp4/mp3/...): signed URL (canned policy) - works on any domain
 *   - HTML packages (flipbooks, Storyline games): the page loads hundreds of assets by relative
 *     path, which cannot carry a URL signature, so /media/[episodeId]/... sets signed cookies
 *     limited to the package folder and redirects there. Cookies only reach CloudFront when it is
 *     served from a subdomain of the site (MEDIA_COOKIE_DOMAIN, e.g. .digitalsanskrit.com).
 *
 * Environment:
 *   MEDIA_CDN_URL           https://media.example.org - media on this host is ours (signed when keys are set)
 *   CLOUDFRONT_KEY_PAIR_ID  public key ID in the distribution's trusted key group
 *   CLOUDFRONT_PRIVATE_KEY  matching RSA private key (PEM), from Secrets Manager
 *   MEDIA_COOKIE_DOMAIN     cookie domain shared by the site and MEDIA_CDN_URL
 * Without the key pair (dev: unsigned distribution) URLs are returned unchanged.
 */

const LIFETIME_S = 6 * 3600;   // a lesson plus a long break
const BUCKET_S = 3600;         // expiry rounded up to the hour, so a signature is reused for an hour

function cdnHost(): string | null {
  try {
    return process.env.MEDIA_CDN_URL ? new URL(process.env.MEDIA_CDN_URL).host.toLowerCase() : null;
  } catch {
    return null;
  }
}

function privateKey(): string | null {
  // Secrets pasted on one line keep literal "\n"; the stack's placeholder value is not a key
  const key = process.env.CLOUDFRONT_PRIVATE_KEY?.trim().replace(/\\n/g, '\n');
  return key && key.startsWith('-----BEGIN') ? key : null;
}

export function isSigningEnabled(): boolean {
  return Boolean(cdnHost() && process.env.CLOUDFRONT_KEY_PAIR_ID && privateKey());
}

/** True when the URL points at our media CDN (MEDIA_CDN_URL). */
export function isOwnMediaUrl(url: string): boolean {
  const host = cdnHost();
  if (!host) return false;
  try {
    return new URL(url).host.toLowerCase() === host;
  } catch {
    return false;
  }
}

/** Paths the distribution serves without a signature. */
function isPublicPath(pathname: string): boolean {
  return pathname.startsWith('/public/') || pathname.startsWith('/u/');
}

// CloudFront's URL-safe base64: + -> -, = -> _, / -> ~
function cfBase64(value: string | Buffer): string {
  return Buffer.from(value).toString('base64').replace(/\+/g, '-').replace(/=/g, '_').replace(/\//g, '~');
}

function sign(policy: string): string {
  const signer = createSign('RSA-SHA1');
  signer.update(policy);
  return cfBase64(signer.sign(privateKey()!));
}

function expiry(now = Date.now()): number {
  return Math.ceil((now / 1000 + LIFETIME_S) / BUCKET_S) * BUCKET_S;
}

// Same URL + same expiry => same signature: cache it so a busy page does not re-sign per request
const urlCache = new Map<string, string>();

/**
 * Signed URL for a single media file on our CDN. Other URLs (YouTube, legacy hosts, public/
 * paths) and everything when signing is off are returned unchanged.
 */
export function signMediaUrl(url: string | null | undefined): string {
  if (!url || !isSigningEnabled() || !isOwnMediaUrl(url)) return url || '';
  const parsed = new URL(url);
  if (isPublicPath(parsed.pathname) || parsed.searchParams.has('Signature')) return url;

  const expires = expiry();
  const key = `${expires}|${url}`;
  const cached = urlCache.get(key);
  if (cached) return cached;

  const policy = JSON.stringify({ Statement: [{ Resource: url, Condition: { DateLessThan: { 'AWS:EpochTime': expires } } }] });
  parsed.searchParams.set('Expires', String(expires));
  parsed.searchParams.set('Signature', sign(policy));
  parsed.searchParams.set('Key-Pair-Id', process.env.CLOUDFRONT_KEY_PAIR_ID!);
  const signed = parsed.toString();

  if (urlCache.size > 20000) urlCache.clear();
  urlCache.set(key, signed);
  return signed;
}

export interface SignedCookie {
  name: string;
  value: string;
  options: { domain?: string; path: string; expires: Date; httpOnly: true; secure: true; sameSite: 'lax' };
}

/**
 * Signed cookies (custom policy) allowing everything under the folder of `url`, scoped by cookie
 * Path to that folder so cookies for different packages do not overwrite each other.
 */
export function signedFolderCookies(url: string): SignedCookie[] {
  const parsed = new URL(url);
  const folder = parsed.pathname.slice(0, parsed.pathname.lastIndexOf('/') + 1) || '/';
  const expires = expiry();
  const policy = JSON.stringify({
    Statement: [{ Resource: `${parsed.protocol}//${parsed.host}${folder}*`, Condition: { DateLessThan: { 'AWS:EpochTime': expires } } }],
  });
  const options = {
    domain: process.env.MEDIA_COOKIE_DOMAIN || undefined,
    path: folder,
    expires: new Date(expires * 1000),
    httpOnly: true as const,
    secure: true as const,
    sameSite: 'lax' as const,
  };
  return [
    { name: 'CloudFront-Policy', value: cfBase64(policy), options },
    { name: 'CloudFront-Signature', value: sign(policy), options },
    { name: 'CloudFront-Key-Pair-Id', value: process.env.CLOUDFRONT_KEY_PAIR_ID!, options },
  ];
}

/** The playable URL inside an Episode.videoUrl value (which may be <iframe ...> HTML). */
export function extractMediaUrl(value: string | null | undefined): string {
  let url = (value || '').trim();
  const match = url.match(/<iframe[^>]*\ssrc=["']([^"']+)["']/i);
  if (match) url = match[1];
  return url.replace(/\\"/g, '"').replace(/\\/g, '').replace(/[\r\n]+/g, '').trim();
}

function isHtmlPackage(url: string): boolean {
  try {
    return /\.html?$/i.test(new URL(url).pathname);
  } catch {
    return false;
  }
}

/**
 * What the browser should load for an episode the user may play:
 *   - HTML package on our CDN -> same-origin /media/<episodeId>/<path> (sets cookies, redirects)
 *   - single file on our CDN  -> signed URL
 *   - anything else           -> unchanged
 * Only call this after the access check passed.
 */
export function playableMediaUrl(episodeId: string, value: string | null | undefined): string {
  if (!value || !isSigningEnabled()) return value || '';
  const url = extractMediaUrl(value);
  if (!isOwnMediaUrl(url)) return value;
  const parsed = new URL(url);
  if (isPublicPath(parsed.pathname)) return value;
  // Keep the original path in the gate URL: the player picks iframe vs <video> from it
  if (isHtmlPackage(url)) return `/media/${encodeURIComponent(episodeId)}${parsed.pathname}${parsed.search}`;
  return signMediaUrl(url);
}
