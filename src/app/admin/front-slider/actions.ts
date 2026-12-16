'use server';

import { revalidatePath } from 'next/cache';
import prisma from '@/lib/prisma';
import { requireStaff } from '@/lib/auth';
import { invalidateCourseCatalogCaches } from '@/app/actions/analytics';
import {
  FRONT_SLIDER_ORDER_KEY,
  normalizeSliderCourseIds,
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
