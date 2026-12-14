'use server';

import { revalidatePath } from 'next/cache';
import prisma from '@/lib/prisma';
import { getCurrentUser, requireStaff } from '@/lib/auth';
import { computePlanProration } from '@/lib/proration';
import { resolveOfferForCheckout } from '@/lib/offer-resolve';
import { normalizeOfferCode, parseOfferPlans, validateOfferSettings } from '@/lib/offers';

export type OfferPreview =
  | { status: 'applied'; name: string; displayText: string | null; code: string | null; cycles: number; paymentMethod: string; listPrice: number; discountedPrice: number }
  | { status: 'none' }
  | { status: 'error'; message: string };

/**
 * Price preview for the subscribe page: what the customer will pay with `code` (or with the
 * best automatic offer when no code is given). The same check runs again when the subscription
 * is created, so this is display only.
 */
export async function previewOffer(input: { code?: string; planName: string; interval: string; currency: string; upgradeMode?: 'PRORATED' | 'FLAT' }): Promise<OfferPreview> {
  try {
    const user = await getCurrentUser();
    if (!user) return { status: 'error', message: 'Please sign in to use a code.' };
    const currency = input.currency === 'USD' ? 'USD' : 'INR';
    const interval = input.interval.toUpperCase();
    const plans = await prisma.plan.findMany();
    const planRecord = plans.find((p) => p.name.toUpperCase() === input.planName.toUpperCase() && p.interval.toUpperCase() === interval) || null;
    if (!planRecord) return { status: 'error', message: 'Plan not found.' };
    const proration = computePlanProration({
      user,
      targetPlanName: input.planName,
      targetInterval: interval,
      plans,
      currency,
      pricingMode: input.upgradeMode || 'PRORATED',
      targetPlanRecord: planRecord,
    });
    const res = await resolveOfferForCheckout({
      user,
      code: input.code,
      planName: input.planName,
      interval,
      currency,
      isUpgrade: proration.isUpgrade,
      listPrice: proration.newPrice,
    });
    if (res.ok === null) return { status: 'none' };
    if (res.ok === false) return { status: 'error', message: res.reason };
    const o = res.offer;
    return { status: 'applied', name: o.name, displayText: o.displayText, code: o.code, cycles: o.cycles, paymentMethod: o.paymentMethod, listPrice: o.listPrice, discountedPrice: o.discountedPrice };
  } catch (e) {
    console.error('previewOffer failed:', e);
    return { status: 'error', message: 'Could not check this code. Please try again.' };
  }
}

export type SaveOfferResult = { ok: true; message: string } | { ok: false; message: string; errors?: Record<string, string> };

/** Create or edit an offer (admins and finance). */
export async function saveOffer(form: FormData): Promise<SaveOfferResult> {
  const staff = await requireStaff('billing');
  const str = (k: string) => String(form.get(k) ?? '').trim();
  const intOrNull = (k: string) => (str(k) === '' ? null : Number(str(k)));
  // Dates are entered in India time (datetime-local without zone)
  const istDate = (k: string) => (str(k) ? new Date(`${str(k)}:00+05:30`) : null);

  const id = str('id') || null;
  const code = normalizeOfferCode(str('code')) || null;
  const plans = form.getAll('plans').map((p) => String(p).toUpperCase());
  const data = {
    name: str('name'),
    displayText: str('displayText') || null,
    code,
    razorpayOfferId: str('razorpayOfferId'),
    discountType: str('discountType'),
    discountValue: Number(str('discountValue')),
    cycles: Number(str('cycles') || '1'),
    paymentMethod: str('paymentMethod') || 'UPI',
    plans: plans.join(','),
    eligibility: str('eligibility') || 'ALL',
    startsAt: istDate('startsAt'),
    endsAt: istDate('endsAt'),
    maxRedemptions: intOrNull('maxRedemptions'),
    perUserLimit: Number(str('perUserLimit') || '1'),
    active: form.get('active') === 'on',
  };

  const errors = validateOfferSettings({ ...data, plans: parseOfferPlans(data.plans) });
  if (data.startsAt && isNaN(data.startsAt.getTime())) errors.startsAt = 'Invalid start date.';
  if (data.endsAt && isNaN(data.endsAt.getTime())) errors.endsAt = 'Invalid end date.';
  if (code) {
    const clash = await prisma.offer.findUnique({ where: { code } });
    if (clash && clash.id !== id) errors.code = 'Another offer already uses this code.';
  }
  if (Object.keys(errors).length) return { ok: false, message: 'Please fix the highlighted fields.', errors };

  if (id) {
    await prisma.offer.update({ where: { id }, data });
  } else {
    await prisma.offer.create({ data: { ...data, createdById: staff.id } });
  }
  revalidatePath('/admin/offers');
  return { ok: true, message: id ? 'Offer updated.' : 'Offer created.' };
}

/** Switch an offer on or off. */
export async function setOfferActive(id: string, active: boolean): Promise<void> {
  await requireStaff('billing');
  await prisma.offer.update({ where: { id }, data: { active } });
  revalidatePath('/admin/offers');
}
