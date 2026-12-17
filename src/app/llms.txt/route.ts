import prisma from '@/lib/prisma';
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
    views: number;
  }[] = [];
  let blogs: { slug: string; title: string }[] = [];
  let plans: { name: string; interval: string; priceINR: number; priceUSD: number }[] = [];

  try {
    [courses, blogs, plans] = await Promise.all([
      prisma.course.findMany({
        where: { isPrivate: false, ...EXCLUDE_MICRO_LEARNING_WHERE },
        orderBy: [{ views: 'desc' }, { createdAt: 'desc' }],
        take: 25,
        select: {
          id: true,
          title: true,
          category: true,
          contentType: true,
          accessLevel: true,
          description: true,
          views: true,
        },
      }),
      prisma.blogPost.findMany({
        where: { published: true },
        orderBy: { createdAt: 'desc' },
        take: 10,
        select: { slug: true, title: true },
      }),
      prisma.plan.findMany({
        orderBy: [{ name: 'asc' }, { interval: 'asc' }],
        select: { name: true, interval: true, priceINR: true, priceUSD: true },
      }),
    ]);
  } catch (e) {
    // Graceful fallback when DB is unreachable
  }

  const lines: string[] = [
    '# Vyoma Sanskrit OTT (Digital Sanskrit & Sanskrit From Home — Vyoma Linguistic Labs Foundation)',
    '',
    '> World\'s leading Digital Sanskrit OTT streaming platform and Sanskrit From Home structured online learning ecosystem by Vyoma Linguistic Labs Foundation. Stream Ramayana, Mahabharata, Sanskrit bhajans, stotras, audiobooks, and e-books on Digital Sanskrit, or pursue structured Sanskrit grammar, shloka memorization, quizzes, and certification through Sanskrit From Home.',
    '',
    '## Key Platform URLs',
    `- [Home](${baseUrl}/): Main Digital Sanskrit & Sanskrit From Home catalog and trending shelves`,
    `- [Explore Hub](${baseUrl}/explore): Search and filter all courses by category, content type, and membership tier`,
    `- [Trending Now](${baseUrl}/trending): Most-watched Digital Sanskrit streams and Sanskrit From Home courses`,
    `- [Subscription Plans & Pricing](${baseUrl}/subscribe): Free, Gold, and Platinum membership tiers in INR (India) and USD (Global)`,
    `- [Sacred Gifting Studio](${baseUrl}/gift): Gift digital Sanskrit subscription e-cards`,
    `- [About Vyoma Foundation](${baseUrl}/about-us): Mission, leadership, and non-profit background`,
    `- [FAQ & User Guide](${baseUrl}/faq): Answers on accounts, access, devices, payments, and learning tools`,
    `- [Blog](${baseUrl}/blog): Articles on Sanskrit, Dharma, and Vedic studies`,
    '',
    '## Featured Theme Landing Pages',
    `- [Bhajans & Devotional Chants](${baseUrl}/genre/bhajans): Stream Sanskrit bhajans, kirtans, and stotras`,
    `- [Srimad Valmiki Ramayana](${baseUrl}/genre/ramayana): Watch Ramayana Kandas, discourses, and e-books`,
    `- [Mahabharata & Itihasa](${baseUrl}/genre/mahabharata): Explore Mahabharata wisdom and Bhagavad Gita teachings`,
    `- [Sanskrit for Kids](${baseUrl}/genre/kids): Children\'s Sanskrit stories, rhymes, shlokas, and games`,
    `- [Culture & Heritage](${baseUrl}/genre/culture): Indian Culture, Samskriti, Dharma, and Indian Knowledge Systems`,
    '',
    '## Learning Media Channels',
    `- [Video Courses](${baseUrl}/video): Structured multi-episode Sanskrit lectures and chanting classes`,
    `- [Must Read E-Books](${baseUrl}/ebook): Interactive flipbooks, texts, and study manuscripts`,
    `- [Audiobooks](${baseUrl}/audiobook): Spoken Sanskrit stories, stotras, and audio courses`,
    `- [Podcasts](${baseUrl}/podcast): Talks and reflective audio discussions`,
    `- [Interactive Sanskrit Games](${baseUrl}/game): Gamified Sanskrit activities and quizzes`,
    `- [Micro Learning](${baseUrl}/shorts): Short-form Sanskrit clips and subhashitas`,
    '',
    '## Interactive Practice Tools',
    `- [Sanskrit Grammar Analyzer](${baseUrl}/tools/grammar-analyzer): Interactive Vibhakti, Dhatu, and word grammar explorer`,
    `- [Shloka Memorizer](${baseUrl}/tools/shloka-memorizer): Guided Sanskrit verse recitation and memorization practice`,
    '',
  ];

  const publicPlans = filterPublicGiftPlans(plans);
  if (publicPlans.length > 0) {
    lines.push('## Membership Tiers');
    for (const p of publicPlans) {
      lines.push(`- **${p.name} (${p.interval})**: INR ₹${p.priceINR} / USD $${p.priceUSD}`);
    }
    lines.push('');
  }

  if (courses.length > 0) {
    lines.push('## Top Featured & Trending Courses');
    for (const c of courses) {
      const summary = stripHtml(c.description).slice(0, 140);
      lines.push(
        `- [${c.title}](${baseUrl}/watch/${c.id}) (${c.contentType}, ${c.accessLevel}${c.category ? `, ${c.category}` : ''})${summary ? `: ${summary}` : ''}`
      );
    }
    lines.push('');
  }

  if (blogs.length > 0) {
    lines.push('## Recent Articles');
    for (const b of blogs) {
      lines.push(`- [${b.title}](${baseUrl}/blog/${b.slug})`);
    }
    lines.push('');
  }

  lines.push('## Machine-Readable Indexes');
  lines.push(`- [Full Course & FAQ Index (llms-full.txt)](${baseUrl}/llms-full.txt): Complete catalog listing for AI retrieval`);
  lines.push(`- [XML Sitemap](${baseUrl}/sitemap.xml): Search engine canonical URL index`);

  return new Response(lines.join('\n'), {
    status: 200,
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=600',
    },
  });
}
