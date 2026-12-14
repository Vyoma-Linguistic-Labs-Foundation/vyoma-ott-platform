import prisma from './prisma';
import { signLinkToken, verifyLinkToken } from './auth';
import { sendLeadWelcomeEmail } from './mail';
import { syncLeadContact } from './mailmodo';
import { LEAD_STATUS, addInterest, maskEmail, normalizeLeadEmail, normalizeLeadName, normalizeLeadSource } from './leads-shared';

/**
 * Visitor email sign-up ("leads"): the footer form, /whats-new and "Notify me" on upcoming releases.
 *
 * - A visitor without an account becomes a Lead (SUBSCRIBED), gets a confirmation email with an
 *   unsubscribe link and is added to the Mailmodo list (when Mailmodo is on).
 * - A registered user is only linked (userId); their promotional consent stays on
 *   User.marketingEmails (Profile → Email preferences), so this form never changes it.
 * - "Notify me" also records which upcoming release the person wants to hear about.
 */

export type CaptureResult =
  | { ok: true; state: 'subscribed' | 'resubscribed' | 'already' | 'member' }
  | { ok: false; error: string };

const UNSUBSCRIBE_PURPOSE = 'lead-unsubscribe';

export function leadUnsubscribeUrl(leadId: string): string {
  const base = process.env.NEXT_PUBLIC_BASE_URL || 'http://localhost:3000';
  return `${base}/unsubscribe/${leadId}?t=${signLinkToken(UNSUBSCRIBE_PURPOSE, leadId)}`;
}

export function isValidUnsubscribeToken(leadId: string, token: string): boolean {
  return verifyLinkToken(UNSUBSCRIBE_PURPOSE, leadId, token);
}

export async function captureLead(input: { email: unknown; name?: unknown; source?: unknown; upcomingId?: unknown }): Promise<CaptureResult> {
  const email = normalizeLeadEmail(input.email);
  if (!email) return { ok: false, error: 'Please enter a valid email address.' };
  const name = normalizeLeadName(input.name);
  const source = normalizeLeadSource(input.source);

  let upcomingId: string | null = null;
  if (typeof input.upcomingId === 'string' && input.upcomingId) {
    const release = await prisma.upcomingRelease.findFirst({ where: { id: input.upcomingId, active: true }, select: { id: true } });
    if (!release) return { ok: false, error: 'This release is no longer listed.' };
    upcomingId = release.id;
  }

  const [user, existing] = await Promise.all([
    prisma.user.findFirst({ where: { email: { equals: email, mode: 'insensitive' } }, select: { id: true } }),
    prisma.lead.findUnique({ where: { email } }),
  ]);

  // Registered user: remember the interest, never touch their email preference here.
  if (user) {
    await prisma.lead.upsert({
      where: { email },
      create: { email, name, source, userId: user.id, interests: upcomingId ? [upcomingId] : [] },
      update: { userId: user.id, interests: addInterest(existing?.interests ?? [], upcomingId) },
    });
    return { ok: true, state: 'member' };
  }

  if (existing && existing.status === LEAD_STATUS.SUBSCRIBED) {
    const interests = addInterest(existing.interests, upcomingId);
    if (interests !== existing.interests || (!existing.name && name)) {
      await prisma.lead.update({ where: { email }, data: { interests, name: existing.name || name } });
    }
    return { ok: true, state: 'already' };
  }

  const lead = existing
    ? await prisma.lead.update({
        where: { email },
        data: {
          status: LEAD_STATUS.SUBSCRIBED, consentAt: new Date(), unsubscribedAt: null,
          name: name || existing.name, interests: addInterest(existing.interests, upcomingId),
        },
      })
    : await prisma.lead.create({ data: { email, name, source, interests: upcomingId ? [upcomingId] : [] } });

  sendLeadWelcomeEmail(email, name || 'Seeker', leadUnsubscribeUrl(lead.id)).catch(() => {});
  syncLeadContact(lead);
  console.log(JSON.stringify({ level: 'info', event: 'lead', msg: existing ? 'resubscribed' : 'subscribed', email: maskEmail(email), source }));
  return { ok: true, state: existing ? 'resubscribed' : 'subscribed' };
}

/** Unsubscribes a lead from the signed link in their emails. Returns false for a bad link. */
export async function unsubscribeLead(leadId: string, token: string): Promise<boolean> {
  if (!isValidUnsubscribeToken(leadId, token)) return false;
  const lead = await prisma.lead.findUnique({ where: { id: leadId } });
  if (!lead) return false;
  if (lead.status !== LEAD_STATUS.UNSUBSCRIBED) {
    const updated = await prisma.lead.update({ where: { id: leadId }, data: { status: LEAD_STATUS.UNSUBSCRIBED, unsubscribedAt: new Date() } });
    syncLeadContact(updated);
  }
  return true;
}

/** Called after sign-up: from now on the user's own email preference applies. Never throws. */
export async function linkLeadToUser(email: string, userId: string): Promise<void> {
  try {
    await prisma.lead.updateMany({ where: { email: email.trim().toLowerCase(), userId: null }, data: { userId } });
  } catch (e: any) {
    console.error(JSON.stringify({ level: 'error', event: 'lead', msg: 'link to user failed', error: e?.message }));
  }
}

/** Subscribed leads without an account, for SMTP email blasts. */
export async function getBlastLeads(): Promise<{ id: string; email: string; name: string | null }[]> {
  const leads = await prisma.lead.findMany({
    where: { status: LEAD_STATUS.SUBSCRIBED, userId: null },
    select: { id: true, email: true, name: true },
  });
  if (leads.length === 0) return [];
  // Safety net for leads who registered before the link existed
  const users = await prisma.user.findMany({ where: { email: { in: leads.map(l => l.email), mode: 'insensitive' } }, select: { email: true } });
  const taken = new Set(users.map(u => u.email.toLowerCase()));
  return leads.filter(l => !taken.has(l.email));
}
