// Course ratings (CourseLike.rating). One rating per user and course; "love" marks a Favorite.
// No server-only imports: used by server actions, the rating control and tests.

export const RATING = { DISLIKE: 0, LIKE: 1, LOVE: 2 } as const;
export type Rating = (typeof RATING)[keyof typeof RATING];

export function isRating(v: unknown): v is Rating {
  return v === RATING.DISLIKE || v === RATING.LIKE || v === RATING.LOVE;
}

/** Clicking the current rating again clears it; any other choice replaces it. */
export function nextRating(current: Rating | null, clicked: Rating): Rating | null {
  return current === clicked ? null : clicked;
}

/** "Like" and "love" both mean the learner liked it (Liked lists, the Shorts heart). */
export function countsAsLike(r: Rating | null | undefined): boolean {
  return r === RATING.LIKE || r === RATING.LOVE;
}

/** The 👍 number shown on a course counts thumbs-up only; adding to Favorites does not change it. */
export function countsTowardLikeTotal(r: Rating | null | undefined): boolean {
  return r === RATING.LIKE;
}
