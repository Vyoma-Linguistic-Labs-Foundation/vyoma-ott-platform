import prisma from './prisma';
import { getSystemSettingsMap } from './settings';
import { announcementFromSettings, type Announcement } from './announcement';

export { announcementFromSettings, type Announcement };

/** Public data for the growth sections (coming soon, testimonials, announcement). Never throws. */

export type UpcomingItem = { id: string; title: string; description: string | null; imageUrl: string | null; releaseLabel: string | null; linkUrl: string | null };
export type TestimonialItem = { id: string; name: string; role: string | null; content: string; rating: number; avatarUrl: string | null };

export async function getActiveUpcomingReleases(take = 12): Promise<UpcomingItem[]> {
  try {
    return await prisma.upcomingRelease.findMany({
      where: { active: true },
      orderBy: [{ order: 'asc' }, { createdAt: 'desc' }],
      take,
      select: { id: true, title: true, description: true, imageUrl: true, releaseLabel: true, linkUrl: true },
    });
  } catch {
    return [];
  }
}

export async function getApprovedTestimonials(take = 6): Promise<TestimonialItem[]> {
  try {
    return await prisma.testimonial.findMany({
      where: { status: 'APPROVED' },
      orderBy: [{ rating: 'desc' }, { createdAt: 'desc' }],
      take,
      select: { id: true, name: true, role: true, content: true, rating: true, avatarUrl: true },
    });
  } catch {
    return [];
  }
}

export async function getAnnouncement(): Promise<Announcement | null> {
  try {
    return announcementFromSettings(await getSystemSettingsMap());
  } catch {
    return null;
  }
}
