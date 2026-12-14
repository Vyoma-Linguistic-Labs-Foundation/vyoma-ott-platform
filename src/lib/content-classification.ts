export type CanonicalContentType =
  | 'VIDEO'
  | 'EBOOK'
  | 'AUDIOBOOK'
  | 'PODCAST'
  | 'GAME'
  | 'PROGRAM'
  | 'SHORT';

export interface ContentClassificationInput {
  contentType?: string | null;
  category?: string | null;
  title?: string | null;
  episodeUrls?: Array<string | null | undefined>;
}

const KNOWN_TYPES = new Set<CanonicalContentType>([
  'VIDEO',
  'EBOOK',
  'AUDIOBOOK',
  'PODCAST',
  'GAME',
  'PROGRAM',
  'SHORT',
]);

function normalizeText(value?: string | null): string {
  return (value || '').replace(/&amp;/g, '&').toLowerCase().trim();
}

function extractUrls(episodeUrls?: Array<string | null | undefined>): string {
  return (episodeUrls || [])
    .filter((u): u is string => typeof u === 'string' && u.trim().length > 0)
    .join(' ')
    .toLowerCase();
}

function hasStorylineOrGameUrl(urls: string): boolean {
  return (
    urls.includes('story_html5') ||
    urls.includes('/games/') ||
    urls.includes('storyline')
  );
}

function hasFlipbookOrPdfUrl(urls: string): boolean {
  return (
    urls.includes('/flipbooks/') ||
    urls.includes('/flipbook/') ||
    urls.includes('/offline-ebook/') ||
    /\.pdf([?#"\s]|$)/i.test(urls)
  );
}

function hasAudiobookUrl(urls: string): boolean {
  return urls.includes('/audiobook/') || urls.includes('/audiobooks/');
}

function hasDirectVideoUrl(urls: string): boolean {
  if (!urls || hasStorylineOrGameUrl(urls) || hasFlipbookOrPdfUrl(urls) || hasAudiobookUrl(urls)) {
    return false;
  }
  return (
    /\.(mp4|m3u8|webm|mov)([?#"\s]|$)/i.test(urls) ||
    urls.includes('youtube.com') ||
    urls.includes('youtu.be') ||
    urls.includes('vimeo.com')
  );
}

/**
 * Resolves the canonical media format for a catalog item so Media Hubs
 * (`/video`, `/game`, `/ebook`, `/audiobook`, `/podcast`, `/program`) and
 * Explore Hub metrics/filters stay strictly aligned without cross-type leakage.
 */
export function resolveEffectiveContentType(
  input: ContentClassificationInput
): CanonicalContentType {
  const rawCt = (input.contentType || '').toUpperCase().trim() as CanonicalContentType;
  const cat = normalizeText(input.category);
  const title = normalizeText(input.title);
  const urls = extractUrls(input.episodeUrls);

  if (rawCt === 'SHORT' || rawCt === 'PROGRAM') {
    return rawCt;
  }

  // Unambiguous asset-URL signals override schema-default or import mistakes
  if (hasStorylineOrGameUrl(urls)) {
    return 'GAME';
  }
  if (hasFlipbookOrPdfUrl(urls)) {
    return 'EBOOK';
  }
  if (hasAudiobookUrl(urls)) {
    return 'AUDIOBOOK';
  }
  if (hasDirectVideoUrl(urls)) {
    return 'VIDEO';
  }

  // Respect explicit non-VIDEO classifications (except obvious Video-titled mismatch)
  if (rawCt && KNOWN_TYPES.has(rawCt) && rawCt !== 'VIDEO') {
    if (
      rawCt === 'PODCAST' &&
      !cat.includes('podcast') &&
      (cat.includes('video') || /\(video\)/i.test(title))
    ) {
      return 'VIDEO';
    }
    return rawCt;
  }

  // When rawCt is 'VIDEO' (the DB/form default) or missing, catch clear category/title mismatches
  if ((cat.includes('game') || /\bgame\b/i.test(title)) && !cat.includes('video')) {
    return 'GAME';
  }
  if (
    (cat.includes('ebook') || cat.includes('e-book') || cat.includes('flipbook') || /\(e-?book\)/i.test(title)) &&
    !cat.includes('video') &&
    !cat.includes('audiobook')
  ) {
    return 'EBOOK';
  }
  if ((cat.includes('audiobook') || /\(audiobook\)/i.test(title)) && !cat.includes('video')) {
    return 'AUDIOBOOK';
  }
  if ((cat.includes('podcast') || /\(podcast\)/i.test(title)) && !cat.includes('video')) {
    return 'PODCAST';
  }

  return 'VIDEO';
}

export function matchesExploreContentTypeFilter(
  input: ContentClassificationInput,
  selectedType: string
): boolean {
  const normalized = (selectedType || 'All').toUpperCase().trim();
  if (!normalized || normalized === 'ALL') return true;
  const effective = resolveEffectiveContentType(input);
  if (normalized === 'AUDIO') {
    return effective === 'AUDIOBOOK' || effective === 'PODCAST';
  }
  return effective === normalized;
}
