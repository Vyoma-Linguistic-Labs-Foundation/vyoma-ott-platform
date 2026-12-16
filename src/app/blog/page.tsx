import type { Metadata } from 'next';
import prisma from '@/lib/prisma';
import { isProductionBuild } from '@/lib/build-phase';
import NavBar from '@/app/components/NavBar';
import SeoImage from '@/app/components/SeoImage';
import Link from 'next/link';
import { buildBreadcrumbSchema, buildPageMetadata, serializeJsonLd } from '@/lib/seo-schema';
import EmojiIcon from '@/app/components/EmojiIcon';

export const revalidate = 60;

export const metadata: Metadata = buildPageMetadata({
  title: 'Vyoma Insights — Sanskrit Literature, Culture & Learning Blog',
  description:
    'Read curated essays on Sanskrit grammar, Valmiki Ramayana, Mahabharata, Indian Knowledge Systems, Digital Sanskrit streaming, and Sanskrit From Home.',
  path: '/blog',
  keywords: [
    'Vyoma Insights blog',
    'Digital Sanskrit articles',
    'Sanskrit From Home study guides',
    'Sanskrit literature essays',
  ],
});

export default async function BlogListingPage() {
  const blogs = isProductionBuild()
    ? []
    : await prisma.blogPost
        .findMany({
          where: { published: true },
          orderBy: { createdAt: 'desc' },
        })
        .catch(() => []);

  const breadcrumbSchema = buildBreadcrumbSchema([
    { name: 'Home', path: '/' },
    { name: 'Blog', path: '/blog' },
  ]);

  return (
    <main style={{ minHeight: '100vh', background: 'var(--background)' }}>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(breadcrumbSchema) }}
      />
      <NavBar />
      <div style={{ padding: 'clamp(96px, 12vw, 160px) 5% 50px', maxWidth: '1000px', margin: '0 auto' }}>
        
        <div style={{ textAlign: 'center', marginBottom: '50px' }}>
          <h1 style={{ fontSize: '3rem', fontWeight: 900, marginBottom: '10px' }}>Vyoma Insights</h1>
          <p style={{ color: '#aaa', fontSize: '1.2rem', margin: 0 }}>Articles, news, and deep-dives into Sanskrit literature.</p>
        </div>

        {blogs.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '100px 20px', color: '#888', fontSize: '1.2rem' }}>
            No articles have been published yet. Check back later!
          </div>
        ) : (
          <div style={{ display: 'grid', gap: '40px' }}>
            {blogs.map(b => (
              <Link href={`/blog/${b.slug}`} key={b.id} style={{ textDecoration: 'none', color: 'inherit' }}>
                <div style={{ 
                  background: 'rgba(255,255,255,0.02)', 
                  border: '1px solid rgba(255,255,255,0.05)', 
                  borderRadius: '24px',
                  display: 'flex',
                  flexDirection: 'row',
                  overflow: 'hidden',
                  transition: 'transform 0.3s, background 0.3s',
                  cursor: 'pointer'
                }} className="blog-card">
                  <style>{`
                    .blog-card:hover {
                      transform: translateY(-5px);
                      background: rgba(255,255,255,0.05) !important;
                    }
                  `}</style>
                  
                  {b.thumbnailUrl && (
                    <div className="blog-card-thumb" style={{ width: '300px', minHeight: '200px', position: 'relative', background: '#111', flexShrink: 0 }}>
                      <SeoImage
                        src={b.thumbnailUrl}
                        alt={`${b.title} — Vyoma Insights`}
                        fill
                        sizes="(max-width: 768px) 100vw, 300px"
                        style={{ objectFit: 'cover' }}
                      />
                    </div>
                  )}
                  
                  <div className="blog-card-body" style={{ padding: '40px', flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
                    <h2 style={{ fontSize: '1.8rem', fontWeight: 800, margin: '0 0 15px 0' }}>{b.title}</h2>
                    <p style={{ color: '#aaa', fontSize: '1.1rem', lineHeight: 1.6, margin: '0 0 25px 0' }}>{b.excerpt}</p>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px 20px', alignItems: 'center', color: '#777', fontSize: '0.9rem' }}>
                      <span><EmojiIcon char="✍" /> {b.author}</span>
                      <span><EmojiIcon char="📅" /> {new Date(b.createdAt).toLocaleDateString()}</span>
                    </div>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>
    </main>
  );
}
