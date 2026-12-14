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
