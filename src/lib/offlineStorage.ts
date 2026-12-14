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

/**
 * Checks cache storage and auto-clears any items older than 30 days.
 * Returns array of remaining valid offline items.
 */
export async function getOfflineDownloads(): Promise<OfflineItemMeta[]> {
  if (typeof window === 'undefined' || !('caches' in window)) return [];

  const map = getStoredMetadataMap();
  const cache = await caches.open(CACHE_NAME);
  const keys = await cache.keys();
  const cachedUrls = new Set(keys.map(k => k.url));
  const ebookCache = await caches.open(EBOOK_CACHE_NAME);
  const ebookKeys = await ebookCache.keys();
  const cachedEbookUrls = new Set(ebookKeys.map(k => k.url));

  const now = Date.now();
  const validItems: OfflineItemMeta[] = [];
  let updated = false;

  for (const url of Object.keys(map)) {
    const item = map[url];
    const isFlipbook = item.mediaKind === 'flipbook' || url.includes('/offline-ebook/');
    const hasCachedPayload = cachedUrls.has(url) || cachedEbookUrls.has(url);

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

  // Also check if cache has items missing in metadata (sync metadata)
  for (const req of keys) {
    if (isNonDownloadableMedia(req.url)) {
      try {
        await cache.delete(req);
      } catch (e) {}
      continue;
    }

    if (!map[req.url]) {
      const nowTs = Date.now();
      const detectedKind = detectOfflineMediaKind(req.url);
      const meta: OfflineItemMeta = {
        url: req.url,
        courseTitle: detectedKind === 'pdf' ? 'Offline E-Book' : 'Offline Lesson',
        mediaKind: detectedKind,
        downloadedAt: nowTs,
        expiresAt: nowTs + EXPIRY_DURATION_MS,
      };
      map[req.url] = meta;
      validItems.push(meta);
      updated = true;
    }
  }

  if (updated) {
    saveStoredMetadataMap(map);
  }

  // Sort newest downloads first
  return validItems.sort((a, b) => b.downloadedAt - a.downloadedAt);
}

/**
 * Saves item download metadata with a strict 30-day expiration date.
 */
export async function saveOfflineDownloadMeta(
  item: Omit<OfflineItemMeta, 'downloadedAt' | 'expiresAt'>
): Promise<OfflineItemMeta> {
  const nowTs = Date.now();
  const safeCourseTitle = (item.courseTitle && item.courseTitle !== 'null' && item.courseTitle !== 'undefined')
    ? item.courseTitle
    : 'Vyoma Sanskrit Course';

  const meta: OfflineItemMeta = {
    ...item,
    courseTitle: safeCourseTitle,
    downloadedAt: nowTs,
    expiresAt: nowTs + EXPIRY_DURATION_MS,
  };

  const map = getStoredMetadataMap();
  map[item.url] = meta;
  saveStoredMetadataMap(map);
  return meta;
}

/**
 * Removes a download from both CacheStorage and localStorage index.
 */
export async function removeOfflineDownload(url: string): Promise<boolean> {
  if (typeof window === 'undefined' || !('caches' in window)) return false;

  try {
    const map = getStoredMetadataMap();
    const meta = map[url] || map[decodeURIComponent(url)];

    const cache = await caches.open(CACHE_NAME);
    await cache.delete(url);
    await cache.delete(decodeURIComponent(url));
    await cache.delete(encodeURI(decodeURIComponent(url)));
    await deleteEbookPackageFromCache(url, meta?.episodeId);

    if (map[url]) {
      delete map[url];
    }
    if (map[decodeURIComponent(url)]) {
      delete map[decodeURIComponent(url)];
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
