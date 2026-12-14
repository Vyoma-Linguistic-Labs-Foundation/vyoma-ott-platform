/** Small and dependency-free: also used by src/proxy.ts on every request. */

/**
 * Media TYPES are not genres. "/genre/Video", "/genre/E-books", "/genre/Game" … (menu links, the
 * home channel shelf, old bookmarks) belong on the media pages, which list content by type.
 * Previously video → World of Chants and ebook → Classical Literature, which was wrong.
 */
const MEDIA_TYPE_PATHS: Record<string, string> = {
  video: '/video', videos: '/video',
  ebook: '/ebook', ebooks: '/ebook', 'e-book': '/ebook', 'e-books': '/ebook',
  audiobook: '/audiobook', audiobooks: '/audiobook', audio: '/audiobook', audios: '/audiobook',
  podcast: '/podcast', podcasts: '/podcast',
  game: '/game', games: '/game',
  program: '/program', programs: '/program', 'learning-program': '/program', 'learning-programs': '/program',
};

/** The media page for a "/genre/<media type>" slug, or null for a real genre. */
export function mediaTypePathForSlug(rawSlug: string): string | null {
  let decoded = rawSlug;
  try { decoded = decodeURIComponent(rawSlug); } catch { /* keep raw */ }
  const key = decoded.replace(/&amp;/g, '&').trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  return MEDIA_TYPE_PATHS[key] ?? null;
}
