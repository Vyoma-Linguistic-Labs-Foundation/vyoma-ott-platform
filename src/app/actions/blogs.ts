"use server";

import prisma from '@/lib/prisma';
import { revalidatePath } from 'next/cache';
import { requireStaff } from '@/lib/auth';

function normalizeSlug(raw: string): string {
  return raw
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/(^-|-$)+/g, '');
}

export async function createBlogPost(formData: FormData) {
  try {
    await requireStaff('content');
    const title = ((formData.get('title') as string) || '').trim();
    const rawSlug = ((formData.get('slug') as string) || title).trim();
    const slug = normalizeSlug(rawSlug);
    const excerpt = ((formData.get('excerpt') as string) || '').trim();
    const content = ((formData.get('content') as string) || '').trim();
    const author = ((formData.get('author') as string) || 'Admin').trim();
    const thumbnailUrl = ((formData.get('thumbnailUrl') as string) || '').trim() || null;
    const published = formData.get('published') === 'true';

    if (!title || !slug || !excerpt || !content) {
      return { success: false, error: 'Title, URL slug, excerpt, and content are required.' };
    }

    await prisma.blogPost.create({
      data: {
        title,
        slug,
        excerpt,
        content,
        author,
        thumbnailUrl,
        published,
      },
    });

    revalidatePath('/blog');
    revalidatePath('/admin/blogs');
    return { success: true };
  } catch (err: any) {
    if (err?.code === 'P2002') {
      return { success: false, error: 'A blog post with this URL slug already exists.' };
    }
    return { success: false, error: err?.message || 'Failed to create blog post.' };
  }
}

export async function updateBlogPost(id: string, formData: FormData) {
  try {
    await requireStaff('content');
    const title = ((formData.get('title') as string) || '').trim();
    const rawSlug = ((formData.get('slug') as string) || title).trim();
    const slug = normalizeSlug(rawSlug);
    const excerpt = ((formData.get('excerpt') as string) || '').trim();
    const content = ((formData.get('content') as string) || '').trim();
    const author = ((formData.get('author') as string) || 'Admin').trim();
    const thumbnailUrl = ((formData.get('thumbnailUrl') as string) || '').trim() || null;
    const published = formData.get('published') === 'true';

    if (!title || !slug || !excerpt || !content) {
      return { success: false, error: 'Title, URL slug, excerpt, and content are required.' };
    }

    await prisma.blogPost.update({
      where: { id },
      data: {
        title,
        slug,
        excerpt,
        content,
        author,
        thumbnailUrl,
        published,
      },
    });

    revalidatePath('/blog');
    revalidatePath(`/blog/${slug}`);
    revalidatePath('/admin/blogs');
    return { success: true };
  } catch (err: any) {
    if (err?.code === 'P2002') {
      return { success: false, error: 'Another blog post already uses that URL slug.' };
    }
    return { success: false, error: err?.message || 'Failed to update blog post.' };
  }
}

export async function deleteBlogPost(id: string) {
  try {
    await requireStaff('content');
    await prisma.blogPost.delete({ where: { id } });
    revalidatePath('/blog');
    revalidatePath('/admin/blogs');
    return { success: true };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Failed to delete blog post.' };
  }
}

export async function toggleBlogPublish(id: string, published: boolean) {
  try {
    await requireStaff('content');
    const blog = await prisma.blogPost.update({
      where: { id },
      data: { published },
    });
    revalidatePath('/blog');
    revalidatePath(`/blog/${blog.slug}`);
    revalidatePath('/admin/blogs');
    return { success: true };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Failed to change publish state.' };
  }
}
