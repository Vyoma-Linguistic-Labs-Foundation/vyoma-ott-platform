import { MetadataRoute } from 'next';
import { prisma } from '@/lib/prisma';
import { getBaseUrl } from '@/lib/seo-schema';
import { CATEGORY_LANDINGS, resolveCategoryLanding } from '@/lib/seo-categories';
import { canonicalCourseSlug, dedupeAliasCourses } from '@/lib/course-redirects';
import { EXCLUDE_MICRO_LEARNING_WHERE } from '@/lib/micro-learning';

// Generated per request: it lists courses and blog posts from the database, which is not
// available at build time (a build-time sitemap had no courses or posts at all).
export const dynamic = 'force-dynamic';

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const baseUrl = getBaseUrl();

  // 1. Core static & media hub routes
  const staticPaths = [
    { path: '', priority: 1.0, freq: 'daily' as const },
    { path: '/explore', priority: 0.9, freq: 'daily' as const },
    { path: '/trending', priority: 0.9, freq: 'daily' as const },
    { path: '/whats-new', priority: 0.8, freq: 'daily' as const },
    { path: '/video', priority: 0.85, freq: 'weekly' as const },
    { path: '/ebook', priority: 0.85, freq: 'weekly' as const },
    { path: '/audiobook', priority: 0.85, freq: 'weekly' as const },
    { path: '/podcast', priority: 0.85, freq: 'weekly' as const },
    { path: '/game', priority: 0.85, freq: 'weekly' as const },
    { path: '/shorts', priority: 0.75, freq: 'weekly' as const },
    { path: '/tools/grammar-analyzer', priority: 0.8, freq: 'monthly' as const },
    { path: '/tools/shloka-memorizer', priority: 0.8, freq: 'monthly' as const },
    { path: '/find-my-plan', priority: 0.9, freq: 'weekly' as const },
    { path: '/subscribe', priority: 0.85, freq: 'weekly' as const },
    { path: '/gift', priority: 0.7, freq: 'weekly' as const },
    { path: '/blog', priority: 0.85, freq: 'daily' as const },
    { path: '/testimonials', priority: 0.7, freq: 'weekly' as const },
    { path: '/faq', priority: 0.8, freq: 'monthly' as const },
    { path: '/about-us', priority: 0.75, freq: 'monthly' as const },
    { path: '/llms.txt', priority: 0.6, freq: 'daily' as const },
    { path: '/llms-full.txt', priority: 0.5, freq: 'daily' as const },
  ];

  const routes = staticPaths.map((r) => ({
    url: `${baseUrl}${r.path}`,
    lastModified: new Date(),
    changeFrequency: r.freq,
    priority: r.priority,
  }));

  // Curated canonical category landing routes (Bhajans, Ramayana, Mahabharata, Kids, Culture, etc.)
  const canonicalGenreSlugs = new Set<string>(Object.keys(CATEGORY_LANDINGS));

  try {
    const [courses, blogs] = await Promise.all([
      prisma.course.findMany({
        where: { isPrivate: false, ...EXCLUDE_MICRO_LEARNING_WHERE },
        select: { id: true, category: true, updatedAt: true },
      }),
      prisma.blogPost.findMany({
        where: { published: true },
        select: { slug: true, updatedAt: true },
      }),
    ]);

    const courseRoutes = dedupeAliasCourses(courses).map((course) => ({
      url: `${baseUrl}/watch/${canonicalCourseSlug(course.id)}`,
      lastModified: course.updatedAt,
      changeFrequency: 'weekly' as const,
      priority: 0.8,
    }));

    // Include normalized/canonical category slugs without duplicate unnormalized variants
    for (const c of courses) {
      const rawCat = c.category?.trim();
      if (!rawCat) continue;
      const firstCat = rawCat.split(',')[0]?.trim();
      if (!firstCat) continue;
      const { config, normalizedKey } = resolveCategoryLanding(firstCat);
      if (config) {
        canonicalGenreSlugs.add(config.slug);
      } else if (normalizedKey) {
        canonicalGenreSlugs.add(normalizedKey);
      }
    }

    const genreRoutes = Array.from(canonicalGenreSlugs).map((slug) => ({
      url: `${baseUrl}/genre/${slug}`,
      lastModified: new Date(),
      changeFrequency: 'weekly' as const,
      priority: 0.8,
    }));

    const blogRoutes = blogs.map((blog) => ({
      url: `${baseUrl}/blog/${blog.slug}`,
      lastModified: blog.updatedAt,
      changeFrequency: 'monthly' as const,
      priority: 0.65,
    }));

    return [...routes, ...genreRoutes, ...courseRoutes, ...blogRoutes];
  } catch (error) {
    console.error('Error generating sitemap:', error);
    const fallbackGenres = Array.from(canonicalGenreSlugs).map((slug) => ({
      url: `${baseUrl}/genre/${slug}`,
      lastModified: new Date(),
      changeFrequency: 'weekly' as const,
      priority: 0.8,
    }));
    return [...routes, ...fallbackGenres];
  }
}
