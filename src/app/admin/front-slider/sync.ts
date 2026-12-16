import prisma from '@/lib/prisma';
import {
  FRONT_SLIDER_ORDER_KEY,
  parseSliderOrder,
  syncSliderOrderForCourseToggle,
} from '@/lib/front-slider';

/** Keeps FRONT_SLIDER_ORDER in SystemSetting synced when an individual course's featuredInSlider flag changes. */
export async function syncCourseInFrontSliderOrder(
  courseId: string,
  featured: boolean
): Promise<void> {
  const existing = await prisma.systemSetting.findUnique({
    where: { key: FRONT_SLIDER_ORDER_KEY },
    select: { value: true },
  });
  const currentOrder = parseSliderOrder(existing?.value);
  const nextOrder = syncSliderOrderForCourseToggle(
    currentOrder,
    courseId,
    featured
  );

  if (
    nextOrder.length === currentOrder.length &&
    nextOrder.every((id, idx) => id === currentOrder[idx])
  ) {
    return;
  }

  await prisma.systemSetting.upsert({
    where: { key: FRONT_SLIDER_ORDER_KEY },
    update: { value: JSON.stringify(nextOrder) },
    create: { key: FRONT_SLIDER_ORDER_KEY, value: JSON.stringify(nextOrder) },
  });
}
