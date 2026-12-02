import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { getWhatsAppSettings, sendRenewalReminder } from '@/lib/whatsapp';
import { getCurrentUser } from '@/lib/auth';

/** Plans expiring within this many days get a reminder (once per expiry date). */
const REMINDER_WINDOW_DAYS = 3;
/** Safety cap on messages per run. */
const MAX_MESSAGES_PER_RUN = 1000;
const BATCH_SIZE = 100;

/**
 * Daily job: WhatsApp renewal reminder for paid plans that expire in the next 3 days.
 *
 * Call once a day with `Authorization: Bearer <CRON_SECRET>` (or while signed in as an admin).
 * Safe to run more than once a day: each user gets one reminder per plan expiry date.
 *
 * Users with an active Razorpay auto-renew mandate (subscription id starting with "sub_") are skipped,
 * because they are charged automatically and should not be asked to renew.
 */
export async function GET(req: Request) {
  const authHeader = req.headers.get('authorization');
  const cronSecret = process.env.CRON_SECRET;
  const isAuthorizedCron = cronSecret && authHeader === `Bearer ${cronSecret}`;

  if (!isAuthorizedCron) {
    const user = await getCurrentUser();
    const isAdmin = user && (user.role === 'ADMIN' || user.role === 'SUPER_ADMIN');
    if (!isAdmin) {
      return NextResponse.json({ error: 'Unauthorized: Invalid cron secret or admin credentials required.' }, { status: 401 });
    }
  }

  try {
    const settings = await getWhatsAppSettings();
    if (!settings.enabled) {
      return NextResponse.json({ status: 'disabled', message: 'WhatsApp integration is off' });
    }
    if (!settings.templates.renewalReminder) {
      return NextResponse.json({ status: 'skipped', message: 'Renewal reminder template is not configured' });
    }

    const now = new Date();
    const windowEnd = new Date(now.getTime() + REMINDER_WINDOW_DAYS * 24 * 60 * 60 * 1000);

    let checked = 0;
    let sent = 0;
    let failed = 0;
    let cursor: string | undefined;

    while (sent + failed < MAX_MESSAGES_PER_RUN) {
      const users = await prisma.user.findMany({
        where: {
          plan: { not: 'FREE' },
          planExpiresAt: { gt: now, lte: windowEnd },
          phone: { not: null },
          OR: [
            { razorpaySubscriptionId: null },
            { NOT: { razorpaySubscriptionId: { startsWith: 'sub_' } } },
          ],
        },
        select: { id: true, name: true, phone: true, planExpiresAt: true },
        orderBy: { id: 'asc' },
        take: BATCH_SIZE,
        ...(cursor && { skip: 1, cursor: { id: cursor } }),
      });
      if (users.length === 0) break;

      for (const u of users) {
        checked++;
        if (!u.planExpiresAt) continue;
        const result = await sendRenewalReminder(u, u.planExpiresAt, settings);
        if (result.sent) sent++;
        else if (result.error) failed++;
      }

      cursor = users[users.length - 1].id;
      if (users.length < BATCH_SIZE) break;
    }

    return NextResponse.json({ success: true, processedAt: now.toISOString(), checked, sent, failed });
  } catch (err: any) {
    console.error('[WhatsApp Renewal Cron] Error:', err);
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
