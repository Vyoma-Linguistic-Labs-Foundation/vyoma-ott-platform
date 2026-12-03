export interface CourseCoinOverride {
  courseCoins: number;
  episodeCoins?: number;
}

export function parseCourseCoinOverrides(raw?: string | null): Record<string, CourseCoinOverride> {
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const result: Record<string, CourseCoinOverride> = {};
    for (const [courseId, val] of Object.entries(parsed)) {
      if (val && typeof val === 'object') {
        const courseCoins = Math.max(0, Number((val as any).courseCoins) || 0);
        const episodeCoinsRaw = (val as any).episodeCoins;
        const episodeCoins =
          typeof episodeCoinsRaw === 'number' && episodeCoinsRaw > 0
            ? Math.floor(episodeCoinsRaw)
            : undefined;
        result[courseId] = { courseCoins: Math.floor(courseCoins), episodeCoins };
      }
    }
    return result;
  } catch {
    return {};
  }
}
