export const MODULE_CONTENT_TYPE_OPTIONS = [
  { value: 'VIDEO', label: 'Video' },
  { value: 'EBOOK', label: 'E-Book' },
  { value: 'AUDIOBOOK', label: 'Audio Book' },
  { value: 'PODCAST', label: 'Podcast' },
  { value: 'GAME', label: 'Game-Based Learning' },
  { value: 'PROGRAM', label: 'Learning Program' },
] as const;

export function normalizeEpisodeContentType(raw?: string | null): string | null {
  const trimmed = (raw || '').trim().toUpperCase();
  if (!trimmed || trimmed === 'INHERIT') return null;
  return trimmed;
}

const GENERIC_SINGLE_EPISODE_TITLES = new Set([
  'main video',
  'read interactive flipbook',
  'play interactive game',
  'main audio',
  'main episode',
]);

export interface SourceEpisodeInput {
  title: string;
  description?: string | null;
  thumbnailUrl?: string | null;
  videoUrl?: string | null;
  audioUrl?: string | null;
  duration?: number | null;
  subtitleUrl?: string | null;
  accessLevel?: string | null;
  contentType?: string | null;
}

export interface SourceCourseInput {
  title: string;
  description?: string | null;
  thumbnailUrl?: string | null;
  trailerUrl?: string | null;
  accessLevel?: string | null;
  contentType?: string | null;
  episodes: SourceEpisodeInput[];
}

export interface ImportedModulePayload {
  title: string;
  description: string | null;
  thumbnailUrl: string | null;
  videoUrl: string | null;
  audioUrl: string | null;
  duration: number | null;
  subtitleUrl: string | null;
  accessLevel: string;
  contentType: string | null;
  order: number;
}

/**
 * Converts a source course (and its episodes) into sequential Curriculum Module / Episode
 * payloads to attach inside a target parent course without mutating the source course.
 */
export function buildModulesFromCourse(
  source: SourceCourseInput,
  options: {
    startingOrder: number;
    overrideContentType?: string | null;
    overrideAccessLevel?: string | null;
    customTitle?: string | null;
  }
): ImportedModulePayload[] {
  const cleanCustomTitle = (options.customTitle || '').trim();
  const normalizedTypeOverride = normalizeEpisodeContentType(options.overrideContentType);
  const accessOverride = (options.overrideAccessLevel || '').trim().toUpperCase();
  const useCustomAccess = Boolean(accessOverride && accessOverride !== 'INHERIT');

  if (source.episodes.length > 0) {
    const isSingle = source.episodes.length === 1;
    return source.episodes.map((ep, idx) => {
      const epTitleTrimmed = (ep.title || '').trim();
      const isGeneric = GENERIC_SINGLE_EPISODE_TITLES.has(epTitleTrimmed.toLowerCase());

      let title: string;
      if (cleanCustomTitle) {
        title = isSingle ? cleanCustomTitle : `${cleanCustomTitle} - ${epTitleTrimmed || `Unit ${idx + 1}`}`;
      } else if (isSingle && isGeneric) {
        title = source.title;
      } else {
        title = epTitleTrimmed || `${source.title} - Episode ${idx + 1}`;
      }

      return {
        title,
        description: ep.description || null,
        thumbnailUrl: ep.thumbnailUrl || source.thumbnailUrl || null,
        videoUrl: ep.videoUrl || null,
        audioUrl: ep.audioUrl || null,
        duration: ep.duration ?? null,
        subtitleUrl: ep.subtitleUrl || null,
        accessLevel: useCustomAccess
          ? accessOverride
          : (ep.accessLevel || source.accessLevel || 'FREE'),
        contentType:
          normalizedTypeOverride ??
          normalizeEpisodeContentType(ep.contentType) ??
          normalizeEpisodeContentType(source.contentType),
        order: options.startingOrder + idx,
      };
    });
  }

  if (source.trailerUrl) {
    return [
      {
        title: cleanCustomTitle || source.title,
        description: source.description || null,
        thumbnailUrl: source.thumbnailUrl || null,
        videoUrl: source.trailerUrl,
        audioUrl: null,
        duration: null,
        subtitleUrl: null,
        accessLevel: useCustomAccess ? accessOverride : (source.accessLevel || 'FREE'),
        contentType: normalizedTypeOverride ?? normalizeEpisodeContentType(source.contentType),
        order: options.startingOrder,
      },
    ];
  }

  return [];
}
