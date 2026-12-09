import type { Metadata } from 'next';
import { buildBreadcrumbSchema, buildPageMetadata, serializeJsonLd } from '@/lib/seo-schema';

export const metadata: Metadata = buildPageMetadata({
  title: 'Shloka Memorizer Game — Interactive Verse Practice',
  description:
    'Practice and memorize Bhagavad Gita verses, stotras, and Sanskrit shlokas step-by-step with the Sanskrit From Home Memorizer Game.',
  path: '/tools/shloka-memorizer',
  keywords: [
    'Sanskrit From Home shloka memorizer',
    'memorize Sanskrit shlokas online',
    'Bhagavad Gita memorization game',
    'Digital Sanskrit interactive tools',
  ],
});

export default function ShlokaMemorizerLayout({ children }: { children: React.ReactNode }) {
  const breadcrumbSchema = buildBreadcrumbSchema([
    { name: 'Home', path: '/' },
    { name: 'Shloka Memorizer Game', path: '/tools/shloka-memorizer' },
  ]);

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(breadcrumbSchema) }}
      />
      {children}
    </>
  );
}
