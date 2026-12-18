'use server';

import { revalidatePath } from 'next/cache';
import prisma from '@/lib/prisma';
import { requireStaff } from '@/lib/auth';
import { invalidateCourseCatalogCaches } from '@/app/actions/analytics';
import {
  FRONT_SLIDER_CUSTOM_SLIDES_KEY,
  FRONT_SLIDER_ORDER_KEY,
  normalizeSliderCourseIds,
  type CustomFrontSliderItem,
} from '@/lib/front-slider';

export async function saveFrontSliderSelection(selectedCourseIds: string[]) {
  await requireStaff('content');

  const uniqueIds = normalizeSliderCourseIds(selectedCourseIds);

  await prisma.$transaction([
    prisma.course.updateMany({
      where:
        uniqueIds.length > 0
          ? { id: { notIn: uniqueIds }, featuredInSlider: true }
          : { featuredInSlider: true },
      data: { featuredInSlider: false },
    }),
    ...(uniqueIds.length > 0
      ? [
          prisma.course.updateMany({
            where: { id: { in: uniqueIds } },
            data: { featuredInSlider: true },
          }),
        ]
      : []),
    prisma.systemSetting.upsert({
      where: { key: FRONT_SLIDER_ORDER_KEY },
      update: { value: JSON.stringify(uniqueIds) },
      create: { key: FRONT_SLIDER_ORDER_KEY, value: JSON.stringify(uniqueIds) },
    }),
  ]);

  await invalidateCourseCatalogCaches();
  for (const path of ['/', '/admin', '/admin/front-slider', '/admin/courses']) {
    try {
      revalidatePath(path);
    } catch {}
  }

  return { success: true, selectedCount: uniqueIds.length };
}

export async function saveCustomFrontSlides(slides: CustomFrontSliderItem[]) {
  await requireStaff('content');

  const sanitized = (Array.isArray(slides) ? slides : [])
    .filter((s) => s && typeof s.imageUrl === 'string' && s.imageUrl.trim().length > 0)
    .slice(0, 20)
    .map((s) => ({
      id: String(s.id || `custom_${Date.now()}`),
      title: String(s.title || '').trim(),
      description: String(s.description || '').trim(),
      imageUrl: String(s.imageUrl).trim(),
      linkUrl: s.linkUrl ? String(s.linkUrl).trim() : '',
      isLive: Boolean(s.isLive),
      createdAtIso: s.createdAtIso || new Date().toISOString(),
    }));

  await prisma.systemSetting.upsert({
    where: { key: FRONT_SLIDER_CUSTOM_SLIDES_KEY },
    update: { value: JSON.stringify(sanitized) },
    create: { key: FRONT_SLIDER_CUSTOM_SLIDES_KEY, value: JSON.stringify(sanitized) },
  });

  await invalidateCourseCatalogCaches();
  for (const path of ['/', '/admin/front-slider']) {
    try {
      revalidatePath(path);
    } catch {}
  }

  return { success: true, count: sanitized.length };
}
