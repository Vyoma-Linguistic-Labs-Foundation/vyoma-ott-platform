import prisma from './prisma';
import { sendTemplatedEmail, sendPromotionalCampaignEmail } from './mail';
import { getMailmodoConfig, triggerPromoCampaign, broadcastPromoCampaign } from './mailmodo';

/**
 * Promotional email routing. Once Mailmodo is enabled, promotions go only through Mailmodo;
 * until then they use the existing SMTP templates. Users who opted out (marketingEmails = false)
 * are skipped on both paths.
 */

type PromoUser = { id: string; email: string; name: string | null; marketingEmails: boolean };

/** WINBACK / UPGRADE nudge to one user. Returns how it went ('failed' is still counted as an attempt), never throws. */
export async function sendPromotionalNudge(user: PromoUser, key: 'WINBACK' | 'UPGRADE') {
  if (!user.marketingEmails) return 'skipped' as const;
  const platformUrl = process.env.NEXT_PUBLIC_BASE_URL || 'http://localhost:3000';
  const name = user.name || 'Seeker';
  try {
    const cfg = await getMailmodoConfig();
    if (cfg.enabled) {
      await triggerPromoCampaign(cfg, key, user.email, {
        name,
        first_name: name.split(/\s+/)[0],
        platform_url: platformUrl,
        subscribe_url: `${platformUrl}/subscribe`,
      });
      return 'mailmodo' as const;
    }
    await sendTemplatedEmail(user.email, key, { name, platform_url: platformUrl });
    return 'smtp' as const;
  } catch (e: any) {
    console.error(JSON.stringify({ level: 'error', event: 'promo_email', msg: `${key} failed`, userId: user.id, error: e?.message }));
    return 'failed' as const;
  }
}

export interface BlastInput {
  subject: string;
  bannerUrl: string;
  body: string;
  ctaText: string;
  ctaUrl: string;
}

/** Admin email blast to every opted-in user. */
export async function sendPromotionalBlast(input: BlastInput): Promise<{ success: boolean; dispatched: number; via: 'mailmodo' | 'smtp'; error?: string }> {
  const cfg = await getMailmodoConfig();

  if (cfg.enabled) {
    try {
      await broadcastPromoCampaign(cfg, input.subject, {
        subject: input.subject,
        banner_url: input.bannerUrl || '',
        body_html: input.body || '',
        cta_text: input.ctaText || '',
        cta_url: input.ctaUrl || '',
      });
      const audience = await prisma.user.count({ where: { marketingEmails: true } });
      return { success: true, dispatched: audience, via: 'mailmodo' };
    } catch (e: any) {
      return { success: false, dispatched: 0, via: 'mailmodo', error: e?.message || String(e) };
    }
  }

  const users = await prisma.user.findMany({
    where: { marketingEmails: true },
    select: { email: true, name: true },
  });
  let dispatched = 0;
  for (const u of users) {
    try {
      await sendPromotionalCampaignEmail(u.email, u.name || '', input.subject, input.bannerUrl, input.body, input.ctaText, input.ctaUrl);
      dispatched++;
    } catch (err) {
      console.error(`Failed to send campaign mail to ${u.email}`, err);
    }
  }
  return { success: true, dispatched, via: 'smtp' };
}
