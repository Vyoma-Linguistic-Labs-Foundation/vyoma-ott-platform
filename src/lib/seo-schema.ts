import type { Metadata } from 'next';
import { SUPPORT_EMAIL } from './contact';
import type { FAQItem } from './faq-data';
import { realDescription } from '@/lib/course-text';

export function getBaseUrl(): string {
  const raw = process.env.NEXT_PUBLIC_BASE_URL || 'https://www.vyoma-ott.com';
  return raw.replace(/\/+$/, '');
}

export function resolveAbsoluteAssetUrl(pathOrUrl?: string | null, fallback = '/assets/Balakanda.jpg'): string {
  const baseUrl = getBaseUrl();
  const target = (pathOrUrl || '').trim() || fallback;
  if (target.startsWith('http://') || target.startsWith('https://')) {
    return target;
  }
  return `${baseUrl}${target.startsWith('/') ? '' : '/'}${target}`;
}

export function normalizeImageAlt(
  explicitAlt?: string | null,
  title?: string | null,
  category?: string | null
): string {
  const cleanExplicit = stripHtml(explicitAlt);
  if (cleanExplicit) return cleanExplicit;
  const cleanTitle = stripHtml(title);
  const cleanCategory = stripHtml(category);
  if (cleanTitle && cleanCategory) {
    return `${cleanTitle} — ${cleanCategory} on Vyoma Digital Sanskrit`;
  }
  if (cleanTitle) {
    return `${cleanTitle} — Vyoma Sanskrit OTT`;
  }
  return 'Vyoma Digital Sanskrit OTT artwork';
}

export function buildPageMetadata(params: {
  title: string;
  description: string;
  path: string;
  keywords?: string[];
  image?: string | null;
  imageAlt?: string;
  type?: 'website' | 'article' | 'video.other';
}): Metadata {
  const canonicalUrl = params.path.startsWith('/') ? params.path : `/${params.path}`;
  const ogImage = params.image || '/assets/Balakanda.jpg';
  const alt = params.imageAlt || `${params.title}${TITLE_SUFFIX}`;

  return {
    title: params.title,
    description: params.description,
    keywords: params.keywords,
    alternates: {
      canonical: canonicalUrl,
    },
    openGraph: {
      title: params.title === HOME_TITLE ? HOME_TITLE : `${params.title}${TITLE_SUFFIX}`,
      description: params.description,
      url: canonicalUrl,
      siteName: SITE_NAME,
      locale: 'en_IN',
      type: params.type || 'website',
      images: [
        {
          url: ogImage,
          alt,
        },
      ],
    },
    twitter: {
      card: 'summary_large_image',
      title: params.title === HOME_TITLE ? HOME_TITLE : `${params.title}${TITLE_SUFFIX}`,
      description: params.description,
      images: [ogImage],
    },
  };
}

/** Titles follow the original site: "Page – digitalsanskrit.com"; the home page has its own. */
export const SITE_NAME = 'digitalsanskrit.com';
export const TITLE_SUFFIX = ' – digitalsanskrit.com';
export const HOME_TITLE = "digitalsanskrit.com – Vyoma | World's First Sanskrit Educational OTT";

/** Removes old brand endings ("| Digital Sanskrit | Stream on Vyoma OTT", "| Sanskrit From Home | Structured Online Course", "| Vyoma Sanskrit OTT"…). */
export function stripBrandSuffix(title: string): string {
  return title
    .replace(/\s*\|\s*(Digital Sanskrit\s*\|\s*Stream on Vyoma OTT|Sanskrit From Home\s*\|\s*Structured Online Course|Stream on Vyoma OTT|Vyoma Sanskrit OTT|Vyoma OTT|Digital Sanskrit)\s*$/i, '')
    .replace(/\s*[–—-]\s*digitalsanskrit\.com\s*$/i, '')
    .trim();
}

