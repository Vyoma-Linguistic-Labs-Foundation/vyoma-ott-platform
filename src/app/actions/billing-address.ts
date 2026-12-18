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
  /** Optional street address (house / flat, street, area). */
  address?: string | null;
  /** Optional PIN / ZIP code. India: 6 digits when given. */
  zipCode?: string | null;
};

export type CheckoutBillingAddressResult =
  | {
      success: true;
      address: {
        country: string;
        state: string | null;
        stateCode: string | null;
        city: string;
        address: string | null;
        zipCode: string | null;
      };
    }
  | { success: false; error: string };

const clean = (v: unknown) => String(v ?? '').replace(/\s+/g, ' ').trim();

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

  const city = clean(input?.city);
  if (city.length < 2 || city.length > 80) {
    return { success: false, error: 'Please enter your city.' };
  }

  const street = clean(input?.address);
  if (street.length > 200) return { success: false, error: 'Street address is too long.' };
  const zip = clean(input?.zipCode).toUpperCase();

  const country = clean(input?.country).toUpperCase();

  if (country === 'IN') {
    const code = clean(input?.stateCode);
    const state = INDIAN_GST_STATES.find((s) => s.code === code && s.code !== '96');
    if (!state) return { success: false, error: 'Please select your state.' };
    if (zip && !/^[1-9][0-9]{5}$/.test(zip)) {
      return { success: false, error: 'Please enter a valid 6-digit PIN code.' };
    }

    await prisma.user.update({
      where: { id: user.id },
      data: { country: 'IN', state: state.name, stateCode: state.code, city, address: street || null, zipCode: zip || null },
    });
    return {
      success: true,
      address: { country: 'IN', state: state.name, stateCode: state.code, city, address: street || null, zipCode: zip || null },
    };
  }

  const known = COUNTRY_DIAL_CODES.find((c) => c.iso === country && c.iso !== 'IN');
  if (!known) return { success: false, error: 'Please select your country.' };
  if (zip && !/^[A-Z0-9][A-Z0-9 -]{1,11}$/.test(zip)) {
    return { success: false, error: 'Please enter a valid postal code.' };
  }

  // Overseas: the invoice is an export, so the Indian state fields are left as they are.
  await prisma.user.update({
    where: { id: user.id },
    data: { country: known.iso, city, address: street || null, zipCode: zip || null },
  });
  return {
    success: true,
    address: { country: known.iso, state: null, stateCode: null, city, address: street || null, zipCode: zip || null },
  };
}
