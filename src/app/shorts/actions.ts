"use server";
import prisma from '@/lib/prisma';
import { revalidatePath } from 'next/cache';
import { requireStaff } from '@/lib/auth';
import { validateMicroClip, microKeyFromUrl } from '@/lib/micro-learning';
import { deleteMicroObject } from '@/lib/micro-learning-storage';

/**
 * Micro Learning clips are Courses with contentType SHORT and one episode holding the video.
 * Every action is limited to content staff (Admin, Super Admin, Manager).
 */

export type MicroClipRow = {
  id: string;
  title: string;
  description: string;
  videoUrl: string;
  thumbnailUrl: string;
  durationSeconds: number | null;
  hidden: boolean;
  views: number;
  createdAt: string;
};

type ActionResult = { success: true; id?: string } | { success: false; error: string; fieldErrors?: Record<string, string> };

function readForm(formData: FormData) {
  const durationRaw = Number(formData.get('durationSeconds'));
  return {
    title: String(formData.get('title') || '').trim(),
    description: String(formData.get('description') || '').trim(),
    videoUrl: String(formData.get('videoUrl') || '').trim(),
    thumbnailUrl: String(formData.get('thumbnailUrl') || '').trim(),
    durationSeconds: Number.isFinite(durationRaw) && durationRaw > 0 ? Math.round(durationRaw) : null,
    hidden: formData.get('hidden') === 'on' || formData.get('hidden') === 'true',
  };
}

function refresh() {
  revalidatePath('/shorts');
  revalidatePath('/admin/shorts');
}

export async function listMicroClips(): Promise<MicroClipRow[]> {
  await requireStaff('content');
  const rows = await prisma.course.findMany({
    where: { contentType: 'SHORT' },
    orderBy: { createdAt: 'desc' },
    include: { episodes: { orderBy: { order: 'asc' }, take: 1 } },
  });
  return rows.map(r => ({
    id: r.id,
    title: r.title,
    description: r.description || '',
    videoUrl: r.episodes[0]?.videoUrl || '',
    thumbnailUrl: r.thumbnailUrl || '',
    durationSeconds: r.episodes[0]?.duration ?? null,
    hidden: r.isPrivate,
    views: r.views,
    createdAt: r.createdAt.toISOString(),
  }));
}

export async function createShort(formData: FormData): Promise<ActionResult> {
  await requireStaff('content');
  const input = readForm(formData);
  const fieldErrors = validateMicroClip(input);
  if (Object.keys(fieldErrors).length) return { success: false, error: 'Please fix the highlighted fields.', fieldErrors };

  try {
    const short = await prisma.course.create({
      data: {
        title: input.title,
        description: input.description,
        thumbnailUrl: input.thumbnailUrl,
        category: 'Shorts',
        contentType: 'SHORT',
        accessLevel: 'FREE',
        featuredInSlider: false,
        isPrivate: input.hidden,
        episodes: {
          create: { title: input.title, videoUrl: input.videoUrl, duration: input.durationSeconds ?? 60, order: 1 },
        },
      },
    });
    refresh();
    return { success: true, id: short.id };
  } catch (e) {
    console.error('createShort failed:', e);
    return { success: false, error: 'Could not save the clip. Please try again.' };
  }
}

export async function updateShort(id: string, formData: FormData): Promise<ActionResult> {
  await requireStaff('content');
  const input = readForm(formData);
  const fieldErrors = validateMicroClip(input);
  if (Object.keys(fieldErrors).length) return { success: false, error: 'Please fix the highlighted fields.', fieldErrors };

  const existing = await prisma.course.findFirst({
    where: { id, contentType: 'SHORT' },
    include: { episodes: { orderBy: { order: 'asc' }, take: 1 } },
  });
  if (!existing) return { success: false, error: 'This clip no longer exists.' };
  const episode = existing.episodes[0];

  try {
    await prisma.$transaction([
      prisma.course.update({
        where: { id },
        data: { title: input.title, description: input.description, thumbnailUrl: input.thumbnailUrl, isPrivate: input.hidden },
      }),
      episode
        ? prisma.episode.update({
            where: { id: episode.id },
            data: {
              title: input.title,
              videoUrl: input.videoUrl,
              ...(input.durationSeconds ? { duration: input.durationSeconds } : {}),
            },
          })
        : prisma.episode.create({
            data: { courseId: id, title: input.title, videoUrl: input.videoUrl, duration: input.durationSeconds ?? 60, order: 1 },
          }),
    ]);
  } catch (e) {
    console.error('updateShort failed:', e);
    return { success: false, error: 'Could not save the clip. Please try again.' };
  }

  // Remove files this clip no longer points to (only ones we uploaded under u/shorts/).
  const cdn = process.env.MEDIA_CDN_URL || '';
  const replaced = [
    episode?.videoUrl !== input.videoUrl ? microKeyFromUrl(episode?.videoUrl, cdn) : null,
    existing.thumbnailUrl !== input.thumbnailUrl ? microKeyFromUrl(existing.thumbnailUrl, cdn) : null,
  ].filter((k): k is string => Boolean(k));
  await Promise.all(replaced.map(deleteMicroObject));

  refresh();
  return { success: true, id };
}

export async function setShortHidden(id: string, hidden: boolean): Promise<ActionResult> {
  await requireStaff('content');
  const result = await prisma.course.updateMany({ where: { id, contentType: 'SHORT' }, data: { isPrivate: hidden } });
  if (!result.count) return { success: false, error: 'This clip no longer exists.' };
  refresh();
  return { success: true, id };
}

export async function deleteShort(id: string): Promise<ActionResult> {
  await requireStaff('content');
  const existing = await prisma.course.findFirst({
    where: { id, contentType: 'SHORT' },
    include: { episodes: true },
  });
  if (!existing) return { success: false, error: 'This clip no longer exists.' };

  try {
    await prisma.course.delete({ where: { id } });
  } catch (e) {
    console.error('deleteShort failed:', e);
    return { success: false, error: 'Could not delete the clip. It may be referenced elsewhere; hide it instead.' };
  }

  const cdn = process.env.MEDIA_CDN_URL || '';
  const keys = [existing.thumbnailUrl, ...existing.episodes.map(e => e.videoUrl)]
    .map(u => microKeyFromUrl(u, cdn))
    .filter((k): k is string => Boolean(k));
  await Promise.all(keys.map(deleteMicroObject));

  refresh();
  return { success: true };
}
