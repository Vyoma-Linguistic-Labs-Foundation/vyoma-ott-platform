import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { getSanskritSettings } from '@/app/actions/sanskrit-settings';

// Menus change rarely; avoid a DB query (with children) on every page view of every visitor.
const MENU_TTL_MS = 60 * 1000;
const menuCache = new Map<string, { items: any[]; expiresAt: number }>();

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const type = searchParams.get('type');
    const isFooter = type === 'footer';

    // Fetch primary menus with their nested children, sorted by priority (cached 60 s per type)
    const cacheKey = isFooter ? 'footer' : 'header';
    const cached = menuCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      return NextResponse.json(cached.items, {
        headers: {
          'Cache-Control': 'public, max-age=60, s-maxage=60, stale-while-revalidate=300'
        }
      });
    }

    const items: any[] = await prisma.navigationMenu.findMany({
      where: { parentId: null, isFooter },
      include: { children: { orderBy: { order: 'asc' } } },
      orderBy: { order: 'asc' }
    });

    if (!isFooter) {
      try {
        const sansSettings = await getSanskritSettings();
        if (sansSettings.hubEnabled) {
          const children = [];
          if (sansSettings.grammarEnabled) {
            children.push({
              id: 'sans-tool-grammar',
              label: 'Grammar Analyzer',
              url: '/tools/grammar-analyzer',
              order: 1,
              parentId: 'sans-hub-menu'
            });
          }
          if (sansSettings.memorizerEnabled) {
            children.push({
              id: 'sans-tool-memorizer',
              label: 'Shloka Memorizer',
              url: '/tools/shloka-memorizer',
              order: 2,
              parentId: 'sans-hub-menu'
            });
          }

          if (children.length > 0) {
            items.push({
              id: 'sans-hub-menu',
              label: 'Practice Hub',
              url: '#',
              order: 99,
              parentId: null,
              children: children,
              isFooter: false,
              createdAt: new Date()
            } as any);
          }
        }
      } catch (err) {
        console.error("Failed to inject Sanskrit Hub into navigation menu:", err);
      }
    }

    menuCache.set(cacheKey, { items, expiresAt: Date.now() + MENU_TTL_MS });
    
    return NextResponse.json(items, {
      headers: {
        // max-age: the browser reuses it across page views (NavBar fetches it on every page)
        'Cache-Control': 'public, max-age=60, s-maxage=60, stale-while-revalidate=300'
      }
    });
  } catch (e) {
    return NextResponse.json([]);
  }
}
