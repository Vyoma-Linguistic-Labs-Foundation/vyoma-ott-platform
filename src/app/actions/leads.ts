'use server';

import { headers } from 'next/headers';
import { getSessionIdentity } from '@/lib/auth';
import { captureLead, type CaptureResult } from '@/lib/leads';
import { checkDistributedRateLimit } from '@/lib/rate-limit';

/**
 * Public email sign-up (footer form, /whats-new, "Notify me" on an upcoming release).
 * Visitors must tick the consent box; a logged-in user clicking "Notify me" uses their own email.
 * `website` is a hidden honeypot field: bots fill it, people do not.
 */
export async function subscribeToUpdates(input: {
  email?: string;
  name?: string;
  source?: string;
  upcomingId?: string;
  consent?: boolean;
  website?: string;
}): Promise<CaptureResult> {
  if (input.website) return { ok: true, state: 'subscribed' }; // quietly drop bots

  const h = await headers();
  const ip = (h.get('x-forwarded-for') || '').split(',')[0].trim() || 'unknown';
  if (!(await checkDistributedRateLimit(`lead:${ip}`, 8, 10 * 60 * 1000))) {
    return { ok: false, error: 'Too many attempts. Please try again in a few minutes.' };
  }

  const session = await getSessionIdentity().catch(() => null);
  const email = input.email || (session?.email ?? '');
  const isOwnEmail = !!session && (!input.email || input.email.trim().toLowerCase() === session.email.toLowerCase());

  if (!isOwnEmail && input.consent !== true) {
    return { ok: false, error: 'Please tick the box to agree to receive emails.' };
  }

  try {
    return await captureLead({ email, name: input.name ?? session?.name ?? undefined, source: input.source, upcomingId: input.upcomingId });
  } catch (e: any) {
    console.error(JSON.stringify({ level: 'error', event: 'lead', msg: 'capture failed', error: e?.message }));
    return { ok: false, error: 'Something went wrong. Please try again.' };
  }
}
