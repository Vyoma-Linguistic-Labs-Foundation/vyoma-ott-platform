"use client";

export interface OfflineItemMeta {
  url: string;
  courseTitle: string;
  episodeTitle?: string;
  courseId?: string;
  episodeId?: string;
  thumbnailUrl?: string;
  mediaKind?: OfflineMediaKind;
  mimeType?: string;
  pageCount?: number;
  userId?: string;
  userEmail?: string;
  downloadedAt: number;
  expiresAt: number;
}

import {
  detectOfflineMediaKind,
  isNonDownloadableMedia,
  type OfflineMediaKind,
} from '@/lib/mediaTypes';
import {
  canonicalizeOfflineMediaKey,
  deduplicateOfflineMetaEntries,
  deriveReadableTitleFromUrl,
  isGenericOfflineTitle,
} from '@/lib/offline-title-heal';

export const CACHE_NAME = 'vyoma-offline-video-v1';
export const EBOOK_CACHE_NAME = 'vyoma-offline-ebook-v1';
const METADATA_KEY = 'vyoma_offline_downloads_index_v1';
const EXPIRY_DURATION_MS = 30 * 24 * 60 * 60 * 1000; // 30 Days in milliseconds (YouTube-style 1-month auto clear)

export function getOfflineEbookBaseUrl(episodeId: string, origin = ''): string {
  const prefix = origin ? origin.replace(/\/+$/, '') : '';
  return `${prefix}/offline-ebook/${encodeURIComponent(episodeId)}/`;
}

/**
 * Saves a download's cover image next to its offline files, so the Offline Library shows it with no
 * connection (it used to show a broken image). Stored under /offline-ebook/<episodeId>/, which the
 * service worker serves offline and which is removed with the download. Returns the URL to use, or
 * the original URL when the image could not be saved.
 */
export async function cacheOfflineCover(episodeId: string, thumbnailUrl?: string): Promise<string | undefined> {
  if (typeof window === 'undefined' || !('caches' in window) || !episodeId || !thumbnailUrl) return thumbnailUrl;
  try {
    const src = new URL(thumbnailUrl, window.location.origin);
    const sameOrigin = src.origin === window.location.origin;
    const res = await fetch(src.href, sameOrigin ? { credentials: 'same-origin' } : { mode: 'no-cors' });
    if (!res.ok && res.type !== 'opaque') return thumbnailUrl;
    const coverUrl = `${getOfflineEbookBaseUrl(episodeId, window.location.origin)}__cover`;
    const ebookCache = await caches.open(EBOOK_CACHE_NAME);
    await ebookCache.put(coverUrl, res);
    return coverUrl;
  } catch {
    return thumbnailUrl;
  }
}

async function deleteEbookPackageFromCache(url: string, episodeId?: string): Promise<void> {
  const ebookCache = await caches.open(EBOOK_CACHE_NAME);
  const ebookKeys = await ebookCache.keys();
  const basePrefix = episodeId
    ? `/offline-ebook/${encodeURIComponent(episodeId)}/`
    : url.includes('/offline-ebook/')
      ? url.slice(0, url.lastIndexOf('/') + 1)
      : '';
  if (!basePrefix) return;
  for (const k of ebookKeys) {
    if (k.url.includes(basePrefix)) {
      try {
        await ebookCache.delete(k);
      } catch {}
    }
  }
}

function getStoredMetadataMap(): Record<string, OfflineItemMeta> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = localStorage.getItem(METADATA_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch (e) {
    console.error('Failed to read offline metadata:', e);
    return {};
  }
}

function saveStoredMetadataMap(map: Record<string, OfflineItemMeta>): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(METADATA_KEY, JSON.stringify(map));
  } catch (e) {
    console.error('Failed to write offline metadata:', e);
  }
}

