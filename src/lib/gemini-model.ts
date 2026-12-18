/**
 * Gemini model names used across the site, in one place. Google retires models for new keys
 * (gemini-2.5-flash and gemini-1.5-flash stopped working for the Dec 2026 key), so change them here.
 * GEMINI_MODEL in the environment overrides the main one without a code change.
 */
export const GEMINI_MODEL = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';
/**
 * Tried when the main model is missing (400/404) or overloaded (429/5xx, e.g. "high demand").
 * A different model, so an overload on the main one doesn't hit it too.
 */
export const GEMINI_FALLBACK_MODEL = 'gemini-3.1-flash-lite';

/** Whether a failed Gemini call is worth repeating on the fallback model. */
export function shouldTryFallbackModel(status: number): boolean {
  return status === 400 || status === 404 || status === 429 || status >= 500;
}
