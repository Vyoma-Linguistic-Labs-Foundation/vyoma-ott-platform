/**
 * Micro Learning (short vertical clips): pure rules shared by the admin page, the upload-URL route
 * and the server actions. No database or AWS here, so it can be unit tested.
 *
 * Clips are free and public, so files go to the user-uploads bucket under u/shorts/..., which
 * CloudFront serves without a signature at /u/* and whose CORS allows browser PUTs
 * (see infra/ott-storage.yaml).
 */

export type MicroUploadKind = 'video' | 'thumbnail';

export const MICRO_VIDEO_TYPES: Record<string, string> = {
  'video/mp4': 'mp4',
  'video/webm': 'webm',
  'video/quicktime': 'mov',
};

export const MICRO_IMAGE_TYPES: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

export const MICRO_MAX_VIDEO_BYTES = 500 * 1024 * 1024; // 500 MB
export const MICRO_MAX_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB
export const MICRO_TITLE_MAX = 120;
export const MICRO_DESCRIPTION_MAX = 1000;

export function formatBytes(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${Math.round(bytes / (1024 * 1024))} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

/** Checks a file before an upload link is issued. Returns an error message, or null when it is fine. */
export function checkMicroUpload(input: { kind: MicroUploadKind; contentType: string; size: number }): string | null {
  const types = input.kind === 'video' ? MICRO_VIDEO_TYPES : MICRO_IMAGE_TYPES;
  const max = input.kind === 'video' ? MICRO_MAX_VIDEO_BYTES : MICRO_MAX_IMAGE_BYTES;
  if (!types[input.contentType]) {
    return input.kind === 'video'
      ? 'Video must be MP4, WebM or MOV.'
      : 'Thumbnail must be JPG, PNG or WebP.';
  }
  if (!Number.isFinite(input.size) || input.size <= 0) return 'The file is empty.';
  if (input.size > max) return `File is too large (max ${formatBytes(max)}).`;
  return null;
}

export function slugifyForKey(name: string): string {
  const base = name.replace(/\.[a-z0-9]+$/i, '');
  const slug = base
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
  return slug || 'clip';
}

/** S3 key for a new upload: u/shorts/<yyyy>/<mm>/<slug>-<random>.<ext> */
export function microObjectKey(kind: MicroUploadKind, fileName: string, contentType: string, random: string, now = new Date()): string {
  const ext = (kind === 'video' ? MICRO_VIDEO_TYPES : MICRO_IMAGE_TYPES)[contentType];
  const yyyy = now.getUTCFullYear();
  const mm = String(now.getUTCMonth() + 1).padStart(2, '0');
  const folder = kind === 'video' ? 'shorts' : 'shorts/thumbs';
  return `u/${folder}/${yyyy}/${mm}/${slugifyForKey(fileName)}-${random}.${ext}`;
}

/** Key inside our media bucket for a URL we issued, or null for any other URL (never delete those). */
export function microKeyFromUrl(url: string | null | undefined, mediaCdnUrl: string): string | null {
  const base = (mediaCdnUrl || '').replace(/\/+$/, '');
  if (!url || !base || !url.startsWith(`${base}/`)) return null;
  const key = url.slice(base.length + 1).split(/[?#]/)[0];
  return key.startsWith('u/shorts/') ? key : null;
}

/** Problems with the clip form. Empty object = valid. */
export function validateMicroClip(input: { title: string; description?: string; videoUrl: string; thumbnailUrl?: string }): Record<string, string> {
  const errors: Record<string, string> = {};
  const title = input.title.trim();
  if (!title) errors.title = 'Enter a title.';
  else if (title.length > MICRO_TITLE_MAX) errors.title = `Keep the title under ${MICRO_TITLE_MAX} characters.`;
  if ((input.description || '').length > MICRO_DESCRIPTION_MAX) errors.description = `Keep the description under ${MICRO_DESCRIPTION_MAX} characters.`;
  if (!/^https?:\/\/\S+$/i.test(input.videoUrl.trim())) errors.videoUrl = 'Upload a video or paste its full https:// link.';
  if (input.thumbnailUrl && input.thumbnailUrl.trim() && !/^(https?:\/\/|\/)\S+$/i.test(input.thumbnailUrl.trim())) {
    errors.thumbnailUrl = 'Thumbnail must be an uploaded image or a full link.';
  }
  return errors;
}

/**
 * Prisma `where` fragment keeping Micro Learning (`contentType: 'SHORT'`) an independent
 * section — never appearing on the homepage, category/genre shelves, search, sliders, or course admin.
 */
export const EXCLUDE_MICRO_LEARNING_WHERE = {
  contentType: { not: 'SHORT' },
} as const;

/** True when a catalog row belongs to the independent Micro Learning feed. */
export function isMicroLearningContent(row?: { contentType?: string | null } | null): boolean {
  return (row?.contentType || '').trim().toUpperCase() === 'SHORT';
}

/** Filters out Micro Learning items from any non-shorts course list in memory. */
export function excludeMicroLearningRows<T extends { contentType?: string | null }>(rows: readonly T[]): T[] {
  return rows.filter((row) => !isMicroLearningContent(row));
}
