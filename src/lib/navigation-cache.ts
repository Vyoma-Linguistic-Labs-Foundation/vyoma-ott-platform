// Shared in-memory TTL cache for header/footer navigation menus so admin updates invalidate immediately.
const MENU_TTL_MS = 60 * 1000;
const menuCache = new Map<string, { items: any[]; expiresAt: number }>();

export function getCachedNavigationMenu(cacheKey: string): any[] | null {
  const cached = menuCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.items;
  }
  return null;
}

export function setCachedNavigationMenu(cacheKey: string, items: any[]): void {
  menuCache.set(cacheKey, { items, expiresAt: Date.now() + MENU_TTL_MS });
}

export function clearNavigationMenuCache(): void {
  menuCache.clear();
}
