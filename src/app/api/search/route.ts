import { NextRequest, NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import prisma from '@/lib/prisma';
import { getCurrentUser } from '@/lib/auth';
import {
  executeInstantCatalogSearch,
  getCatalogSearchSnapshot,
} from '@/lib/catalog-search';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    const sp = req.nextUrl.searchParams;
    if (sp.get('meta') === '1') {
      const snapshot = await getCatalogSearchSnapshot();
      return NextResponse.json({
        categories: snapshot.topicCategories,
      });
    }

    const query = sp.get('q') || '';
    const category = sp.get('category') || 'All';
    const topicCategory = sp.get('topic') || 'All';
    const language = sp.get('lang') || 'All';
    const contentSearch = sp.get('deep') === '1' || sp.get('deep') === 'true';

    const result = await executeInstantCatalogSearch({
      query,
      category,
      topicCategory,
      language,
      contentSearch,
    });

    return NextResponse.json(result, {
      headers: {
        'Cache-Control': 'no-store',
      },
    });
  } catch (err) {
    console.error('[GET /api/search] failed:', err);
    return NextResponse.json(
      { hits: [], totalMatches: 0, error: 'Search temporarily unavailable' },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const cleanQuery = typeof body?.query === 'string' ? body.query.trim() : '';
    if (cleanQuery.length < 2) {
      return NextResponse.json({ ok: true });
    }

    try {
      const cookieStore = await cookies();
      cookieStore.set({
        name: 'last_search_query',
        value: cleanQuery,
        path: '/',
        maxAge: 60 * 60 * 24 * 30,
      });
    } catch {}

    try {
      const user = await getCurrentUser();
      if (user) {
        const cleanKeyword = cleanQuery.toLowerCase();
        const existingInterests = user.interests
          ? user.interests.split(',').map((i) => i.trim().toLowerCase()).filter(Boolean)
          : [];
        if (!existingInterests.includes(cleanKeyword)) {
          existingInterests.push(cleanKeyword);
          if (existingInterests.length > 8) {
            existingInterests.shift();
          }
          await prisma.user.update({
            where: { id: user.id },
            data: { interests: existingInterests.join(',') },
          });
        }
      }
    } catch {}

    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ ok: false }, { status: 400 });
  }
}
