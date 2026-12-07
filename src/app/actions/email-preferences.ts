'use server';

import prisma from '@/lib/prisma';
import { revalidatePath } from 'next/cache';
import { getCurrentUser } from '@/lib/auth';
import { syncContact } from '@/lib/mailmodo';

/** Turns promotional emails on or off for the signed-in user. Transactional mail is not affected. */
export async function setMarketingEmailsAction(subscribed: boolean) {
  const user = await getCurrentUser();
  if (!user) return { success: false, error: 'Please log in again.' };

  await prisma.user.update({
    where: { id: user.id },
    data: { marketingEmails: Boolean(subscribed) },
  });
  syncContact(user.id, { preferenceChanged: true });
  revalidatePath('/profile');
  return { success: true, subscribed: Boolean(subscribed) };
}
