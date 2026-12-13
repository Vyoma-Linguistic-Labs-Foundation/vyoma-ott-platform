/**
 * Utility functions for media type identification, offline download eligibility,
 * and interactive module handling.
 */

export function isInteractiveGame(
  url?: string | null,
  contentType?: string | null,
  category?: string | null
): boolean {
  if (contentType === 'GAME') return true;
  if (category && category.toLowerCase().includes('game')) return true;
  if (!url) return false;
  const lower = url.toLowerCase().trim();
  return (
    lower.includes('story_html5') ||
    lower.includes('/games/') ||
    lower.includes('storyline') ||
    lower.includes('<iframe') ||
    lower.endsWith('.html') ||
    lower.includes('.html?')
  );
}

export function isNonDownloadableMedia(url?: string | null): boolean {
  if (!url) return true;
  const lower = url.toLowerCase().trim();
  return (
    lower.includes('<iframe') ||
    lower.includes('story_html5') ||
    lower.includes('/games/') ||
    lower.includes('storyline') ||
    lower.endsWith('.html') ||
    lower.includes('.html?') ||
    lower.includes('youtube.com') ||
    lower.includes('youtu.be') ||
    lower.includes('vimeo.com')
  );
}

/** The URL without CloudFront signing parameters (they change every hour for the same file). */
export function withoutSignature(url?: string | null): string {
  if (!url) return '';
  return url.replace(/([?&])(Expires|Signature|Key-Pair-Id|Policy)=[^&]*/g, '$1').replace(/[?&]+$/, '').replace(/\?&+/, '?');
}

export type OfflineMediaKind = 'video' | 'audio' | 'pdf';

export function isPdfMediaUrl(url?: string | null): boolean {
  if (!url) return false;
  const clean = withoutSignature(url).split('#')[0].split('?')[0].toLowerCase().trim();
  return clean.endsWith('.pdf');
}

export function detectOfflineMediaKind(
  url?: string | null,
  mimeHint?: string | null
): OfflineMediaKind {
  const mime = (mimeHint || '').toLowerCase();
  if (mime.includes('application/pdf') || isPdfMediaUrl(url)) {
    return 'pdf';
  }
  const clean = withoutSignature(url).split('#')[0].split('?')[0].toLowerCase().trim();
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
  mimeHint?: string | null
): string {
  const kind = detectOfflineMediaKind(url, mimeHint);
  if (kind === 'pdf') return 'application/pdf';
  if (kind === 'audio') {
    const clean = withoutSignature(url).split('#')[0].split('?')[0].toLowerCase().trim();
    if (clean.endsWith('.mp3')) return 'audio/mpeg';
    if (clean.endsWith('.wav')) return 'audio/wav';
    if (clean.endsWith('.ogg')) return 'audio/ogg';
    return 'audio/mp4';
  }
  return 'video/mp4';
}
