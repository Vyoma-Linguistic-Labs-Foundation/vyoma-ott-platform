import prisma from './prisma';
import { sendTemplatedEmail, sendPromotionalCampaignEmail, renderEmailTemplate, buildBlastContent } from './mail';
import { getMailmodoConfig, triggerPromoCampaign, broadcastPromoCampaign } from './mailmodo';

/**
 * Promotional email routing. Once Mailmodo is enabled, promotions go only through Mailmodo;
 * until then they use the existing SMTP templates. Users who opted out (marketingEmails = false)
 * are skipped on both paths.
 */

type PromoUser = { id: string; email: string; name: string | null; marketingEmails: boolean };

const BUTTON_STYLE = 'display:inline-block;padding:14px 28px;background:#f26422;color:#ffffff;text-decoration:none;border-radius:8px;font-weight:bold;';

/**
 * Email HTML for Mailmodo's shell campaign (one HTML block, {{body_html}}). Mailmodo's own template
 * provides the page and the unsubscribe footer, so the content only needs inline styles (no <style>
 * block) and a link to OTT's preferences, which is where the opt-out is kept.
 */
function mailmodoHtml(contentHtml: string, platformUrl: string) {
  const content = contentHtml.replace(/class="btn"/g, `style="${BUTTON_STYLE}"`);
  return `<div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Arial,sans-serif;font-size:16px;line-height:1.6;color:#222222;">
${content}
<p style="margin-top:32px;font-size:12px;color:#888888;"><a href="${platformUrl}/profile#email-preferences" style="color:#888888;">Manage email preferences</a></p>
</div>`;
}

type NudgeKey = 'WINBACK' | 'UPGRADE';

/** Sends one WINBACK / UPGRADE email: Mailmodo when enabled, otherwise SMTP. Throws on failure. */
async function deliverNudge(email: string, rawName: string | null, key: NudgeKey) {
  const platformUrl = process.env.NEXT_PUBLIC_BASE_URL || 'http://localhost:3000';
  const name = rawName || 'Seeker';
  const vars = { name, first_name: name.split(/\s+/)[0], platform_url: platformUrl, subscribe_url: `${platformUrl}/subscribe` };
  const cfg = await getMailmodoConfig();
  if (cfg.enabled) {
    // Same admin-editable templates as the SMTP path (Admin → Email → Email wording)
    const { subject, body } = await renderEmailTemplate(key, vars);
    await triggerPromoCampaign(cfg, email, subject, mailmodoHtml(body, platformUrl));
    return 'mailmodo' as const;
  }
  await sendTemplatedEmail(email, key, vars);
  return 'smtp' as const;
}

/** WINBACK / UPGRADE nudge to one user. Returns how it went ('failed' is still counted as an attempt), never throws. */
export async function sendPromotionalNudge(user: PromoUser, key: NudgeKey) {
  if (!user.marketingEmails) return 'skipped' as const;
  try {
    return await deliverNudge(user.email, user.name, key);
  } catch (e: any) {
    console.error(JSON.stringify({ level: 'error', event: 'promo_email', msg: `${key} failed`, userId: user.id, error: e?.message }));
    return 'failed' as const;
  }
}

/** Admin test send: the same route and wording as the real email, to any address. Throws on failure. */
export async function sendPromotionalTest(email: string, name: string | null, key: NudgeKey) {
  return deliverNudge(email, name, key);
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
      // One email for the whole list, so the greeting cannot carry each person's name
      const platformUrl = process.env.NEXT_PUBLIC_BASE_URL || 'http://localhost:3000';
      const content = buildBlastContent({
        greeting: 'Namaste!',
        bannerUrl: input.bannerUrl,
        bodyHtml: input.body || '',
        ctaText: input.ctaText,
        ctaUrl: input.ctaUrl,
      });
      await broadcastPromoCampaign(cfg, input.subject, mailmodoHtml(content, platformUrl));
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
