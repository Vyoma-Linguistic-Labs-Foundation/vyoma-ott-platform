import { resolveEffectiveContentType } from './content-classification';
import { cleanMediaUrl, detectMediaKind } from './media-kind';
import { isEbookContent, isInteractiveGame } from './mediaTypes';
import {
  resolveWatchMediaKindWithDeps,
  type WatchMediaInput,
  type WatchMediaKind,
} from './watch-media-core';

export {
  getAssessmentGateCopy,
  getWatchHeaderBadge,
  shouldShowVideoBookmarks,
  supportsMediaTimestamps,
  type WatchMediaInput,
  type WatchMediaKind,
} from './watch-media-core';

/**
 * Determines the actual active media experience on `/watch/[id]` so UI widgets
 * (Video Bookmarks, timestamp stamps, completion prompts, and player chrome) match
 * the module type logically instead of assuming everything is a video.
 */
export function resolveWatchMediaKind(input: WatchMediaInput): WatchMediaKind {
  return resolveWatchMediaKindWithDeps(input, {
    resolveEffectiveContentType,
    cleanMediaUrl,
    detectMediaKind,
    isEbookContent,
    isInteractiveGame,
  });
}
