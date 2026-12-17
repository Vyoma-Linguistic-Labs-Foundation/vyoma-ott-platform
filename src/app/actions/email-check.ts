'use server';

import { checkEmailDeliverable } from '@/lib/email-domain';
import type { EmailCheck } from '@/lib/email-check';

/** Checks an address before it is used (e.g. a gift recipient, before payment). */
export async function verifyEmailAddress(email: string): Promise<EmailCheck> {
  return checkEmailDeliverable(String(email || '').slice(0, 254));
}
