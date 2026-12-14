"use server";

import prisma from '@/lib/prisma';
import { revalidatePath } from 'next/cache';
import { sendTemplatedEmail } from '@/lib/mail';
import { requireAdmin } from '@/lib/auth';

export async function saveEmailTemplateAction(templateKey: string, subject: string, body: string) {
  await requireAdmin();
  const subjectKey = `TEMPLATE_${templateKey}_SUBJECT`;
  const bodyKey = `TEMPLATE_${templateKey}_BODY`;

  await prisma.systemSetting.upsert({
    where: { key: subjectKey },
    update: { value: subject },
    create: { key: subjectKey, value: subject }
  });

  await prisma.systemSetting.upsert({
    where: { key: bodyKey },
    update: { value: body },
    create: { key: bodyKey, value: body }
  });

  revalidatePath('/admin/email-settings');
}

/** Sends a test of one template the same way the real email goes. Returns which service sent it. */
export async function sendTestEmailAction(toEmail: string, templateKey: string, testUserId: string): Promise<'mailmodo' | 'smtp'> {
  await requireAdmin();
  // Use the chosen user's name when one is picked, otherwise a sample name
  let userName = "Seeker";
  if (testUserId) {
    const user = await prisma.user.findUnique({
      where: { id: testUserId },
      select: { name: true }
    });
    if (user && user.name) {
      userName = user.name;
    }
  }

  if (templateKey === 'WINBACK' || templateKey === 'UPGRADE') {
    const { sendPromotionalTest } = await import('@/lib/promotions');
    return sendPromotionalTest(toEmail, userName, templateKey);
  }

  const platformUrl = process.env.NEXT_PUBLIC_BASE_URL || 'http://localhost:3000';
  await sendTemplatedEmail(toEmail, templateKey, {
    name: userName,
    platform_url: platformUrl,
    unsubscribe_url: `${platformUrl}/whats-new`, // test sends have no lead to unsubscribe
  });
  return 'smtp';
}

/* ---------- Mailmodo (promotional email) ---------- */

const MAILMODO_FIELDS = ['MAILMODO_LIST_NAME', 'MAILMODO_CAMPAIGN_ID'] as const;

export async function saveMailmodoSettingsAction(fd: FormData) {
  await requireAdmin();
  const { invalidateSettingsCache } = await import('@/lib/settings');
  const updates: { k: string; v: string }[] = [
    { k: 'MAILMODO_ENABLED', v: fd.get('enabled') === 'on' ? 'true' : 'false' },
    ...MAILMODO_FIELDS.map(k => ({ k, v: String(fd.get(k) || '').trim() })),
  ];
  // Blank key field = keep the saved one. The saved key is never sent back to the browser.
  const apiKey = String(fd.get('MAILMODO_API_KEY') || '').trim();
  if (apiKey) updates.push({ k: 'MAILMODO_API_KEY', v: apiKey });

  const listName = updates.find(u => u.k === 'MAILMODO_LIST_NAME')!.v || 'ott-users';
  const previousList = await prisma.systemSetting.findUnique({ where: { key: 'MAILMODO_LIST_NAME' } });
  for (const { k, v } of updates) {
    await prisma.systemSetting.upsert({ where: { key: k }, update: { value: v }, create: { key: k, value: v } });
  }
  // A different list starts empty: forget its id and resync everyone into it
  if ((previousList?.value || 'ott-users') !== listName) {
    await prisma.systemSetting.deleteMany({ where: { key: { in: ['MAILMODO_LIST_ID', 'MAILMODO_SYNC_CURSOR'] } } });
  }
  invalidateSettingsCache();
  revalidatePath('/admin/email-settings');
  return { success: true };
}

export async function checkMailmodoAction() {
  await requireAdmin();
  const { getMailmodoConfig, checkMailmodoKey } = await import('@/lib/mailmodo');
  const cfg = await getMailmodoConfig();
  if (!cfg.apiKey) return { success: false, reason: 'No API key saved.' };
  return checkMailmodoKey(cfg.apiKey);
}

/** Starts a sync in the background; the page shows the result under "Last sync" when it finishes. */
export async function syncMailmodoNowAction(full: boolean) {
  await requireAdmin();
  const { getMailmodoConfig, runContactSync } = await import('@/lib/mailmodo');
  const cfg = await getMailmodoConfig();
  if (!cfg.enabled) return { success: false, error: 'Enable Mailmodo and save an API key first.' };
  void runContactSync({ full }).catch(e => console.error('[mailmodo] manual sync failed', e));
  return { success: true };
}
