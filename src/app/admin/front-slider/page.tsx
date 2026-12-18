import prisma from '@/lib/prisma';
import { requireStaff } from '@/lib/auth';
import {
  FRONT_SLIDER_CUSTOM_SLIDES_KEY,
  FRONT_SLIDER_ORDER_KEY,
  parseCustomSliderItems,
  parseSliderOrder,
} from '@/lib/front-slider';
import { EXCLUDE_MICRO_LEARNING_WHERE } from '@/lib/micro-learning';
import FrontSliderClient, { type FrontSliderCourseItem } from './FrontSliderClient';

export const dynamic = 'force-dynamic';

export default async function AdminFrontSliderPage() {
  await requireStaff('content');

  const [rawCourses, orderSetting, customSlidesSetting] = await Promise.all([
    prisma.course.findMany({
      where: { ...EXCLUDE_MICRO_LEARNING_WHERE },
      orderBy: [{ featuredInSlider: 'desc' }, { createdAt: 'desc' }],
      select: {
        id: true,
        title: true,
        category: true,
        contentType: true,
        accessLevel: true,
        thumbnailUrl: true,
        isPrivate: true,
        featuredInSlider: true,
        views: true,
        createdAt: true,
        _count: {
          select: { episodes: true },
        },
      },
    }),
    prisma.systemSetting.findUnique({
      where: { key: FRONT_SLIDER_ORDER_KEY },
      select: { value: true },
    }),
    prisma.systemSetting.findUnique({
      where: { key: FRONT_SLIDER_CUSTOM_SLIDES_KEY },
      select: { value: true },
    }),
  ]);

  const initialCourses: FrontSliderCourseItem[] = rawCourses.map((c) => ({
    id: c.id,
    title: c.title,
    category: c.category,
    contentType: c.contentType,
    accessLevel: c.accessLevel,
    thumbnailUrl: c.thumbnailUrl,
    isPrivate: Boolean(c.isPrivate),
    featuredInSlider: Boolean(c.featuredInSlider),
    views: c.views,
    episodeCount: c._count.episodes,
    createdAtIso: c.createdAt.toISOString(),
  }));

  const storedOrderIds = parseSliderOrder(orderSetting?.value);
  const initialCustomSlides = parseCustomSliderItems(customSlidesSetting?.value);

  return (
    <FrontSliderClient
      initialCourses={initialCourses}
      initialOrderIds={storedOrderIds}
      initialCustomSlides={initialCustomSlides}
    />
  );
}
