import type { Metadata } from 'next';
import { buildBreadcrumbSchema, buildPageMetadata, serializeJsonLd } from '@/lib/seo-schema';

export const metadata: Metadata = buildPageMetadata({
  title: 'AI Sanskrit Grammar & Sandhi Analyzer',
  description:
    'Analyze Sanskrit sentences, split Sandhi compounds, and inspect Dhatu roots & Vibhakti cases online with Sanskrit From Home AI tools.',
  path: '/tools/grammar-analyzer',
  keywords: [
    'Sanskrit From Home grammar tool',
    'Sanskrit Sandhi splitter online',
    'AI Sanskrit grammar analyzer',
    'Vibhakti Dhatu analyzer',
  ],
});

export default function GrammarAnalyzerLayout({ children }: { children: React.ReactNode }) {
  const breadcrumbSchema = buildBreadcrumbSchema([
    { name: 'Home', path: '/' },
    { name: 'AI Grammar & Sandhi Analyzer', path: '/tools/grammar-analyzer' },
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
