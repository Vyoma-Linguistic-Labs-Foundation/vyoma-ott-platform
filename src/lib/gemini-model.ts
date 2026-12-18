/**
 * Gemini model names used across the site, in one place. Google retires models for new keys
 * (gemini-2.5-flash and gemini-1.5-flash stopped working for the Dec 2026 key), so change them here.
 * GEMINI_MODEL in the environment overrides the main one without a code change.
 */
export const GEMINI_MODEL = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';
/** Tried when the main model answers 400/404 (retired or not enabled for the key); follows Google's latest lite model. */
export const GEMINI_FALLBACK_MODEL = 'gemini-flash-lite-latest';
