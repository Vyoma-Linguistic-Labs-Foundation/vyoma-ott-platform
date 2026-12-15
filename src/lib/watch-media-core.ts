import type { resolveEffectiveContentType } from './content-classification.ts';
import type { cleanMediaUrl, detectMediaKind } from './media-kind.ts';
import type { isEbookContent, isInteractiveGame } from './mediaTypes.ts';

export type WatchMediaKind = 'VIDEO' | 'AUDIO' | 'EBOOK' | 'GAME';

export interface WatchMediaInput {
  url?: string | null;
  videoUrl?: string | null;
  audioUrl?: string | null;
  contentType?: string | null;
  category?: string | null;
  title?: string | null;
}

export interface WatchMediaDeps {
  resolveEffectiveContentType: typeof resolveEffectiveContentType;
  cleanMediaUrl: typeof cleanMediaUrl;
  detectMediaKind: typeof detectMediaKind;
  isEbookContent: typeof isEbookContent;
  isInteractiveGame: typeof isInteractiveGame;
}

/**
 * Pure media classifier for `/watch/[id]` so Video Bookmarks, timestamp stamps,
 * completion prompts, and player chrome match the active episode/course format.
 */
export function resolveWatchMediaKindWithDeps(
  input: WatchMediaInput,
  deps: WatchMediaDeps
): WatchMediaKind {
  const effectiveUrl = input.url || input.videoUrl || input.audioUrl || '';
  const cleaned = deps.cleanMediaUrl(effectiveUrl);
  const { isPdf, isAudioFormat, isVideoFormat, isEmbedVideo, isHtml } =
    deps.detectMediaKind(cleaned);

  if (deps.isInteractiveGame(effectiveUrl, input.contentType, input.category)) {
    return 'GAME';
  }

  if (isPdf || deps.isEbookContent(effectiveUrl, input.contentType, input.category)) {
    if (!isPdf && !isHtml && isVideoFormat) {
      return 'VIDEO';
    }
    if (!isPdf && !isHtml && isEmbedVideo) {
      return 'VIDEO';
    }
    if (!isPdf && !isHtml && isAudioFormat) {
      return 'AUDIO';
    }
    return 'EBOOK';
  }

  if (isAudioFormat) {
    return 'AUDIO';
  }

  if (isVideoFormat || isEmbedVideo) {
    return 'VIDEO';
  }

  const courseType = deps.resolveEffectiveContentType({
    contentType: input.contentType,
    category: input.category,
    title: input.title,
    episodeUrls: [effectiveUrl],
  });

  if (courseType === 'GAME') return 'GAME';
  if (courseType === 'EBOOK') return 'EBOOK';
  if (courseType === 'AUDIOBOOK' || courseType === 'PODCAST') return 'AUDIO';

  if (!input.videoUrl && input.audioUrl) {
    return 'AUDIO';
  }

  return 'VIDEO';
}

export function shouldShowVideoBookmarks(kind: WatchMediaKind): boolean {
  return kind === 'VIDEO';
}

export function supportsMediaTimestamps(kind: WatchMediaKind): boolean {
  return kind === 'VIDEO' || kind === 'AUDIO';
}

export function getWatchHeaderBadge(kind: WatchMediaKind): string {
  return kind === 'EBOOK' ? 'NOW READING' : 'NOW PLAYING';
}

export function getAssessmentGateCopy(kind: WatchMediaKind): {
  lockDescription: string;
  lockActionLabel: string;
} {
  switch (kind) {
    case 'EBOOK':
      return {
        lockDescription:
          'Complete reading this e-book to unlock mandatory competency validation module.',
        lockActionLabel: 'COMPLETE READING TO UNLOCK',
      };
    case 'GAME':
      return {
        lockDescription:
          'Complete this interactive game activity to unlock mandatory competency validation module.',
        lockActionLabel: 'COMPLETE ACTIVITY TO UNLOCK',
      };
    case 'AUDIO':
      return {
        lockDescription:
          'Finish listening to this full audio lesson to unlock mandatory competency validation module.',
        lockActionLabel: 'LISTEN FULLY TO UNLOCK',
      };
    default:
      return {
        lockDescription:
          'Finish watching entire video completely to unlock mandatory competency validation module.',
        lockActionLabel: 'WATCH VIDEO FULLY TO UNLOCK',
      };
  }
}
