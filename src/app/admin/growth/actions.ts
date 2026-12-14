'use server';

import { revalidatePath } from 'next/cache';
import prisma from '@/lib/prisma';
import { requireStaff } from '@/lib/auth';
import { invalidateSettingsCache } from '@/lib/settings';
import { syncLeadContact } from '@/lib/mailmodo';
import { LEAD_STATUS } from '@/lib/leads-shared';

/** Admin → Growth & Leads: announcement bar, coming-soon releases and the lead list. Admins only. */

function str(fd: FormData, key: string, max = 500): string {
  return String(fd.get(key) ?? '').trim().slice(0, max);
}

/** Relative paths and http(s) links only (no javascript: etc.). */
function safeUrl(raw: string): string {
  if (!raw) return '';
  if (raw.startsWith('/') && !raw.startsWith('//')) return raw;
  try {
    const u = new URL(raw);
    return u.protocol === 'https:' || u.protocol === 'http:' ? u.toString() : '';
  } catch {
    return '';
  }
}

function refreshPublic() {
  revalidatePath('/', 'layout');
  revalidatePath('/whats-new');
  revalidatePath('/admin/growth');
}

export async function saveAnnouncementAction(fd: FormData) {
  await requireStaff('admin');
  const endsAtRaw = str(fd, 'endsAt', 40);
  // The form field is India time without a zone ("2026-12-31T23:59")
  const endsAtMs = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(endsAtRaw) ? Date.parse(`${endsAtRaw}:00+05:30`) : NaN;
  const endsAt = Number.isNaN(endsAtMs) ? '' : new Date(endsAtMs).toISOString();
  const values: Record<string, string> = {
    ANNOUNCEMENT_ENABLED: fd.get('enabled') === 'on' ? 'true' : 'false',
    ANNOUNCEMENT_TEXT: str(fd, 'text', 200),
    ANNOUNCEMENT_LINK_URL: safeUrl(str(fd, 'linkUrl', 500)),
    ANNOUNCEMENT_LINK_LABEL: str(fd, 'linkLabel', 40),
    ANNOUNCEMENT_TONE: fd.get('tone') === 'news' ? 'news' : 'offer',
    ANNOUNCEMENT_ENDS_AT: endsAt,
  };
  await prisma.$transaction(Object.entries(values).map(([key, value]) =>
    prisma.systemSetting.upsert({ where: { key }, update: { value }, create: { key, value } })));
  invalidateSettingsCache();
  refreshPublic();
}

export async function saveUpcomingAction(fd: FormData) {
  await requireStaff('admin');
  const id = str(fd, 'id', 40);
  const title = str(fd, 'title', 120);
  if (!title) return;
  const data = {
    title,
    description: str(fd, 'description', 400) || null,
    imageUrl: safeUrl(str(fd, 'imageUrl', 500)) || null,
    releaseLabel: str(fd, 'releaseLabel', 40) || null,
    linkUrl: safeUrl(str(fd, 'linkUrl', 500)) || null,
    order: Number.parseInt(str(fd, 'order', 6), 10) || 0,
    active: fd.get('active') === 'on',
  };
  if (id) await prisma.upcomingRelease.update({ where: { id }, data });
  else await prisma.upcomingRelease.create({ data });
  refreshPublic();
}

export async function deleteUpcomingAction(fd: FormData) {
  await requireStaff('admin');
  const id = str(fd, 'id', 40);
  if (!id) return;
  await prisma.upcomingRelease.delete({ where: { id } }).catch(() => null);
  refreshPublic();
}

/** Stops emails to a lead (e.g. they asked by phone or email). */
export async function unsubscribeLeadAction(fd: FormData) {
  await requireStaff('admin');
  const id = str(fd, 'id', 40);
  const lead = await prisma.lead.update({ where: { id }, data: { status: LEAD_STATUS.UNSUBSCRIBED, unsubscribedAt: new Date() } }).catch(() => null);
  if (lead) syncLeadContact(lead);
  revalidatePath('/admin/growth');
}

/** Removes a lead's data entirely (data deletion request). */
export async function deleteLeadAction(fd: FormData) {
  await requireStaff('admin');
  const id = str(fd, 'id', 40);
  const lead = await prisma.lead.delete({ where: { id } }).catch(() => null);
  // Keep them out of Mailmodo promotions too, if they were synced there
  if (lead && !lead.userId) syncLeadContact({ ...lead, status: LEAD_STATUS.UNSUBSCRIBED });
  revalidatePath('/admin/growth');
}
