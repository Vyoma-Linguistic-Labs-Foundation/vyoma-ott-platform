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