export function deriveCourseSeoDefaults(course: {
  title: string;
  description?: string | null;
  category?: string | null;
  contentType?: string | null;
}) {
  const cleanTitle = stripHtml(course.title);
  const cleanCat = stripHtml(course.category) || 'Sanskrit';
  const cleanType = (course.contentType || 'VIDEO').toUpperCase();
  const isCourseLearning = cleanType === 'PROGRAM' || cleanCat.toLowerCase().includes('grammar') || cleanCat.toLowerCase().includes('language') || cleanCat.toLowerCase().includes('iks') || cleanCat.toLowerCase().includes('shaastra');

  void isCourseLearning;
  // The site-wide template adds " – digitalsanskrit.com"
  const metaTitle = cleanTitle.slice(0, 75);
  const rawDesc = stripHtml(realDescription(course.description));
  const metaDescription = (
    rawDesc
      ? rawDesc.slice(0, 155)
      : `Explore ${cleanTitle} (${cleanCat}) on Vyoma — stream on Digital Sanskrit or learn structured Sanskrit From Home with quizzes and certificates.`
  ).slice(0, 160);

  const imageAlt = `${cleanTitle} (${cleanCat}) — ${isCourseLearning ? 'Sanskrit From Home course' : 'Digital Sanskrit streaming'} cover art`.slice(0, 140);

  const keywordParts = [
    cleanTitle,
    cleanCat,
    'Digital Sanskrit',
    'Sanskrit From Home',
    cleanType === 'EBOOK'
      ? 'Sanskrit e-book'
      : cleanType === 'AUDIOBOOK' || cleanType === 'PODCAST'
        ? 'Sanskrit audio streaming'
        : cleanType === 'GAME'
          ? 'interactive Sanskrit game'
          : 'Sanskrit video course',
    'Vyoma Sanskrit OTT',
  ];
  const seoKeywords = Array.from(new Set(keywordParts.filter(Boolean))).join(', ');

  return { metaTitle, metaDescription, imageAlt, seoKeywords };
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
    alternateName: ['Vyoma Sanskrit OTT', 'Digital Sanskrit', 'Sanskrit From Home'],
    url: baseUrl,
    logo: {
      '@type': 'ImageObject',
      url: `${baseUrl}/assets/logo-200-x-70-px.png`,
    },
    description:
      'A non-profit organization pioneering Digital Sanskrit streaming (epics, bhajans, audiobooks, e-books) and Sanskrit From Home structured online courses, practice tools, and certifications.',
    knowsAbout: [
      'Digital Sanskrit',
      'Sanskrit From Home',
      'Sanskrit Grammar',
      'Srimad Valmiki Ramayana',
      'Mahabharata',
      'Bhagavad Gita',
      'Sanskrit Bhajans and Stotras',
      'Indian Knowledge Systems',
    ],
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
      email: SUPPORT_EMAIL,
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
    name: 'Vyoma Sanskrit OTT — Digital Sanskrit & Sanskrit From Home',
    alternateName: ['Digital Sanskrit', 'Sanskrit From Home'],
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

export function buildFaqSchema(items: FAQItem[], path = '/faq') {
  const baseUrl = getBaseUrl();
  const cleanPath = path.startsWith('/') ? path : `/${path}`;
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    '@id': `${baseUrl}${cleanPath}#faqpage`,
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

export function formatIsoDuration(seconds?: number | null): string | undefined {
  if (!seconds || !Number.isFinite(seconds) || seconds <= 0) return undefined;
  const total = Math.round(seconds);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return `PT${h > 0 ? `${h}H` : ''}${m > 0 ? `${m}M` : ''}${s > 0 || (h === 0 && m === 0) ? `${s}S` : ''}`;
}

export function buildVideoObjectSchema(params: {
  id: string;
  name: string;
  description?: string | null;
  thumbnailUrl?: string | null;
  uploadDate?: Date | string | null;
  durationSeconds?: number | null;
  embedPath?: string;
  contentUrl?: string | null;
  category?: string | null;
  keywords?: string | null;
  interactionCount?: number | null;
}) {
  const baseUrl = getBaseUrl();
  const watchPath = params.embedPath || `/watch/${params.id}`;
  const pageUrl = watchPath.startsWith('http') ? watchPath : `${baseUrl}${watchPath}`;
  const cleanDesc =
    stripHtml(params.description).slice(0, 300) ||
    `Stream ${params.name} on Digital Sanskrit by Vyoma OTT.`;
  const isoDuration = formatIsoDuration(params.durationSeconds);

  const schema: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'VideoObject',
    '@id': `${pageUrl}#video`,
    name: params.name,
    description: cleanDesc,
    thumbnailUrl: [resolveAbsoluteAssetUrl(params.thumbnailUrl)],
    uploadDate: params.uploadDate
      ? new Date(params.uploadDate).toISOString()
      : new Date().toISOString(),
    embedUrl: pageUrl,
    url: pageUrl,
    inLanguage: ['sa', 'en'],
    genre: params.category || 'Sanskrit Education',
    keywords: params.keywords || 'Digital Sanskrit, Sanskrit From Home, Vyoma OTT',
    publisher: {
      '@id': `${baseUrl}/#organization`,
    },
  };

  if (isoDuration) {
    schema.duration = isoDuration;
  }
  if (params.contentUrl && (params.contentUrl.startsWith('http://') || params.contentUrl.startsWith('https://'))) {
    schema.contentUrl = params.contentUrl;
  }
  if (typeof params.interactionCount === 'number' && params.interactionCount > 0) {
    schema.interactionStatistic = {
      '@type': 'InteractionCounter',
      interactionType: { '@type': 'WatchAction' },
      userInteractionCount: params.interactionCount,
    };
  }

  return schema;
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
