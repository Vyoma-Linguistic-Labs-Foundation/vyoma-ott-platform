import { isOwnMediaUrl, isSigningEnabled, signMediaUrl } from '@/lib/cloudfront-signing';
import { isEbookContent, isInteractiveGame, isPdfMediaUrl } from '@/lib/mediaTypes';
import {
  discoverCssAssetRefs,
  discoverFlipbookHtmlRefs,
  getAllowedCdnHosts,
  isUrlInsideFlipbookFolder,
  normalizeFlipbookPath,
  parseFlipbookConfigSignals,
  resolveFlipbookPackageRoot,
  type FlipbookAssetEntry,
  type FlipbookConfigSignals,
} from '@/lib/offline-ebook-utils';

export {
  discoverCssAssetRefs,
  discoverFlipbookHtmlRefs,
  getAllowedCdnHosts,
  isUrlInsideFlipbookFolder,
  normalizeFlipbookPath,
  parseFlipbookConfigSignals,
  resolveFlipbookPackageRoot,
  type FlipbookAssetEntry,
  type FlipbookConfigSignals,
};

export async function fetchSignedUpstream(
  url: string,
  method: 'GET' | 'HEAD' = 'GET'
): Promise<Response> {
  const signed = isSigningEnabled() && isOwnMediaUrl(url) ? signMediaUrl(url) : url;
  return fetch(signed, {
    method,
    headers: { 'User-Agent': 'Vyoma-Offline-Proxy/1.0', Accept: '*/*' },
  });
}

async function headExists(url: string): Promise<boolean> {
  try {
    const res = await fetchSignedUpstream(url, 'HEAD');
    return res.ok;
  } catch {
    return false;
  }
}

async function inferTotalPagesByProbe(
  packageRoot: string,
  patternFn: (page: number) => string
): Promise<number> {
  if (!(await headExists(`${packageRoot}${patternFn(1)}`))) return 0;
  let low = 1;
  let high = 2;
  while (high <= 1024 && (await headExists(`${packageRoot}${patternFn(high)}`))) {
    low = high;
    high *= 2;
  }
  let hi = Math.min(high - 1, 1500);
  while (low < hi) {
    const mid = Math.ceil((low + hi + 1) / 2);
    if (await headExists(`${packageRoot}${patternFn(mid)}`)) {
      low = mid;
    } else {
      hi = mid - 1;
    }
  }
  return low;
}

