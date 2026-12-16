import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { getSanskritSettings } from '@/app/actions/sanskrit-settings';
import { getCachedNavigationMenu, setCachedNavigationMenu } from '@/lib/navigation-cache';

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const type = searchParams.get('type');
    const isFooter = type === 'footer';

    // Fetch primary menus with their nested children, sorted by priority (cached 60 s per type)
    const cacheKey = isFooter ? 'footer' : 'header';
    const cached = getCachedNavigationMenu(cacheKey);
    if (cached) {
      return NextResponse.json(cached, {
        headers: {
          'Cache-Control': 'public, max-age=60, s-maxage=60, stale-while-revalidate=300'
        }
      });
    }

    const [items, sansSettings] = await Promise.all([
      prisma.navigationMenu.findMany({
        where: { parentId: null, isFooter },
        include: { children: { orderBy: { order: 'asc' } } },
        orderBy: { order: 'asc' }
      }) as Promise<any[]>,
      !isFooter ? getSanskritSettings().catch((err) => {
        console.error("Failed to inject Sanskrit Hub into navigation menu:", err);
        return null;
      }) : Promise.resolve(null),
    ]);

    if (!isFooter && sansSettings?.hubEnabled) {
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
        // Practice Hub sits before "About Us" (UAT4); it used to be added at the very end
        const aboutIdx = items.findIndex((i: any) => !i.parentId && /about/i.test(`${i.label ?? ''} ${i.url ?? ''}`));
        items.splice(aboutIdx >= 0 ? aboutIdx : items.length, 0, {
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

    setCachedNavigationMenu(cacheKey, items);
    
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