async function healGenericTitlesFromServer(items: OfflineItemMeta[]): Promise<boolean> {
  if (typeof window === 'undefined' || typeof navigator !== 'undefined' && !navigator.onLine) {
    return false;
  }

  const unhealed = items.filter((item) => isGenericOfflineTitle(item.courseTitle));
  if (unhealed.length === 0) return false;

  try {
    const qs = new URLSearchParams();
    for (const item of unhealed) {
      qs.append('url', item.url);
    }
    const res = await fetch(`/api/offline-resolve?${qs.toString()}`, {
      cache: 'no-store',
    });
    if (!res.ok) return false;
    const data = await res.json();
    const resolved = data?.resolved as Record<
      string,
      {
        courseId?: string;
        courseTitle?: string;
        episodeId?: string;
        episodeTitle?: string;
        thumbnailUrl?: string;
      }
    > | undefined;
    if (!resolved) return false;

    const origin = window.location.origin;
    let changed = false;

    for (const item of unhealed) {
      const canonical = canonicalizeOfflineMediaKey(item.url, origin);
      const match = resolved[item.url] || (canonical ? resolved[canonical] : undefined);
      if (match && match.courseTitle && !isGenericOfflineTitle(match.courseTitle)) {
        item.courseTitle = match.courseTitle;
        if (match.episodeTitle) item.episodeTitle = match.episodeTitle;
        if (match.courseId) item.courseId = match.courseId;
        if (match.episodeId) item.episodeId = match.episodeId;
        if (match.thumbnailUrl && !item.thumbnailUrl) item.thumbnailUrl = match.thumbnailUrl;
        changed = true;
      }
    }

    return changed;
  } catch {
    return false;
  }
}

/**
 * Checks cache storage and auto-clears any items older than 30 days,
 * deduplicates multi-key CacheStorage variants, and self-heals legacy
 * "Offline Video" titles with authentic Course & Episode metadata.
 */
export async function getOfflineDownloads(): Promise<OfflineItemMeta[]> {
  if (typeof window === 'undefined' || !('caches' in window)) return [];

  const origin = window.location.origin;
  const map = getStoredMetadataMap();
  const cache = await caches.open(CACHE_NAME);
  const keys = await cache.keys();
  const cachedUrls = new Set(keys.map(k => k.url));
  const cachedCanonicalUrls = new Set(
    keys.map(k => canonicalizeOfflineMediaKey(k.url, origin)).filter(Boolean)
  );
  const ebookCache = await caches.open(EBOOK_CACHE_NAME);
  const ebookKeys = await ebookCache.keys();
  const cachedEbookUrls = new Set(ebookKeys.map(k => k.url));
  const cachedEbookCanonicalUrls = new Set(
    ebookKeys.map(k => canonicalizeOfflineMediaKey(k.url, origin)).filter(Boolean)
  );

  const now = Date.now();
  const validItems: OfflineItemMeta[] = [];
  let updated = false;

  for (const url of Object.keys(map)) {
    const item = map[url];
    const isFlipbook = item.mediaKind === 'flipbook' || url.includes('/offline-ebook/');
    const canonical = canonicalizeOfflineMediaKey(url, origin);
    const hasCachedPayload =
      cachedUrls.has(url) ||
      cachedEbookUrls.has(url) ||
      (!!canonical && (cachedCanonicalUrls.has(canonical) || cachedEbookCanonicalUrls.has(canonical)));

    // Auto-clear if download is past 30-day expiration date, missing from cache, or is non-downloadable game/iframe
    if (now >= item.expiresAt || !hasCachedPayload || (!isFlipbook && isNonDownloadableMedia(url))) {
      try {
        await cache.delete(url);
        await deleteEbookPackageFromCache(url, item.episodeId);
      } catch (e) {}
      delete map[url];
      updated = true;
    } else {
      validItems.push(item);
    }
  }

  // Deduplicate existing entries so multi-key variants don't double-count
  const indexedCanonicals = new Set(
    validItems.map((i) => canonicalizeOfflineMediaKey(i.url, origin)).filter(Boolean)
  );

  // Sync genuinely unindexed CacheStorage items (skipping multi-key aliases of indexed items!)
  for (const req of keys) {
    if (isNonDownloadableMedia(req.url)) {
      try {
        await cache.delete(req);
      } catch (e) {}
      continue;
    }

    const reqCanonical = canonicalizeOfflineMediaKey(req.url, origin);
    if (!map[req.url] && (!reqCanonical || !indexedCanonicals.has(reqCanonical))) {
      const nowTs = Date.now();
      const detectedKind = detectOfflineMediaKind(req.url);
      const derivedTitle = deriveReadableTitleFromUrl(req.url);
      const fallbackTitle =
        derivedTitle || (detectedKind === 'pdf' ? 'Saved Sanskrit E-Book' : 'Saved Sanskrit Lesson');
      const meta: OfflineItemMeta = {
        url: req.url,
        courseTitle: fallbackTitle,
        mediaKind: detectedKind,
        downloadedAt: nowTs,
        expiresAt: nowTs + EXPIRY_DURATION_MS,
      };
      validItems.push(meta);
      if (reqCanonical) indexedCanonicals.add(reqCanonical);
      updated = true;
    }
  }

  let deduped = deduplicateOfflineMetaEntries(validItems, origin);
  if (deduped.length !== Object.keys(map).length) {
    updated = true;
  }

  const healedFromServer = await healGenericTitlesFromServer(deduped);
  if (healedFromServer) {
    deduped = deduplicateOfflineMetaEntries(deduped, origin);
    updated = true;
  }

  if (updated) {
    const nextMap: Record<string, OfflineItemMeta> = {};
    for (const item of deduped) {
      nextMap[item.url] = item;
    }
    saveStoredMetadataMap(nextMap);
  }

  // Sort newest downloads first
  return deduped;
}

