import prisma from '@/lib/prisma';
import { FAQ_ITEMS } from '@/lib/faq-data';
import { getBaseUrl, stripHtml } from '@/lib/seo-schema';
import { filterPublicGiftPlans } from '@/lib/public-plans';
import { EXCLUDE_MICRO_LEARNING_WHERE } from '@/lib/micro-learning';

export const dynamic = 'force-dynamic';

export async function GET() {
  const baseUrl = getBaseUrl();

  let courses: {
    id: string;
    title: string;
    category: string | null;
    contentType: string;
    accessLevel: string;
    description: string;
    metaDescription: string | null;
    seoKeywords: string | null;
    views: number;
    episodes: { id: string }[];
  }[] = [];
  let blogs: { slug: string; title: string; author: string; content: string }[] = [];
  let plans: { name: string; interval: string; priceINR: number; priceUSD: number }[] = [];

  try {
    [courses, blogs, plans] = await Promise.all([
      prisma.course.findMany({
        where: { isPrivate: false, ...EXCLUDE_MICRO_LEARNING_WHERE },
        orderBy: [{ views: 'desc' }, { createdAt: 'desc' }],
        select: {
          id: true,
          title: true,
          category: true,
          contentType: true,
          accessLevel: true,
          description: true,
          metaDescription: true,
          seoKeywords: true,
          views: true,
          episodes: { select: { id: true } },
        },
      }),
      prisma.blogPost.findMany({
        where: { published: true },
        orderBy: { createdAt: 'desc' },
        select: { slug: true, title: true, author: true, content: true },
      }),
      prisma.plan.findMany({
        orderBy: [{ name: 'asc' }, { interval: 'asc' }],
        select: { name: true, interval: true, priceINR: true, priceUSD: true },
      }),
    ]);
  } catch (e) {
    // Graceful fallback if DB is temporarily unreachable
  }

  const lines: string[] = [
    '# Vyoma Sanskrit OTT — Digital Sanskrit & Sanskrit From Home Complete Catalog',
    '',
    `Canonical Website: ${baseUrl}`,
    'Organization: Vyoma Linguistic Labs Foundation (Non-profit organization powering Digital Sanskrit streaming & Sanskrit From Home structured online courses/certification)',
    'Primary Languages: Sanskrit (sa), English (en)',
    '',
    '## Subscription Plans',
  ];

  const publicPlans = filterPublicGiftPlans(plans);
  if (publicPlans.length > 0) {
    for (const p of publicPlans) {
      lines.push(`- ${p.name} (${p.interval}): ₹${p.priceINR} INR / $${p.priceUSD} USD`);
    }
  } else {
    lines.push('- FREE: Access free introductory Sanskrit courses and tools');
    lines.push('- GOLD & PLATINUM: Monthly and Yearly access tiers (INR & USD)');
  }

  lines.push('');
  lines.push(`## Complete Course & Resource Catalog (${courses.length} Titles)`);
  for (const c of courses) {
    const desc = stripHtml(c.metaDescription || c.description).slice(0, 260);
    lines.push(`### ${c.title}`);
    lines.push(`- URL: ${baseUrl}/watch/${c.id}`);
    lines.push(
      `- Type: ${c.contentType} | Tier: ${c.accessLevel} | Category: ${c.category || 'General'} | Episodes: ${c.episodes.length}`
    );
    if (c.seoKeywords) {
      lines.push(`- Keywords: ${c.seoKeywords}`);
    }
    if (desc) {
      lines.push(`- Summary: ${desc}`);
    }
    lines.push('');
  }

  if (blogs.length > 0) {
    lines.push(`## Published Articles (${blogs.length})`);
    for (const b of blogs) {
      const excerpt = stripHtml(b.content).slice(0, 260);
      lines.push(`### ${b.title}`);
      lines.push(`- URL: ${baseUrl}/blog/${b.slug}`);
      lines.push(`- Author: ${b.author}`);
      if (excerpt) lines.push(`- Summary: ${excerpt}`);
      lines.push('');
    }
  }

  lines.push('## Frequently Asked Questions');
  for (const f of FAQ_ITEMS) {
    lines.push(`### ${f.question}`);
    lines.push(f.answer);
    lines.push('');
  }

  return new Response(lines.join('\n'), {
    status: 200,
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=600',
    },
  });
}
