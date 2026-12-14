import { MetadataRoute } from 'next';
import { getBaseUrl } from '@/lib/seo-schema';

export default function robots(): MetadataRoute.Robots {
  const baseUrl = getBaseUrl();
  const disallowed = ['/admin/', '/api/', '/checkout/', '/profile/', '/unsubscribe/'];

  return {
    rules: [
      {
        userAgent: '*',
        allow: ['/', '/llms.txt', '/llms-full.txt'],
        disallow: disallowed,
      },
      // Explicitly allow major AI / Generative Search Engine crawlers
      { userAgent: 'GPTBot', allow: ['/', '/llms.txt', '/llms-full.txt'], disallow: disallowed },
      { userAgent: 'OAI-SearchBot', allow: ['/', '/llms.txt', '/llms-full.txt'], disallow: disallowed },
      { userAgent: 'ChatGPT-User', allow: ['/', '/llms.txt', '/llms-full.txt'], disallow: disallowed },
      { userAgent: 'PerplexityBot', allow: ['/', '/llms.txt', '/llms-full.txt'], disallow: disallowed },
      { userAgent: 'Google-Extended', allow: ['/', '/llms.txt', '/llms-full.txt'], disallow: disallowed },
      { userAgent: 'ClaudeBot', allow: ['/', '/llms.txt', '/llms-full.txt'], disallow: disallowed },
      { userAgent: 'anthropic-ai', allow: ['/', '/llms.txt', '/llms-full.txt'], disallow: disallowed },
      { userAgent: 'Applebot-Extended', allow: ['/', '/llms.txt', '/llms-full.txt'], disallow: disallowed },
    ],
    sitemap: `${baseUrl}/sitemap.xml`,
    host: baseUrl,
  };
}