/**
 * Saves item download metadata with a strict 30-day expiration date.
 */
export async function saveOfflineDownloadMeta(
  item: Omit<OfflineItemMeta, 'downloadedAt' | 'expiresAt'>
): Promise<OfflineItemMeta> {
  const nowTs = Date.now();
  const origin = typeof window !== 'undefined' ? window.location.origin : 'https://local.vyoma';
  const safeCourseTitle =
    item.courseTitle && !isGenericOfflineTitle(item.courseTitle)
      ? item.courseTitle.trim()
      : deriveReadableTitleFromUrl(item.url) || 'Saved Sanskrit Lesson';

  const meta: OfflineItemMeta = {
    ...item,
    courseTitle: safeCourseTitle,
    downloadedAt: nowTs,
    expiresAt: nowTs + EXPIRY_DURATION_MS,
  };

  const rawMap = getStoredMetadataMap();
  const targetCanonical = canonicalizeOfflineMediaKey(item.url, origin);
  for (const existingKey of Object.keys(rawMap)) {
    if (
      existingKey !== item.url &&
      targetCanonical &&
      canonicalizeOfflineMediaKey(existingKey, origin) === targetCanonical
    ) {
      delete rawMap[existingKey];
    }
  }
  rawMap[item.url] = meta;
  saveStoredMetadataMap(rawMap);
  return meta;
}

/**
 * Removes a download (and any canonical/encoded aliases) from both CacheStorage and localStorage index.
 */
export async function removeOfflineDownload(url: string): Promise<boolean> {
  if (typeof window === 'undefined' || !('caches' in window)) return false;

  try {
    const origin = window.location.origin;
    const targetCanonical = canonicalizeOfflineMediaKey(url, origin);
    const map = getStoredMetadataMap();
    const meta = map[url] || map[decodeURIComponent(url)];

    const cache = await caches.open(CACHE_NAME);
    const cacheKeys = await cache.keys();
    for (const req of cacheKeys) {
      if (
        req.url === url ||
        (targetCanonical && canonicalizeOfflineMediaKey(req.url, origin) === targetCanonical)
      ) {
        await cache.delete(req);
      }
    }
    await cache.delete(url);
    await cache.delete(decodeURIComponent(url));
    await cache.delete(encodeURI(decodeURIComponent(url)));
    await deleteEbookPackageFromCache(url, meta?.episodeId);

    for (const key of Object.keys(map)) {
      if (
        key === url ||
        key === decodeURIComponent(url) ||
        (targetCanonical && canonicalizeOfflineMediaKey(key, origin) === targetCanonical)
      ) {
        delete map[key];
      }
    }
    saveStoredMetadataMap(map);
    return true;
  } catch (e) {
    console.error('Failed to delete offline download:', e);
    return false;
  }
}

export async function findStoredOfflineByEpisodeId(episodeId?: string): Promise<OfflineItemMeta | null> {
  if (!episodeId || typeof window === 'undefined') return null;
  const items = await getOfflineDownloads();
  return items.find((item) => item.episodeId === episodeId) || null;
}

/**
 * Utility to calculate days remaining before auto-cleanup.
 */
export function getRemainingDays(expiresAt: number): number {
  const diffMs = expiresAt - Date.now();
  return Math.max(0, Math.ceil(diffMs / (1000 * 60 * 60 * 24)));
}
