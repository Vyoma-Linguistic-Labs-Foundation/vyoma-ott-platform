'use server';

import prisma from '@/lib/prisma';
import { getCurrentUser } from '@/lib/auth';
import { INDIAN_GST_STATES } from '@/lib/invoice';
import { COUNTRY_DIAL_CODES } from '@/lib/country-codes';

export type CheckoutBillingAddressInput = {
  /** 'IN' for Indian (INR) checkouts; any other ISO code for overseas (USD) checkouts. */
  country: string;
  /** Required for India: 2-digit GST state code (e.g. "29"). Ignored for overseas. */
  stateCode?: string | null;
  city: string;
};

export type CheckoutBillingAddressResult =
  | { success: true; address: { country: string; state: string | null; stateCode: string | null; city: string } }
  | { success: false; error: string };

/**
 * Saves the billing address the customer confirms on a checkout step.
 * The invoice's Place of Supply is taken from these profile fields when the payment is recorded,
 * so payment buttons are only shown after this succeeds.
 */
export async function saveCheckoutBillingAddress(
  input: CheckoutBillingAddressInput
): Promise<CheckoutBillingAddressResult> {
  const user = await getCurrentUser();
  if (!user) return { success: false, error: 'Please sign in to continue.' };

  const city = String(input?.city || '').replace(/\s+/g, ' ').trim();
  if (city.length < 2 || city.length > 80) {
    return { success: false, error: 'Please enter your city.' };
  }

  const country = String(input?.country || '').trim().toUpperCase();

  if (country === 'IN') {
    const code = String(input?.stateCode || '').trim();
    const state = INDIAN_GST_STATES.find((s) => s.code === code && s.code !== '96');
    if (!state) return { success: false, error: 'Please select your state.' };

    await prisma.user.update({
      where: { id: user.id },
      data: { country: 'IN', state: state.name, stateCode: state.code, city },
    });
    return { success: true, address: { country: 'IN', state: state.name, stateCode: state.code, city } };
  }

  const known = COUNTRY_DIAL_CODES.find((c) => c.iso === country && c.iso !== 'IN');
  if (!known) return { success: false, error: 'Please select your country.' };

  // Overseas: the invoice is an export, so only the country and city are needed.
  await prisma.user.update({
    where: { id: user.id },
    data: { country: known.iso, city },
  });
  return { success: true, address: { country: known.iso, state: null, stateCode: null, city } };
}
