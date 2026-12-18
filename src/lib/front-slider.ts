export const FRONT_SLIDER_ORDER_KEY = 'FRONT_SLIDER_ORDER';
export const FRONT_SLIDER_CUSTOM_SLIDES_KEY = 'FRONT_SLIDER_CUSTOM_SLIDES';
export const MAX_FRONT_SLIDER_ITEMS = 12;

export interface CustomFrontSliderItem {
  id: string;
  title: string;
  description: string;
  imageUrl: string;
  linkUrl?: string;
  isLive?: boolean;
  createdAtIso: string;
}

/** Parses custom manual slides stored in SystemSetting for Front Slider Manager only. */
export function parseCustomSliderItems(raw: string | null | undefined): CustomFrontSliderItem[] {
  if (!raw || typeof raw !== 'string') return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item) => item && typeof item.id === 'string' && typeof item.imageUrl === 'string')
      .map((item) => ({
        id: String(item.id),
        title: String(item.title || '').trim(),
        description: String(item.description || '').trim(),
        imageUrl: String(item.imageUrl).trim(),
        linkUrl: item.linkUrl ? String(item.linkUrl).trim() : '',
        isLive: Boolean(item.isLive),
        createdAtIso: item.createdAtIso ? String(item.createdAtIso) : new Date().toISOString(),
      }));
  } catch {
    return [];
  }
}

/** Deduplicates and trims an array of course IDs while preserving sequence. */
export function normalizeSliderCourseIds(ids: readonly unknown[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of ids) {
    if (typeof raw !== 'string') continue;
    const id = raw.trim();
    if (!id || seen.has(id)) continue;
    seen.add(id);
    out.push(id);
  }
  return out;
}

/** Parses stored JSON array of slider course IDs from SystemSetting. */
export function parseSliderOrder(raw: string | null | undefined): string[] {
  if (!raw || typeof raw !== 'string') return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? normalizeSliderCourseIds(parsed) : [];
  } catch {
    return [];
  }
}

function toTimestamp(val: Date | string | number | undefined): number {
  if (!val) return 0;
  if (typeof val === 'number') return Number.isFinite(val) ? val : 0;
  const ms = val instanceof Date ? val.getTime() : Date.parse(val);
  return Number.isFinite(ms) ? ms : 0;
}

/** Orders featured slider courses by explicit admin sequence first, then newest. */
export function sortSliderCourses<
  T extends { id: string; createdAt?: Date | string | number },
>(courses: readonly T[], orderIds: readonly string[]): T[] {
  const normalizedOrder = normalizeSliderCourseIds(orderIds);
  const rank = new Map<string, number>();
  normalizedOrder.forEach((id, idx) => rank.set(id, idx));

  return [...courses].sort((a, b) => {
    const aRank = rank.get(a.id);
    const bRank = rank.get(b.id);
    if (aRank !== undefined && bRank !== undefined) return aRank - bRank;
    if (aRank !== undefined) return -1;
    if (bRank !== undefined) return 1;
    return toTimestamp(b.createdAt) - toTimestamp(a.createdAt);
  });
}

/** Updates stored slider sequence when a single course is pinned or unpinned. */
export function syncSliderOrderForCourseToggle(
  currentOrder: readonly string[],
  courseId: string,
  featured: boolean
): string[] {
  const normalized = normalizeSliderCourseIds(currentOrder);
  const id = courseId.trim();
  if (!id) return normalized;

  if (!featured) {
    return normalized.filter((item) => item !== id);
  }
  return normalized.includes(id) ? normalized : [...normalized, id];
}