export async function buildFlipbookManifest(
  entryUrl: string,
  episodeId: string,
  contentType?: string | null,
  category?: string | null
): Promise<{
  episodeId: string;
  kind: 'flipbook';
  entryPath: string;
  swBasePath: string;
  totalPageCount: number;
  assets: FlipbookAssetEntry[];
  pagePaths: string[];
}> {
  if (
    isInteractiveGame(entryUrl, contentType, category) ||
    !isEbookContent(entryUrl, contentType, category) ||
    isPdfMediaUrl(entryUrl)
  ) {
    throw new Error('This resource is not an offline-downloadable HTML E-Book flipbook.');
  }

  const packageRoot = resolveFlipbookPackageRoot(entryUrl);
  const entryPath = normalizeFlipbookPath(entryUrl, packageRoot) || 'index.html';
  const entryRes = await fetchSignedUpstream(entryUrl, 'GET');
  if (!entryRes.ok) {
    throw new Error(`Unable to fetch E-Book entry (${entryRes.status}).`);
  }
  const entryHtml = await entryRes.text();

  const assetsMap = new Map<string, string>();
  const addAssetUrl = (fullUrl: string) => {
    const rel = normalizeFlipbookPath(fullUrl, packageRoot);
    if (!rel) return;
    if (!assetsMap.has(rel)) {
      assetsMap.set(rel, `${packageRoot}${rel}`);
    }
  };

  addAssetUrl(entryUrl);
  const htmlRefs = discoverFlipbookHtmlRefs(entryHtml, entryUrl, packageRoot);
  htmlRefs.forEach(addAssetUrl);

  const commonFiles = [
    'mobile/javascript/config.js',
    'mobile/javascript/book_config.js',
    'mobile/javascript/search_config.js',
    'javascript/config.js',
    'files/search/book_config.js',
    'files/search/textForPages.js',
    'files/shot.jpg',
  ];
  await Promise.all(
    commonFiles.map(async (rel) => {
      const full = `${packageRoot}${rel}`;
      if (!assetsMap.has(rel) && (await headExists(full))) {
        assetsMap.set(rel, full);
      }
    })
  );

  const signals = parseFlipbookConfigSignals(entryHtml, entryUrl, packageRoot);
  const inspectTargets = Array.from(assetsMap.entries()).filter(([rel]) => /\.(css|js)$/i.test(rel));

  const BATCH = 6;
  for (let i = 0; i < inspectTargets.length; i += BATCH) {
    const slice = inspectTargets.slice(i, i + BATCH);
    await Promise.all(
      slice.map(async ([rel, fullUrl]) => {
        try {
          const res = await fetchSignedUpstream(fullUrl, 'GET');
          if (!res.ok) return;
          const body = await res.text();
          if (rel.toLowerCase().endsWith('.css')) {
            discoverCssAssetRefs(body, fullUrl, packageRoot).forEach(addAssetUrl);
          } else if (/(?:config|main|book)/i.test(rel)) {
            const sub = parseFlipbookConfigSignals(body, fullUrl, packageRoot);
            if (sub.totalPageCount > signals.totalPageCount) {
              signals.totalPageCount = sub.totalPageCount;
            }
            sub.extraAssetRefs.forEach(addAssetUrl);
            sub.normalPaths.forEach((p) => {
              if (!signals.normalPaths.includes(p)) signals.normalPaths.push(p);
            });
            sub.thumbPaths.forEach((p) => {
              if (!signals.thumbPaths.includes(p)) signals.thumbPaths.push(p);
            });
            sub.largePaths.forEach((p) => {
              if (!signals.largePaths.includes(p)) signals.largePaths.push(p);
            });
          }
        } catch {}
      })
    );
  }

  const extensions = ['jpg', 'png', 'webp', 'jpeg'];
  const findWorkingPattern = async (prefixes: string[]): Promise<{ prefix: string; ext: string } | null> => {
    for (const prefix of prefixes) {
      for (const ext of extensions) {
        if (await headExists(`${packageRoot}${prefix}1.${ext}`)) {
          return { prefix, ext };
        }
      }
    }
    return null;
  };

  const [normalPattern, thumbPattern, largePattern] = await Promise.all([
    findWorkingPattern(signals.normalPaths),
    findWorkingPattern(signals.thumbPaths),
    findWorkingPattern(signals.largePaths),
  ]);

  const primaryPattern = normalPattern || largePattern || thumbPattern;
  if (primaryPattern && signals.totalPageCount === 0) {
    signals.totalPageCount = await inferTotalPagesByProbe(
      packageRoot,
      (n) => `${primaryPattern.prefix}${n}.${primaryPattern.ext}`
    );
  }

  const pagePaths: string[] = [];
  if (signals.totalPageCount > 0 && primaryPattern) {
    for (let p = 1; p <= signals.totalPageCount; p++) {
      const primaryRel = `${primaryPattern.prefix}${p}.${primaryPattern.ext}`;
      pagePaths.push(primaryRel);
      addAssetUrl(`${packageRoot}${primaryRel}`);
      if (thumbPattern && thumbPattern.prefix !== primaryPattern.prefix) {
        addAssetUrl(`${packageRoot}${thumbPattern.prefix}${p}.${thumbPattern.ext}`);
      }
      if (largePattern && signals.totalPageCount <= 40 && largePattern.prefix !== primaryPattern.prefix) {
        addAssetUrl(`${packageRoot}${largePattern.prefix}${p}.${largePattern.ext}`);
      }
    }
  }

  const assets: FlipbookAssetEntry[] = Array.from(assetsMap.entries()).map(([p, upstreamUrl]) => ({
    path: p,
    upstreamUrl,
  }));

  return {
    episodeId,
    kind: 'flipbook',
    entryPath,
    swBasePath: `/offline-ebook/${encodeURIComponent(episodeId)}/`,
    totalPageCount: signals.totalPageCount,
    assets,
    pagePaths,
  };
}
