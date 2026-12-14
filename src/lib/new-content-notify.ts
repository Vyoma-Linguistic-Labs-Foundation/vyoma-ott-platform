import prisma from './prisma';
import { newContentMessage } from './content-label';

/**
 * Tells learners about a newly added title (course, e-book, audiobook, game …):
 * - a bell notification for every user,
 * - a browser push to users who allow offers (OneSignal; skipped until configured),
 * - an email to visitors who subscribed for new content with the email form (they have no bell).
 * Course.announcedAt records the send, so the admin is warned before announcing the same title twice.
 */
export type NotifyResult =
  | { success: true; count: number; pushRecipients: number; emailQueued: number }
  | { success: false; error: string; alreadySentAt?: string };

export async function notifyNewContent(courseId: string, opts: { force?: boolean } = {}): Promise<NotifyResult> {
  const course = await prisma.course.findUnique({
    where: { id: courseId },
    select: { id: true, title: true, contentType: true, thumbnailUrl: true, announcedAt: true, isPrivate: true },
  });
  if (!course) return { success: false, error: 'Course not found' };
  if (course.isPrivate) {
    return { success: false, error: 'Cannot announce a Private course. Switch it to Public first.' };
  }
  if (course.announcedAt && !opts.force) {
    return { success: false, error: 'Already announced', alreadySentAt: course.announcedAt.toISOString() };
  }

  const msg = newContentMessage(course);
  const linkUrl = `/watch/${course.id}`;

  const users = await prisma.user.findMany({ select: { id: true } });
  const CHUNK_SIZE = 500;
  for (let i = 0; i < users.length; i += CHUNK_SIZE) {
    await prisma.notification.createMany({
      data: users.slice(i, i + CHUNK_SIZE).map(u => ({
        userId: u.id, title: msg.heading, message: msg.body, type: 'INFO', linkUrl, read: false,
      })),
    });
  }
  await prisma.course.update({ where: { id: course.id }, data: { announcedAt: new Date() } });

  let pushRecipients = 0;
  try {
    const { sendPushBlast } = await import('./push');
    const push = await sendPushBlast({ title: msg.heading, body: msg.body, url: linkUrl });
    pushRecipients = push.recipients ?? 0;
  } catch (e: any) {
    console.error(JSON.stringify({ level: 'error', event: 'new_content', msg: 'push failed', courseId, error: e?.message }));
  }

  // Email can take a while for a long list, so it runs after the admin gets the answer
  const { getBlastLeads } = await import('./leads');
  const leads = await getBlastLeads().catch(() => []);
  if (leads.length > 0) {
    void emailLeads(leads, course.thumbnailUrl, msg, linkUrl);
  }

  console.log(JSON.stringify({ level: 'info', event: 'new_content', msg: 'announced', courseId, users: users.length, pushRecipients, emailQueued: leads.length }));
  return { success: true, count: users.length, pushRecipients, emailQueued: leads.length };
}

async function emailLeads(
  leads: { id: string; email: string; name: string | null }[],
  bannerUrl: string | null,
  msg: ReturnType<typeof newContentMessage>,
  linkUrl: string,
) {
  const { sendPromotionalCampaignEmail } = await import('./mail');
  const { leadUnsubscribeUrl } = await import('./leads');
  const base = process.env.NEXT_PUBLIC_BASE_URL || 'http://localhost:3000';
  const safeTitle = msg.title.replace(/[<>&"]/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[c]!));
  let sent = 0;
  for (const l of leads) {
    const body = `<p>A new ${msg.label} has just been added: <strong>${safeTitle}</strong>.</p>`
      + `<p style="font-size:12px;color:#888;margin-top:28px;">You are receiving this because you subscribed to Vyoma updates. <a href="${leadUnsubscribeUrl(l.id)}" style="color:#888;">Unsubscribe</a></p>`;
    try {
      await sendPromotionalCampaignEmail(l.email, l.name || '', msg.emailSubject, bannerUrl && /^https?:\/\//.test(bannerUrl) ? bannerUrl : '', body, `Open the ${msg.label}`, `${base}${linkUrl}`);
      sent++;
    } catch {
      /* logged by the mailer */
    }
  }
  console.log(JSON.stringify({ level: 'info', event: 'new_content', msg: 'lead emails done', sent, total: leads.length }));
}
