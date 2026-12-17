/**
 * What redeeming a voucher gives (pure; no database). Rules:
 * - Free / expired member: the voucher's plan for its exact duration, from now.
 * - Active member on the SAME plan: the duration is added to their current end date.
 * - Active member on a DIFFERENT plan: the same VALUE is added to their current plan
 *   (days × voucher plan price ÷ current plan price), so a 15-day Platinum code no longer turns
 *   a whole paid year into Platinum and a Gold code no longer gives Platinum time.
 * The plan start date of an active plan is never reset (refund windows and upgrade credit use it).
 */

const DAY = 24 * 60 * 60 * 1000;

export type VoucherLike = { plan: string; months: number; days?: number | null };
export type MemberPlan = { plan: string; planInterval: string | null; planStartedAt: Date | null; planExpiresAt: Date | null };
/** Yearly INR price per plan name, for value conversion between plans. */
export type PlanPrices = Record<string, number>;

export type VoucherGrant = {
  plan: string;
  planInterval: string;
  planStartedAt: Date;
  planExpiresAt: Date;
  addedDays: number;
  durationLabel: string;
  note: string | null;
};

/** End date after adding the voucher's duration: real calendar months, or an exact number of days. */
export function addVoucherDuration(from: Date, v: VoucherLike): Date {
  if (v.days && v.days > 0) return new Date(from.getTime() + v.days * DAY);
  if (v.months > 0) {
    const d = new Date(from);
    const day = d.getUTCDate();
    d.setUTCMonth(d.getUTCMonth() + v.months);
    if (d.getUTCDate() < day) d.setUTCDate(0); // 31 Jan + 1 month → 28/29 Feb, not 3 Mar
    return d;
  }
  return new Date(from.getTime() + 15 * DAY); // legacy XP vouchers: months = 0 meant 15 days
}

export function voucherDurationLabel(v: VoucherLike): string {
  if (v.days && v.days > 0) return `${v.days} Days`;
  if (v.months >= 12 && v.months % 12 === 0) return v.months === 12 ? '1 Year' : `${v.months / 12} Years`;
  if (v.months > 0) return v.months === 1 ? '1 Month' : `${v.months} Months`;
  return '15 Days';
}

export function computeVoucherGrant(member: MemberPlan, voucher: VoucherLike, prices: PlanPrices, now = new Date()): VoucherGrant {
  const voucherPlan = voucher.plan.toUpperCase();
  const currentPlan = (member.plan || 'FREE').toUpperCase();
  const active = currentPlan !== 'FREE' && !!member.planExpiresAt && member.planExpiresAt.getTime() > now.getTime();
  const fullEnd = addVoucherDuration(now, voucher);
  const voucherDays = Math.round((fullEnd.getTime() - now.getTime()) / DAY);

  if (!active) {
    return {
      plan: voucherPlan,
      planInterval: voucherDays >= 365 ? 'YEARLY' : 'MONTHLY',
      planStartedAt: now,
      planExpiresAt: fullEnd,
      addedDays: voucherDays,
      durationLabel: voucherDurationLabel(voucher),
      note: null,
    };
  }

  const keep = { planInterval: member.planInterval || 'MONTHLY', planStartedAt: member.planStartedAt || now };
  if (currentPlan === voucherPlan) {
    const end = addVoucherDuration(member.planExpiresAt!, voucher);
    return { plan: currentPlan, ...keep, planExpiresAt: end, addedDays: voucherDays, durationLabel: voucherDurationLabel(voucher), note: null };
  }

  const from = prices[voucherPlan];
  const to = prices[currentPlan];
  const ratio = from > 0 && to > 0 ? from / to : 1;
  const days = Math.max(1, Math.round(voucherDays * ratio));
  return {
    plan: currentPlan,
    ...keep,
    planExpiresAt: new Date(member.planExpiresAt!.getTime() + days * DAY),
    addedDays: days,
    durationLabel: `${days} Days`,
    note: `You are on ${currentPlan}, so this ${voucherDurationLabel(voucher)} ${voucherPlan} code added ${days} days of ${currentPlan} (the same value).`,
  };
}

export type VoucherState = 'ACTIVE' | 'USED' | 'EXPIRED' | 'DISABLED';
export function voucherState(v: { isUsed: boolean; disabled?: boolean | null; expiresAt?: Date | null }, now = new Date()): VoucherState {
  if (v.isUsed) return 'USED';
  if (v.disabled) return 'DISABLED';
  if (v.expiresAt && v.expiresAt.getTime() < now.getTime()) return 'EXPIRED';
  return 'ACTIVE';
}

/** Recognizes friend-gifted or XP activation voucher keys so checkout coupon forms can route them cleanly. */
export function isGiftVoucherCode(rawCode?: string | null): boolean {
  const clean = (rawCode || '').trim().toUpperCase();
  return clean.startsWith('GIFT-');
}

/** Formats a plan expiration timestamp in IST (en-IN) consistently across voucher and auto-renew notices. */
export function formatVoucherExpiry(expiresAt?: Date | string | null): string | null {
  if (!expiresAt) return null;
  const d = expiresAt instanceof Date ? expiresAt : new Date(expiresAt);
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' });
}

/** Explains clearly that extending plan expiry via gift vouchers does not automatically pause Razorpay auto-renew billing. */
export function buildVoucherAutoRenewNotice(expiresAt?: Date | string | null): string {
  const until = formatVoucherExpiry(expiresAt);
  if (until) {
    return `Auto-renew is active on your account. Gift days extended your access until ${until}, while your Razorpay recurring mandate remains scheduled unless cancelled in Profile.`;
  }
  return 'Auto-renew is active on your account. Gift days extend your access expiry, while your Razorpay recurring mandate remains scheduled unless cancelled in Profile.';
}
