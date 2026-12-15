export interface WpUserPayload {
  ID?: number | string;
  user_login?: string;
  user_email?: string;
  display_name?: string;
  user_registered?: string;
  meta?: Record<string, unknown>;
}

export interface WpOrderItemForPlan {
  name?: string;
  total?: string | number;
}

export interface WpOrderForPlanPayload {
  ID?: number | string;
  status?: string;
  date_created?: string;
  billing_email?: string;
  items?: WpOrderItemForPlan[];
}

export interface ResolvedUserPlanCandidate {
  email: string;
  plan: 'GOLD' | 'PLATINUM';
  interval: 'MONTHLY' | 'YEARLY';
  startedAt: Date;
  expiresAt: Date;
}

function unwrapWpMetaValue(val: unknown): string {
  if (Array.isArray(val)) {
    return val.length > 0 ? String(val[0] ?? '').trim() : '';
  }
  return val !== undefined && val !== null ? String(val).trim() : '';
}

export function parseWpRegisteredIst(raw?: string | null): Date {
  const s = (raw || '').trim();
  if (!s) return new Date();
  if (s.includes('T') && (s.endsWith('Z') || /[+-]\d{2}:\d{2}$/.test(s))) {
    const d = new Date(s);
    return Number.isNaN(d.getTime()) ? new Date() : d;
  }
  const iso = `${s.replace(' ', 'T')}+05:30`;
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? new Date() : d;
}

export function normalizeWpUserRecord(wpUser: WpUserPayload) {
  const login = String(wpUser.user_login || '').trim();
  const rawEmail = String(wpUser.user_email || '').trim().toLowerCase();
  const email = rawEmail || (login ? `${login.toLowerCase()}@vyoma.invalid` : '');
  if (!email) return null;

  const meta = (wpUser.meta && typeof wpUser.meta === 'object' ? wpUser.meta : {}) as Record<string, unknown>;
  const firstName = unwrapWpMetaValue(meta.first_name);
  const lastName = unwrapWpMetaValue(meta.last_name);
  const fullMetaName = `${firstName} ${lastName}`.trim();
  const displayName = String(wpUser.display_name || '').trim();
  const name = displayName || fullMetaName || login || email.split('@')[0];

  const phone = unwrapWpMetaValue(meta.billing_phone) || null;
  const city = unwrapWpMetaValue(meta.billing_city) || null;
  const state = unwrapWpMetaValue(meta.billing_state) || null;
  const country = unwrapWpMetaValue(meta.billing_country) || 'IN';
  const zipCode = unwrapWpMetaValue(meta.billing_postcode) || null;

  return {
    email,
    name,
    password: 'migrated_user_password',
    forcePasswordChange: true,
    role: 'USER',
    plan: 'FREE',
    phone,
    city,
    state,
    country,
    zipCode,
    createdAt: parseWpRegisteredIst(wpUser.user_registered),
  };
}

export function extractSubscriptionPlansFromWpOrder(
  order: WpOrderForPlanPayload
): ResolvedUserPlanCandidate[] {
  const email = String(order.billing_email || '').trim().toLowerCase();
  if (!email) return [];

  const status = String(order.status || '').trim().toLowerCase();
  if (status !== 'completed' && status !== 'processing') return [];

  const orderDate = parseWpRegisteredIst(order.date_created);
  const items = Array.isArray(order.items) ? order.items : [];
  const results: ResolvedUserPlanCandidate[] = [];

  for (const item of items) {
    const lowerName = String(item?.name || '').trim().toLowerCase();
    if (!lowerName) continue;

    let plan: 'GOLD' | 'PLATINUM' | null = null;
    if (lowerName.includes('platinum')) plan = 'PLATINUM';
    else if (lowerName.includes('gold')) plan = 'GOLD';
    if (!plan) continue;

    const isYearly = lowerName.includes('annual') || lowerName.includes('yearly');
    const interval: 'MONTHLY' | 'YEARLY' = isYearly ? 'YEARLY' : 'MONTHLY';
    const durationDays = isYearly ? 365 : 30;
    const expiresAt = new Date(orderDate.getTime() + durationDays * 86400000);

    results.push({
      email,
      plan,
      interval,
      startedAt: orderDate,
      expiresAt,
    });
  }

  return results;
}

export function shouldReplaceUserPlan(
  current: {
    plan?: string | null;
    planExpiresAt?: Date | string | null;
    planStartedAt?: Date | string | null;
  },
  candidate: ResolvedUserPlanCandidate,
  now: Date = new Date()
): boolean {
  const currentPlan = String(current.plan || 'FREE').toUpperCase();
  if (currentPlan === 'FREE') return true;

  const currentExpiry = current.planExpiresAt ? new Date(current.planExpiresAt) : null;
  if (!currentExpiry || Number.isNaN(currentExpiry.getTime())) {
    return false; // Preserve manual/lifetime grants without an expiry date
  }

  // Prefer whichever expiry reaches further into the future; break active ties in favour of PLATINUM
  if (candidate.expiresAt.getTime() > currentExpiry.getTime()) {
    return candidate.plan === 'PLATINUM' || currentPlan !== 'PLATINUM' || currentExpiry.getTime() <= now.getTime();
  }

  if (
    candidate.plan === 'PLATINUM' &&
    currentPlan === 'GOLD' &&
    candidate.expiresAt.getTime() > now.getTime()
  ) {
    return true;
  }

  return false;
}
