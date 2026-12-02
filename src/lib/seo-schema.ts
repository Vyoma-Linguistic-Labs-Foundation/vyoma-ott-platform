import type { FAQItem } from './faq-data';

export function getBaseUrl(): string {
  const raw = process.env.NEXT_PUBLIC_BASE_URL || 'https://www.vyoma-ott.com';
  return raw.replace(/\/+$/, '');
}

/**
 * Safely serialize JSON-LD for embedding inside <script type="application/ld+json">.
 * Escapes `<` to prevent script breakout / XSS.
 */
export function serializeJsonLd(data: unknown): string {
  return JSON.stringify(data).replace(/</g, '\\u003c');
}

export function stripHtml(input?: string | null): string {
  if (!input) return '';
  return input
    .replace(/<[^>]*>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function buildOrganizationSchema() {
  const baseUrl = getBaseUrl();
  return {
    '@context': 'https://schema.org',
    '@type': 'EducationalOrganization',
    '@id': `${baseUrl}/#organization`,
    name: 'Vyoma Linguistic Labs Foundation',
    alternateName: 'Vyoma Sanskrit OTT',
    url: baseUrl,
    logo: {
      '@type': 'ImageObject',
      url: `${baseUrl}/assets/logo-200-x-70-px.png`,
    },
    description:
      "A non-profit organization pioneering digital Sanskrit education globally through structured OTT video courses, audiobooks, e-books, interactive Sanskrit games, and AI learning tools.",
    sameAs: [
      'https://www.youtube.com/@VyomaSanskrit',
      'https://www.facebook.com/vyomasamskrtam',
      'https://www.instagram.com/vyomasanskrit/',
      'https://x.com/VyomaSanskrit',
      'https://www.linkedin.com/company/vyoma-linguistic-labs-foundation/',
    ],
    contactPoint: {
      '@type': 'ContactPoint',
      contactType: 'customer support',
      email: 'support@vyoma.org',
      availableLanguage: ['English', 'Sanskrit'],
    },
  };
}

export function buildWebSiteSchema() {
  const baseUrl = getBaseUrl();
  return {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    '@id': `${baseUrl}/#website`,
    name: 'Vyoma Sanskrit OTT',
    url: baseUrl,
    publisher: { '@id': `${baseUrl}/#organization` },
    inLanguage: ['en', 'sa'],
    potentialAction: {
      '@type': 'SearchAction',
      target: {
        '@type': 'EntryPoint',
        urlTemplate: `${baseUrl}/explore?search={search_term_string}`,
      },
      'query-input': 'required name=search_term_string',
    },
  };
}

export function buildBreadcrumbSchema(items: { name: string; path: string }[]) {
  const baseUrl = getBaseUrl();
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, idx) => ({
      '@type': 'ListItem',
      position: idx + 1,
      name: item.name,
      item: item.path.startsWith('http') ? item.path : `${baseUrl}${item.path}`,
    })),
  };
}

