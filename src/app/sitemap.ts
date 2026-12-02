import { MetadataRoute } from 'next';
import { prisma } from '@/lib/prisma';
import { getBaseUrl } from '@/lib/seo-schema';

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
    { path: '/video', priority: 0.8, freq: 'weekly' as const },
    { path: '/ebook', priority: 0.8, freq: 'weekly' as const },
    { path: '/audiobook', priority: 0.8, freq: 'weekly' as const },
    { path: '/podcast', priority: 0.8, freq: 'weekly' as const },
    { path: '/game', priority: 0.8, freq: 'weekly' as const },
    { path: '/shorts', priority: 0.7, freq: 'weekly' as const },
    { path: '/tools/grammar-analyzer', priority: 0.8, freq: 'monthly' as const },
    { path: '/tools/shloka-memorizer', priority: 0.8, freq: 'monthly' as const },
    { path: '/subscribe', priority: 0.8, freq: 'weekly' as const },
    { path: '/gift', priority: 0.7, freq: 'weekly' as const },
    { path: '/blog', priority: 0.8, freq: 'daily' as const },
    { path: '/faq', priority: 0.8, freq: 'monthly' as const },
    { path: '/about-us', priority: 0.7, freq: 'monthly' as const },
    { path: '/llms.txt', priority: 0.6, freq: 'daily' as const },
    { path: '/llms-full.txt', priority: 0.5, freq: 'daily' as const },
  ];

  const routes = staticPaths.map((r) => ({
    url: `${baseUrl}${r.path}`,
    lastModified: new Date(),
    changeFrequency: r.freq,
    priority: r.priority,
  }));

  try {
    // 2. Fetch all dynamic courses with canonical /watch/[id] URLs
    const [courses, blogs] = await Promise.all([
      prisma.course.findMany({
        select: { id: true, category: true, updatedAt: true },
      }),
      prisma.blogPost.findMany({
        where: { published: true },
        select: { slug: true, updatedAt: true },
      }),
    ]);

    const courseRoutes = courses.map((course) => ({
      url: `${baseUrl}/watch/${course.id}`,
      lastModified: course.updatedAt,
      changeFrequency: 'weekly' as const,
      priority: 0.8,
    }));

    // 3. Unique genre/category routes
    const uniqueCategories = Array.from(
      new Set(courses.map((c) => c.category?.trim()).filter((c): c is string => Boolean(c)))
    );
    const genreRoutes = uniqueCategories.map((cat) => ({
      url: `${baseUrl}/genre/${encodeURIComponent(cat.replace(/\s+/g, '-'))}`,
      lastModified: new Date(),
      changeFrequency: 'weekly' as const,
      priority: 0.7,
    }));

    const blogRoutes = blogs.map((blog) => ({
      url: `${baseUrl}/blog/${blog.slug}`,
      lastModified: blog.updatedAt,
      changeFrequency: 'monthly' as const,
      priority: 0.6,
    }));

    return [...routes, ...courseRoutes, ...genreRoutes, ...blogRoutes];
  } catch (error) {
    console.error('Error generating sitemap:', error);
    return routes; // Fallback to static routes
  }
}
