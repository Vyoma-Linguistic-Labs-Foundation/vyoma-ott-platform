/** How each content type is named in learner-facing messages ("New e-book: …"). Pure, shared with tests. */
const LABELS: Record<string, string> = {
  VIDEO: 'course',
  AUDIOBOOK: 'audiobook',
  PODCAST: 'podcast',
  GAME: 'game',
  EBOOK: 'e-book',
  PROGRAM: 'programme',
};

export function contentLabel(contentType: string | null | undefined): string {
  return LABELS[(contentType || '').toUpperCase()] ?? 'course';
}

/** Bell / push / email wording for a newly added title. */
export function newContentMessage(course: { title: string; contentType?: string | null }) {
  const label = contentLabel(course.contentType);
  const title = course.title.replace(/&amp;/g, '&').trim();
  return {
    heading: `New ${label} added 🎉`,
    body: `"${title}" is now available on Vyoma. Tap to open it.`,
    emailSubject: `New on Vyoma: ${title}`,
    label,
    title,
  };
}

/** Type name shown on banners and the course page ("Video series", "E-book"). */
const DISPLAY: Record<string, string> = {
  VIDEO: 'Video series',
  AUDIOBOOK: 'Audiobook',
  PODCAST: 'Podcast',
  GAME: 'Game',
  EBOOK: 'E-book',
  PROGRAM: 'Programme',
  SHORT: 'Micro Learning',
};

export function contentTypeDisplay(contentType: string | null | undefined): string {
  return DISPLAY[(contentType || '').toUpperCase()] ?? 'Video series';
}

/** "HD" is only meaningful for video. */
export function isVideoContent(contentType: string | null | undefined): boolean {
  const t = (contentType || 'VIDEO').toUpperCase();
  return t === 'VIDEO' || t === 'PROGRAM';
}

/**
 * Category text for a card that already shows the content type as a badge: drops entries that
 * only repeat the type ("Audiobooks, Kids, Stories" on an Audiobook card -> "Kids, Stories").
 */
const TYPE_WORDS: Record<string, RegExp> = {
  AUDIOBOOK: /^audio\s*-?\s*books?$/i,
  PODCAST: /^podcasts?$/i,
  VIDEO: /^(videos?|video series)$/i,
  EBOOK: /^e\s*-?\s*books?$/i,
  GAME: /^(games?|game\s*-?\s*based learning|games? & activities)$/i,
  PROGRAM: /^(programs?|programmes?)$/i,
};

export function categoryWithoutType(category: string | null | undefined, contentType: string | null | undefined): string {
  const parts = (category || '').replace(/&amp;/g, '&').split(',').map(p => p.trim()).filter(Boolean);
  const re = TYPE_WORDS[(contentType || 'VIDEO').toUpperCase()];
  const kept = re ? parts.filter(p => !re.test(p)) : parts;
  return kept.join(', ');
}
