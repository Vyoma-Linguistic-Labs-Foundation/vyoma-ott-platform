/**
 * Utility functions for media type identification, offline download eligibility,
 * and interactive module handling.
 */

/** Client-safe extraction of a playable URL from raw text or an <iframe> embed snippet. */
export function extractClientMediaUrl(value?: string | null): string {
  let url = (value || '').trim();
  if (!url) return '';
  const match = url.match(/<iframe[^>]*\ssrc=["']([^"']+)["']/i);
  if (match) url = match[1];
  return url.replace(/\\"/g, '"').replace(/\\/g, '').replace(/[\r\n]+/g, '').trim();
}

export function isPdfMediaUrl(url?: string | null): boolean {
  const extracted = extractClientMediaUrl(url);
  if (!extracted) return false;
  const clean = withoutSignature(extracted).split('#')[0].split('?')[0].toLowerCase().trim();
  return clean.endsWith('.pdf');
}

function isExplicitGameSignal(
  url?: string | null,
  contentType?: string | null,
  category?: string | null
): boolean {
  if ((contentType || '').toUpperCase() === 'GAME') return true;
  if (category && category.toLowerCase().includes('game')) return true;
  const lower = extractClientMediaUrl(url).toLowerCase();
  return (
    lower.includes('story_html5') ||
    lower.includes('/games/') ||
    lower.includes('storyline')
  );
}

/**
 * Course types whose HTML pages are page-turning books (flipbooks), not games. Migrated audiobooks
 * often carry the read-along book as an index.html under /Audiobook/…, with no "flipbook" in the path.
 */
const BOOK_LIKE_TYPES = new Set(['AUDIOBOOK', 'EBOOK', 'PODCAST']);

function isHtmlPageUrl(url?: string | null): boolean {
  if ((url || '').toLowerCase().includes('<iframe')) return false; // embed snippets stay embeds
  const lower = extractClientMediaUrl(url).toLowerCase();
  if (!lower || lower.includes('youtube.com') || lower.includes('youtu.be') || lower.includes('vimeo.com')) return false;
  const cleanPath = lower.split('#')[0].split('?')[0];
  return cleanPath.endsWith('.html') || cleanPath.endsWith('.htm');
}

/** An HTML book inside a book-like course (e.g. the Panchatantra read-along in an Audiobook course). */
function isBookHtmlInBookCourse(url?: string | null, contentType?: string | null): boolean {
  return BOOK_LIKE_TYPES.has((contentType || '').toUpperCase()) && isHtmlPageUrl(url);
}

export function isEbookContent(
  url?: string | null,
  contentType?: string | null,
  category?: string | null
): boolean {
  if (isExplicitGameSignal(url, contentType, category)) return false;
  if (isPdfMediaUrl(url)) return true;
  if ((contentType || '').toUpperCase() === 'EBOOK') return true;
  if (isBookHtmlInBookCourse(url, contentType)) return true;
  const cat = (category || '').toLowerCase();
  if (cat.includes('ebook') || cat.includes('e-book') || cat.includes('flipbook')) return true;
  const lower = extractClientMediaUrl(url).toLowerCase();
  return (
    lower.includes('/offline-ebook/') ||
    lower.includes('/flipbooks/') ||
    lower.includes('/flipbook/') ||
    lower.includes('/ebooks/') ||
    lower.includes('/ebook/')
  );
}

export function isFlipbookHtmlUrl(
  url?: string | null,
  contentType?: string | null,
  category?: string | null
): boolean {
  if (!isEbookContent(url, contentType, category) || isPdfMediaUrl(url)) return false;
  const lower = extractClientMediaUrl(url).toLowerCase();
  if (!lower) return false;
  if (lower.includes('youtube.com') || lower.includes('youtu.be') || lower.includes('vimeo.com')) {
    return false;
  }
  const cleanPath = lower.split('#')[0].split('?')[0];
  return (
    cleanPath.endsWith('.html') ||
    cleanPath.endsWith('.htm') ||
    lower.includes('.html?') ||
    lower.includes('/flipbooks/') ||
    lower.includes('/flipbook/') ||
    lower.includes('/offline-ebook/')
  );
}

export function isInteractiveGame(
  url?: string | null,
  contentType?: string | null,
  category?: string | null
): boolean {
  if (isExplicitGameSignal(url, contentType, category)) return true;
  if (isEbookContent(url, contentType, category)) return false;
  if (!url) return false;
  const rawLower = url.toLowerCase().trim();
  const lower = extractClientMediaUrl(url).toLowerCase();
  return (
    rawLower.includes('<iframe') ||
    lower.endsWith('.html') ||
    lower.includes('.html?') ||
    lower.endsWith('.htm') ||
    lower.includes('.htm?')
  );
}

export function isNonDownloadableMedia(
  url?: string | null,
  contentType?: string | null,
  category?: string | null
): boolean {
  if (!url) return true;
  if (isExplicitGameSignal(url, contentType, category)) return true;
  const rawLower = url.toLowerCase().trim();
  const lower = extractClientMediaUrl(url).toLowerCase();
  if (!lower) return true;
  if (
    lower.includes('youtube.com') ||
    lower.includes('youtu.be') ||
    lower.includes('vimeo.com')
  ) {
    return true;
  }
  if (isPdfMediaUrl(lower) || isFlipbookHtmlUrl(lower, contentType, category)) {
    return false;
  }
  return (
    rawLower.includes('<iframe') ||
    lower.endsWith('.html') ||
    lower.includes('.html?') ||
    lower.endsWith('.htm') ||
    lower.includes('.htm?')
  );
}

/** The URL without CloudFront signing parameters (they change every hour for the same file). */
export function withoutSignature(url?: string | null): string {
  if (!url) return '';
  return url.replace(/([?&])(Expires|Signature|Key-Pair-Id|Policy)=[^&]*/g, '$1').replace(/[?&]+$/, '').replace(/\?&+/, '?');
}

export type OfflineMediaKind = 'video' | 'audio' | 'pdf' | 'flipbook';

export function detectOfflineMediaKind(
  url?: string | null,
  mimeHint?: string | null,
  contentType?: string | null,
  category?: string | null
): OfflineMediaKind {
  const mime = (mimeHint || '').toLowerCase();
  if (mime.includes('application/pdf') || isPdfMediaUrl(url)) {
    return 'pdf';
  }
  if (isFlipbookHtmlUrl(url, contentType, category)) {
    return 'flipbook';
  }
  const clean = withoutSignature(extractClientMediaUrl(url)).split('#')[0].split('?')[0].toLowerCase().trim();
  if (
    mime.startsWith('audio/') ||
    clean.endsWith('.m4a') ||
    clean.endsWith('.mp3') ||
    clean.endsWith('.wav') ||
    clean.endsWith('.ogg') ||
    clean.endsWith('.aac')
  ) {
    return 'audio';
  }
  return 'video';
}

export function resolveOfflineMimeType(
  url?: string | null,
  mimeHint?: string | null,
  contentType?: string | null,
  category?: string | null
): string {
  const kind = detectOfflineMediaKind(url, mimeHint, contentType, category);
  if (kind === 'pdf') return 'application/pdf';
  if (kind === 'flipbook') return 'text/html; charset=utf-8';
  if (kind === 'audio') {
    const clean = withoutSignature(extractClientMediaUrl(url)).split('#')[0].split('?')[0].toLowerCase().trim();
    if (clean.endsWith('.mp3')) return 'audio/mpeg';
    if (clean.endsWith('.wav')) return 'audio/wav';
    if (clean.endsWith('.ogg')) return 'audio/ogg';
    return 'audio/mp4';
  }
  return 'video/mp4';
}
