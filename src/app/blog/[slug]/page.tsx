import type { Metadata } from 'next';
import prisma from '@/lib/prisma';
import NavBar from '@/app/components/NavBar';
import { notFound } from 'next/navigation';
import { buildBlogPostSchema, buildBreadcrumbSchema, serializeJsonLd, stripHtml } from '@/lib/seo-schema';
import EmojiIcon from '@/app/components/EmojiIcon';

// Was `revalidate = 3600`, which never applied (the root layout made every page dynamic).
// Kept per request for now: prerendering it needs the database at build time.
export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const blog = await prisma.blogPost.findUnique({ where: { slug } }).catch(() => null);

  if (!blog || !blog.published) {
    return {
      title: 'Article | Vyoma Sanskrit OTT',
      description: 'Read articles on Sanskrit, Indian Knowledge Systems, and Vedic studies.',
    };
  }

  const description = stripHtml(blog.content).slice(0, 160) || blog.title;
  const image = blog.thumbnailUrl || '/assets/Balakanda.jpg';
  const canonicalUrl = `/blog/${blog.slug}`;

  return {
    title: blog.title,
    description,
    alternates: {
      canonical: canonicalUrl,
    },
    openGraph: {
      title: blog.title,
      description,
      url: canonicalUrl,
      type: 'article',
      publishedTime: blog.createdAt.toISOString(),
      modifiedTime: blog.updatedAt.toISOString(),
      authors: blog.author ? [blog.author] : ['Vyoma Editorial Team'],
      images: [{ url: image, alt: blog.title }],
    },
    twitter: {
      card: 'summary_large_image',
      title: blog.title,
      description,
      images: [image],
    },
  };
}

export default async function BlogPostPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const blog = await prisma.blogPost.findUnique({
    where: { slug }
  });

  if (!blog || !blog.published) {
    notFound();
  }

  const blogJsonLd = buildBlogPostSchema(blog);
  const breadcrumbJsonLd = buildBreadcrumbSchema([
    { name: 'Home', path: '/' },
    { name: 'Blog', path: '/blog' },
    { name: blog.title, path: `/blog/${blog.slug}` },
  ]);

  return (
    <main style={{ minHeight: '100vh', background: 'var(--background)' }}>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd([blogJsonLd, breadcrumbJsonLd]) }}
      />
      <NavBar />
      
      {blog.thumbnailUrl && (
        <div style={{ width: '100%', height: '400px', position: 'relative', marginTop: '135px' }}>
          <img src={blog.thumbnailUrl} alt={blog.title} style={{ width: '100%', height: '100%', objectFit: 'cover', opacity: 0.5 }} />
          <div style={{ position: 'absolute', bottom: 0, left: 0, width: '100%', height: '100%', background: 'linear-gradient(0deg, var(--background) 0%, transparent 100%)' }} />
        </div>
      )}

      <div style={{ padding: blog.thumbnailUrl ? '0 5% 50px' : '160px 5% 50px', maxWidth: '800px', margin: '0 auto', position: 'relative', zIndex: 10 }}>
        <h1 style={{ fontSize: '3rem', fontWeight: 900, marginBottom: '20px', lineHeight: 1.2 }}>{blog.title}</h1>
        
        <div style={{ display: 'flex', gap: '20px', alignItems: 'center', color: '#888', fontSize: '1rem', borderBottom: '1px solid rgba(255,255,255,0.1)', paddingBottom: '30px', marginBottom: '40px' }}>
          <span><strong><EmojiIcon char="✍" /> {blog.author}</strong></span>
          <span><EmojiIcon char="📅" /> {new Date(blog.createdAt).toLocaleDateString()}</span>
        </div>

        {/* Since content is plain HTML/Text for V1, we use dangerouslySetInnerHTML */}
        <div 
          style={{ fontSize: '1.15rem', lineHeight: 1.8, color: '#ddd' }} 
          className="blog-content"
          dangerouslySetInnerHTML={{ __html: blog.content }} 
        />
        
        <style>{`
          .blog-content p { margin-bottom: 1.5em; }
          .blog-content h2 { margin-top: 2em; margin-bottom: 0.5em; color: white; }
          .blog-content h3 { margin-top: 1.5em; margin-bottom: 0.5em; color: white; }
          .blog-content a { color: #f26422; text-decoration: underline; }
          .blog-content blockquote { border-left: 4px solid #f26422; padding-left: 20px; color: #aaa; font-style: italic; margin-left: 0; }
          .blog-content ul { padding-left: 20px; margin-bottom: 1.5em; }
          .blog-content li { margin-bottom: 0.5em; }
        `}</style>

      </div>
    </main>
  );
}
