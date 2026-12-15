export interface OfflineMetaLike {
  url: string;
  courseTitle: string;
  episodeTitle?: string;
  courseId?: string;
  episodeId?: string;
  thumbnailUrl?: string;
  mediaKind?: string;
  mimeType?: string;
  pageCount?: number;
  userId?: string;
  userEmail?: string;
  downloadedAt: number;
  expiresAt: number;
}

const GENERIC_OFFLINE_TITLES = new Set([
  '',
  'null',
  'undefined',
  'offline video',
  'offline lesson',
  'offline e-book',
  'offline ebook',
  'offline sanskrit lesson',
  'vyoma sanskrit course',
]);

const CF_SIGNATURE_PARAMS = new Set(['expires', 'signature', 'key-pair-id', 'policy']);

export function isGenericOfflineTitle(title?: string | null): boolean {
  const normalized = String(title || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
  return GENERIC_OFFLINE_TITLES.has(normalized);
}

/**
 * Strips CloudFront signing parameters and normalizes raw/decoded/encoded URL variants
 * (and /api/offline-proxy?url=... wrappers) to one canonical identity key.
 */
export function canonicalizeOfflineMediaKey(
  rawUrl?: string | null,
  origin = 'https://local.vyoma'
): string {
  let input = String(rawUrl || '').trim();
  if (!input) return '';

  try {
    let parsed = new URL(input, origin);
    if (parsed.pathname.includes('/api/offline-proxy')) {
      const inner = parsed.searchParams.get('url');
      if (inner) {
        parsed = new URL(inner, origin);
      }
    }

    const keys = Array.from(parsed.searchParams.keys());
    for (const k of keys) {
      if (CF_SIGNATURE_PARAMS.has(k.toLowerCase())) {
        parsed.searchParams.delete(k);
      }
    }

    let decodedPath = parsed.pathname;
    try {
      decodedPath = decodeURIComponent(parsed.pathname);
    } catch {}

    const qs = parsed.searchParams.toString();
    return `${parsed.origin}${decodedPath}${qs ? `?${qs}` : ''}`;
  } catch {
    try {
      return decodeURIComponent(input.split('#')[0]);
    } catch {
      return input.split('#')[0];
    }
  }
}

export function deriveReadableTitleFromUrl(rawUrl?: string | null): string {
  const canonical = canonicalizeOfflineMediaKey(rawUrl);
  if (!canonical) return '';
  try {
    const u = new URL(canonical);
    const segments = u.pathname.split('/').filter(Boolean);
    if (segments.length === 0) return '';
    let last = segments[segments.length - 1];
    // For flipbooks like /offline-ebook/<episodeId>/index.html, avoid "index"
    if (/^index\.(html?|pdf)$/i.test(last) && segments.length >= 2) {
      last = segments[segments.length - 2];
    }
    const base = last
      .replace(/\.[a-z0-9]{2,5}$/i, '')
      .replace(/[_-]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (!base || /^\d+$/.test(base)) return '';
    return base.replace(/\b\w/g, (ch) => ch.toUpperCase());
  } catch {
    return '';
  }
}

function richnessScore(item: OfflineMetaLike): number {
  let score = 0;
  if (!isGenericOfflineTitle(item.courseTitle)) score += 10;
  if (item.episodeTitle && !isGenericOfflineTitle(item.episodeTitle)) score += 6;
  if (item.thumbnailUrl) score += 4;
  if (item.courseId) score += 2;
  if (item.episodeId) score += 2;
  if (item.downloadedAt) score += 1;
  return score;
}

/**
 * Merges duplicate metadata entries that refer to the same canonical media URL
 * (e.g. raw vs decodeURIComponent vs encodeURI CacheStorage keys) and prefers
 * records carrying authentic course/episode titles & thumbnails.
 */
export function deduplicateOfflineMetaEntries<T extends OfflineMetaLike>(
  items: T[],
  origin = 'https://local.vyoma'
): T[] {
  const byCanonical = new Map<string, T>();

  for (const item of items) {
    const key = canonicalizeOfflineMediaKey(item.url, origin) || item.url;
    const existing = byCanonical.get(key);
    if (!existing) {
      byCanonical.set(key, { ...item });
      continue;
    }

    const primary = richnessScore(item) > richnessScore(existing) ? item : existing;
    const secondary = primary === item ? existing : item;

    byCanonical.set(key, {
      ...secondary,
      ...primary,
      courseTitle: !isGenericOfflineTitle(primary.courseTitle)
        ? primary.courseTitle
        : secondary.courseTitle,
      episodeTitle:
        primary.episodeTitle && !isGenericOfflineTitle(primary.episodeTitle)
          ? primary.episodeTitle
          : secondary.episodeTitle,
      thumbnailUrl: primary.thumbnailUrl || secondary.thumbnailUrl,
      courseId: primary.courseId || secondary.courseId,
      episodeId: primary.episodeId || secondary.episodeId,
      downloadedAt: Math.max(primary.downloadedAt || 0, secondary.downloadedAt || 0),
      expiresAt: Math.max(primary.expiresAt || 0, secondary.expiresAt || 0),
    });
  }

  return Array.from(byCanonical.values()).sort((a, b) => b.downloadedAt - a.downloadedAt);
}

/**
 * Formats primary & secondary labels for offline cards/players without ever
 * leaking generic strings like "Offline Video" when an episode title or filename exists.
 */
export function formatOfflineDisplayTitles(item?: Partial<OfflineMetaLike> | null): {
  title: string;
  subtitle: string;
} {
  if (!item) {
    return { title: 'Select an Offline Lesson', subtitle: 'Saved on Device' };
  }

  const rawCourse =
    item.courseTitle && !isGenericOfflineTitle(item.courseTitle)
      ? item.courseTitle.trim()
      : '';
  const rawEpisode =
    item.episodeTitle && !isGenericOfflineTitle(item.episodeTitle)
      ? item.episodeTitle.trim()
      : '';

  if (rawCourse && rawEpisode) {
    if (rawCourse.toLowerCase() === rawEpisode.toLowerCase()) {
      return { title: rawCourse, subtitle: 'Saved Offline' };
    }
    return { title: `${rawCourse} - ${rawEpisode}`, subtitle: rawCourse };
  }
  if (rawEpisode) {
    return { title: rawEpisode, subtitle: 'Offline Lesson' };
  }
  if (rawCourse) {
    return { title: rawCourse, subtitle: 'Full Course Media' };
  }

  const derived = deriveReadableTitleFromUrl(item.url);
  if (derived) {
    return { title: derived, subtitle: 'Saved Offline Media' };
  }

  const isEbook =
    item.mediaKind === 'pdf' ||
    item.mediaKind === 'flipbook' ||
    String(item.url || '').toLowerCase().includes('.pdf') ||
    String(item.url || '').toLowerCase().includes('/offline-ebook/');
  return {
    title: isEbook ? 'Saved Sanskrit E-Book' : 'Saved Sanskrit Lesson',
    subtitle: 'Saved on Device',
  };
}
