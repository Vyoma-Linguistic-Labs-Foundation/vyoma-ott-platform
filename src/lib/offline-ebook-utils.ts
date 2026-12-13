export interface FlipbookAssetEntry {
  path: string;
  upstreamUrl: string;
}

export interface FlipbookConfigSignals {
  totalPageCount: number;
  normalPaths: string[];
  thumbPaths: string[];
  largePaths: string[];
  extraAssetRefs: string[];
}

function unwrapMediaUrl(value?: string | null): string {
  let url = (value || '').trim();
  if (!url) return '';
  const match = url.match(/<iframe[^>]*\ssrc=["']([^"']+)["']/i);
  if (match) url = match[1];
  return url.replace(/\\"/g, '"').replace(/\\/g, '').replace(/[\r\n]+/g, '').trim();
}

export function getAllowedCdnHosts(requestHostname?: string): Set<string> {
  const hosts = new Set<string>([
    'digitalsanskrit.b-cdn.net',
    'd3a8qbwm8iliew.cloudfront.net',
  ]);
  if (requestHostname) hosts.add(requestHostname.toLowerCase());
  if (process.env.MEDIA_CDN_URL) {
    try {
      hosts.add(new URL(process.env.MEDIA_CDN_URL).hostname.toLowerCase());
    } catch {}
  }
  return hosts;
}

export function resolveFlipbookPackageRoot(entryUrl: string): string {
  const parsed = new URL(entryUrl);
  parsed.search = '';
  parsed.hash = '';
  if (/\/mobile\/index\.html?$/i.test(parsed.pathname)) {
    return new URL('../', parsed.toString()).toString();
  }
  if (/\/[^/]+\.[a-z0-9]+$/i.test(parsed.pathname)) {
    return new URL('.', parsed.toString()).toString();
  }
  if (!parsed.pathname.endsWith('/')) {
    parsed.pathname = `${parsed.pathname}/`;
  }
  return parsed.toString();
}

export function isUrlInsideFlipbookFolder(
  candidateUrl: string,
  episodeMediaValue: string | null | undefined
): boolean {
  const rawEntry = unwrapMediaUrl(episodeMediaValue);
  if (!rawEntry) return false;
  try {
    const candidate = new URL(candidateUrl);
    if (candidate.pathname.includes('..')) return false;
    const root = new URL(resolveFlipbookPackageRoot(rawEntry));
    const candidateClean = `${candidate.origin}${candidate.pathname}`.toLowerCase();
    const rootClean = `${root.origin}${root.pathname}`.toLowerCase();
    return candidate.origin.toLowerCase() === root.origin.toLowerCase() && candidateClean.startsWith(rootClean);
  } catch {
    return false;
  }
}

export function normalizeFlipbookPath(assetUrl: string, packageRoot: string): string | null {
  try {
    const target = new URL(assetUrl);
    target.search = '';
    target.hash = '';
    const root = new URL(packageRoot);
    if (target.origin.toLowerCase() !== root.origin.toLowerCase()) return null;
    if (!target.pathname.startsWith(root.pathname)) return null;
    const rel = decodeURIComponent(target.pathname.slice(root.pathname.length)).replace(/^\/+/, '');
    if (!rel || rel.includes('..')) return null;
    return rel;
  } catch {
    return null;
  }
}

function tryResolvePackageUrl(rawRef: string, baseUrl: string, packageRoot: string): string | null {
  const cleaned = rawRef.trim().replace(/^["']|["']$/g, '');
  if (
    !cleaned ||
    cleaned.startsWith('#') ||
    cleaned.startsWith('data:') ||
    cleaned.startsWith('blob:') ||
    cleaned.startsWith('javascript:') ||
    cleaned.startsWith('mailto:')
  ) {
    return null;
  }
  try {
    const resolved = new URL(cleaned, baseUrl);
    resolved.hash = '';
    resolved.search = '';
    if (!normalizeFlipbookPath(resolved.toString(), packageRoot)) return null;
    return resolved.toString();
  } catch {
    return null;
  }
}

export function discoverFlipbookHtmlRefs(htmlText: string, baseUrl: string, packageRoot: string): string[] {
  const found = new Set<string>();
  const attrRegex = /\b(?:src|href|data-src)\s*=\s*(?:"([^"]+)"|'([^']+)'|([^\s"'=<>`]+))/gi;
  let m: RegExpExecArray | null;
  while ((m = attrRegex.exec(htmlText)) !== null) {
    const raw = m[1] || m[2] || m[3] || '';
    const resolved = tryResolvePackageUrl(raw, baseUrl, packageRoot);
    if (resolved) found.add(resolved);
  }
  return Array.from(found);
}

export function discoverCssAssetRefs(cssText: string, cssUrl: string, packageRoot: string): string[] {
  const found = new Set<string>();
  const urlRegex = /url\(\s*(['"]?)([^'")]+)\1\s*\)/gi;
  let m: RegExpExecArray | null;
  while ((m = urlRegex.exec(cssText)) !== null) {
    const resolved = tryResolvePackageUrl(m[2] || '', cssUrl, packageRoot);
    if (resolved) found.add(resolved);
  }
  return Array.from(found);
}

export function parseFlipbookConfigSignals(text: string, baseUrl: string, packageRoot: string): FlipbookConfigSignals {
  let totalPageCount = 0;
  const pageMatch =
    text.match(/totalPageCount\s*[:=]\s*["']?(\d+)["']?/i) ||
    text.match(/pageCount\s*[:=]\s*["']?(\d+)["']?/i);
  if (pageMatch) {
    const parsed = parseInt(pageMatch[1], 10);
    if (Number.isFinite(parsed) && parsed > 0 && parsed <= 1500) {
      totalPageCount = parsed;
    }
  }

  const collectPathCandidate = (pattern: RegExp, fallback: string[]): string[] => {
    const out = new Set<string>();
    const match = text.match(pattern);
    if (match && match[1]) {
      const normalized = match[1].replace(/^\.\//, '').replace(/^\/+/, '').replace(/\/?$/, '/');
      if (normalized && !normalized.includes('..')) out.add(normalized);
    }
    fallback.forEach((p) => out.add(p));
    return Array.from(out);
  };

  const normalPaths = collectPathCandidate(/normalPath\s*[:=]\s*["']([^"']+)["']/i, ['files/mobile/', 'files/page/']);
  const thumbPaths = collectPathCandidate(/thumbPath\s*[:=]\s*["']([^"']+)["']/i, ['files/thumb/']);
  const largePaths = collectPathCandidate(/largePath\s*[:=]\s*["']([^"']+)["']/i, ['files/large/']);

  const extraAssetRefs = new Set<string>();
  const literalRegex = /["']((?:\.?\/)?(?:files|mobile|pages|assets|style|javascript)\/[^"'?#]+\.(?:jpg|jpeg|png|webp|gif|svg|css|js|mp3|json|woff2?|ttf|eot))["']/gi;
  let lm: RegExpExecArray | null;
  while ((lm = literalRegex.exec(text)) !== null) {
    // Flip PDF config.js asset strings are rooted at packageRoot, while ../ refs resolve from baseUrl
    const anchor = lm[1].startsWith('..') ? baseUrl : packageRoot;
    const resolved = tryResolvePackageUrl(lm[1], anchor, packageRoot);
    if (resolved) extraAssetRefs.add(resolved);
  }

  return {
    totalPageCount,
    normalPaths,
    thumbPaths,
    largePaths,
    extraAssetRefs: Array.from(extraAssetRefs),
  };
}