export function buildCourseSchema(course: {
  id: string;
  title: string;
  description?: string | null;
  metaDescription?: string | null;
  thumbnailUrl?: string | null;
  category?: string | null;
  contentType?: string | null;
  accessLevel?: string | null;
  price?: number | null;
  priceUSD?: number | null;
  seoKeywords?: string | null;
  createdAt?: Date | string | null;
  updatedAt?: Date | string | null;
  episodes?: { id: string; title: string; duration?: number | null }[];
  reviews?: { rating: number }[];
}) {
  const baseUrl = getBaseUrl();
  const courseUrl = `${baseUrl}/watch/${course.id}`;
  const cleanDescription =
    stripHtml(course.metaDescription) ||
    stripHtml(course.description) ||
    `Learn ${course.title} on Vyoma Sanskrit OTT.`;

  const imageUrl = course.thumbnailUrl
    ? course.thumbnailUrl.startsWith('http')
      ? course.thumbnailUrl
      : `${baseUrl}${course.thumbnailUrl.startsWith('/') ? '' : '/'}${course.thumbnailUrl}`
    : `${baseUrl}/assets/Balakanda.jpg`;

  const access = (course.accessLevel || 'FREE').toUpperCase();
  const offers: Record<string, unknown>[] = [];
  if (access === 'FREE') {
    offers.push({
      '@type': 'Offer',
      price: '0',
      priceCurrency: 'INR',
      availability: 'https://schema.org/InStock',
      category: 'Free',
      url: courseUrl,
    });
  } else if (access === 'PAID' && course.price) {
    offers.push({
      '@type': 'Offer',
      price: String(course.price),
      priceCurrency: 'INR',
      availability: 'https://schema.org/InStock',
      url: courseUrl,
    });
    if (course.priceUSD) {
      offers.push({
        '@type': 'Offer',
        price: String(course.priceUSD),
        priceCurrency: 'USD',
        availability: 'https://schema.org/InStock',
        url: courseUrl,
      });
    }
  } else {
    offers.push({
      '@type': 'Offer',
      category: `${access} Subscription`,
      availability: 'https://schema.org/InStock',
      url: `${baseUrl}/subscribe`,
    });
  }

  const ratings = course.reviews || [];
  const aggregateRating =
    ratings.length > 0
      ? {
          '@type': 'AggregateRating',
          ratingValue: (
            ratings.reduce((sum, r) => sum + (r.rating || 5), 0) / ratings.length
          ).toFixed(1),
          reviewCount: ratings.length,
          bestRating: 5,
          worstRating: 1,
        }
      : undefined;

  const schema: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'Course',
    '@id': courseUrl,
    name: course.title,
    description: cleanDescription,
    url: courseUrl,
    image: imageUrl,
    inLanguage: ['sa', 'en'],
    educationalLevel: 'Beginner to Advanced',
    learningResourceType: course.contentType || 'VIDEO',
    about: course.category ? [course.category, 'Sanskrit', 'Indian Knowledge Systems'] : ['Sanskrit'],
    keywords: course.seoKeywords || undefined,
    provider: {
      '@type': 'EducationalOrganization',
      name: 'Vyoma Linguistic Labs Foundation',
      url: baseUrl,
    },
    offers,
    isAccessibleForFree: access === 'FREE',
    datePublished: course.createdAt ? new Date(course.createdAt).toISOString() : undefined,
    dateModified: course.updatedAt ? new Date(course.updatedAt).toISOString() : undefined,
    numberOfCredits: course.episodes?.length || undefined,
    hasCourseInstance: {
      '@type': 'CourseInstance',
      courseMode: 'online',
      courseWorkload: course.episodes?.length
        ? `${course.episodes.length} lessons`
        : undefined,
    },
  };

  if (aggregateRating) {
    schema.aggregateRating = aggregateRating;
  }

  return schema;
}

export function buildBlogPostSchema(blog: {
  slug: string;
  title: string;
  content: string;
  author?: string | null;
  thumbnailUrl?: string | null;
  createdAt: Date | string;
  updatedAt: Date | string;
}) {
  const baseUrl = getBaseUrl();
  const url = `${baseUrl}/blog/${blog.slug}`;
  const cleanText = stripHtml(blog.content);
  const imageUrl = blog.thumbnailUrl
    ? blog.thumbnailUrl.startsWith('http')
      ? blog.thumbnailUrl
      : `${baseUrl}${blog.thumbnailUrl.startsWith('/') ? '' : '/'}${blog.thumbnailUrl}`
    : `${baseUrl}/assets/Balakanda.jpg`;

  return {
    '@context': 'https://schema.org',
    '@type': 'BlogPosting',
    '@id': url,
    mainEntityOfPage: {
      '@type': 'WebPage',
      '@id': url,
    },
    headline: blog.title,
    description: cleanText.slice(0, 220),
    articleBody: cleanText.slice(0, 2000),
    image: imageUrl,
    author: {
      '@type': 'Person',
      name: blog.author || 'Vyoma Editorial Team',
    },
    publisher: {
      '@type': 'EducationalOrganization',
      name: 'Vyoma Linguistic Labs Foundation',
      url: baseUrl,
      logo: {
        '@type': 'ImageObject',
        url: `${baseUrl}/assets/logo-200-x-70-px.png`,
      },
    },
    datePublished: new Date(blog.createdAt).toISOString(),
    dateModified: new Date(blog.updatedAt).toISOString(),
    inLanguage: ['en', 'sa'],
  };
}

export function buildFaqSchema(items: FAQItem[]) {
  const baseUrl = getBaseUrl();
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    '@id': `${baseUrl}/faq#faqpage`,
    mainEntity: items.map((item) => ({
      '@type': 'Question',
      name: item.question,
      acceptedAnswer: {
        '@type': 'Answer',
        text: item.answer,
      },
    })),
  };
}

export function buildCollectionListSchema(params: {
  name: string;
  description: string;
  path: string;
  items: { id: string; title: string }[];
}) {
  const baseUrl = getBaseUrl();
  const url = `${baseUrl}${params.path}`;
  return {
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    '@id': url,
    name: params.name,
    description: params.description,
    url,
    mainEntity: {
      '@type': 'ItemList',
      numberOfItems: params.items.length,
      itemListElement: params.items.slice(0, 30).map((item, idx) => ({
        '@type': 'ListItem',
        position: idx + 1,
        name: item.title,
        url: `${baseUrl}/watch/${item.id}`,
      })),
    },
  };
}
