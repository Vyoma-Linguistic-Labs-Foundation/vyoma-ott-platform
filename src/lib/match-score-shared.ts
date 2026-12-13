// Pure scoring for personal "NN% Match" labels. No server-only imports: used by the server
// scorer (src/lib/match-score.ts), the browser badge and the tests.

// A "NN% Match" badge is only shown for a real match
export const MATCH_DISPLAY_MIN = 50;

// How strongly each kind of engagement says "I like this kind of content"
// (a 👎 rating counts against similar content)
export const MATCH_WEIGHT = { loved: 6, completed: 5, liked: 4, started: 3, saved: 3, interest: 2, disliked: -4 };

export interface MatchCourse {
  id: string;
  title: string;
  category: string | null;
  contentType: string | null;
}

type Features = Map<string, number>;

const STOP_WORDS = new Set([
  'with', 'from', 'that', 'this', 'your', 'into', 'about', 'learn', 'part', 'volume', 'video',
  'audio', 'book', 'ebook', 'series', 'course', 'english', 'sanskrit', 'srimad',
]);

function words(text: string | null | undefined): string[] {
  return (text || '')
    .toLowerCase()
    .replace(/&amp;/g, '&')
    .split(/[^a-z0-9]+/)
    .filter(w => w.length > 3 && !STOP_WORDS.has(w));
}

/** A course described by its categories, content type and title words. */
export function courseFeatures(course: MatchCourse): Features {
  const f: Features = new Map();
  const add = (key: string, w: number) => f.set(key, (f.get(key) || 0) + w);
  for (const cat of (course.category || '').split(',').map(c => c.trim().toLowerCase()).filter(Boolean)) {
    add(`cat:${cat}`, 3);
    for (const w of words(cat)) add(`word:${w}`, 1);
  }
  if (course.contentType) add(`type:${course.contentType.toUpperCase()}`, 2);
  for (const w of words(course.title)) add(`word:${w}`, 1);
  return f;
}

function cosine(a: Features, b: Features): number {
  let dot = 0, na = 0, nb = 0;
  for (const [k, v] of a) {
    na += v * v;
    const w = b.get(k);
    if (w) dot += v * w;
  }
  for (const v of b.values()) nb += v * v;
  return na && nb ? dot / Math.sqrt(na * nb) : 0;
}

/**
 * Percent match per course id. `engagement` maps a course id to the MATCH_WEIGHT the user
 * showed for it (negative for 👎; such courses get no score). The user's taste profile is the weighted sum of the features of those
 * courses plus the words of their interests; each course scores its cosine similarity to it.
 * Returns {} when there is nothing to go on.
 */
export function matchScores(courses: MatchCourse[], engagement: Map<string, number>, interests?: string | null): Record<string, number> {
  const featuresById = new Map(courses.map(c => [c.id, courseFeatures(c)]));
  const profile: Features = new Map();
  for (const [courseId, w] of engagement) {
    for (const [k, v] of featuresById.get(courseId) || []) profile.set(k, (profile.get(k) || 0) + v * w);
  }
  for (const w of words(interests)) profile.set(`word:${w}`, (profile.get(`word:${w}`) || 0) + MATCH_WEIGHT.interest);
  if (profile.size === 0) return {};

  const scores: Record<string, number> = {};
  for (const [id, f] of featuresById) {
    if ((engagement.get(id) || 0) < 0) continue; // never suggest what they rated "not for me"
    const pct = Math.round(cosine(profile, f) * 100);
    if (pct > 0) scores[id] = Math.min(pct, 99);
  }
  return scores;
}
