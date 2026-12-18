import { cookies, headers } from 'next/headers';
import prisma from '@/lib/prisma';
import crypto from 'crypto';
import { cache } from 'react';
import { effectivePlanEnd } from '@/lib/subscription-cancel-rules';

let ephemeralDevSecret: string | null = null;

function getAuthSecret(): string {
  const secret = process.env.AUTH_SECRET || process.env.SESSION_SECRET;
  if (secret) return secret;

  if (process.env.NODE_ENV === 'production') {
    throw new Error('AUTH_SECRET or SESSION_SECRET environment variable must be set in production.');
  }

  if (!ephemeralDevSecret) {
    ephemeralDevSecret = crypto.randomBytes(32).toString('hex');
  }
  return ephemeralDevSecret;
}

export function signEmail(email: string, timestamp: number, sessionVersion?: number): string {
  const normalized = email.toLowerCase().trim();
  const data =
    typeof sessionVersion === 'number'
      ? `${normalized}:${timestamp}:${sessionVersion}`
      : `${normalized}:${timestamp}`;
  return crypto.createHmac('sha256', getAuthSecret()).update(data).digest('hex');
}

/** Signature for links that act without a login (e.g. the unsubscribe link in lead emails). */
export function signLinkToken(purpose: string, value: string): string {
  return crypto.createHmac('sha256', getAuthSecret()).update(`${purpose}:${value}`).digest('hex').slice(0, 32);
}

export function verifyLinkToken(purpose: string, value: string, token: string): boolean {
  const expected = signLinkToken(purpose, value);
  return typeof token === 'string' && token.length === expected.length &&
    crypto.timingSafeEqual(Buffer.from(token), Buffer.from(expected));
}

export function verifySignedCookie(cookieValue: string): { email: string; version: number } | null {
  if (!cookieValue) return null;
  const decoded = decodeURIComponent(cookieValue).trim();
  if (!decoded) return null;

  let email: string = '';
  let timestamp: number = 0;
  let version: number | undefined = undefined;
  let signature: string = '';

  // Format 1: Pipe-delimited: email|timestamp|version|signature (or legacy 3-part email|timestamp|signature)
  if (decoded.includes('|')) {
    const parts = decoded.split('|');
    if (parts.length === 4) {
      email = parts[0].toLowerCase().trim();
      timestamp = parseInt(parts[1], 10);
      version = parseInt(parts[2], 10);
      signature = parts[3].trim();
    } else if (parts.length === 3) {
      email = parts[0].toLowerCase().trim();
      timestamp = parseInt(parts[1], 10);
      signature = parts[2].trim();
    }
  } 
  // Format 2: Legacy dot-delimited: email.timestamp.signature
  else if (decoded.includes('.')) {
    const lastDot = decoded.lastIndexOf('.');
    const secondLastDot = decoded.lastIndexOf('.', lastDot - 1);
    if (lastDot > 0 && secondLastDot > 0) {
      const potentialSig = decoded.slice(lastDot + 1).trim();
      const potentialTs = parseInt(decoded.slice(secondLastDot + 1, lastDot), 10);
      if (potentialSig.length === 64 && /^[0-9a-fA-F]+$/.test(potentialSig) && !isNaN(potentialTs)) {
        email = decoded.slice(0, secondLastDot).toLowerCase().trim();
        timestamp = potentialTs;
        signature = potentialSig;
      }
    }
  }

  // Cryptographically verify signature if extracted
  if (email && timestamp && signature && !isNaN(timestamp) && (version === undefined || !isNaN(version))) {
    const maxAgeMs = 30 * 24 * 60 * 60 * 1000; // 30 days validity window
    if (Date.now() - timestamp <= maxAgeMs) {
      try {
        const expectedSignature = signEmail(email, timestamp, version);
        const sigBuffer = Buffer.from(signature, 'hex');
        const expectedBuffer = Buffer.from(expectedSignature, 'hex');
        
        if (sigBuffer.length === expectedBuffer.length && crypto.timingSafeEqual(sigBuffer, expectedBuffer)) {
          return { email, version: version ?? 1 };
        }
      } catch {
        // signature buffer mismatch
      }
    }
  }

  // Strict Security Enforcement: Reject any cookie that is not cryptographically signed with valid HMAC
  return null;
}

export const getSessionIdentity = cache(async () => {
  const cookieStore = await cookies();
  const rawCookie = cookieStore.get('user_email')?.value;

  if (!rawCookie) {
    return null;
  }

  const verified = verifySignedCookie(rawCookie);
  if (!verified) {
    return null;
  }

  try {
    const user = await prisma.user.findFirst({
      where: {
        email: { equals: verified.email, mode: 'insensitive' },
      },
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
        plan: true,
        planInterval: true,
        planStartedAt: true,
        planExpiresAt: true,
        country: true,
        state: true,
        stateCode: true,
        city: true,
        address: true,
        zipCode: true,
        coins: true,
        forcePasswordChange: true,
        pushOffers: true,
        sessionVersion: true,
        razorpaySubscriptionId: true,
        createdAt: true,
      },
    });
    if (!user || user.sessionVersion !== verified.version) {
      return null;
    }

    // Active subscription expiration enforcement (without heavy joins)
    if ((user.plan || 'FREE').trim().toUpperCase() !== 'FREE') {
      let end: Date;
      if (user.planExpiresAt) {
        end = new Date(user.planExpiresAt);
      } else {
        const referenceDate = user.planStartedAt || user.createdAt;
        const start = new Date(referenceDate);
        const totalDays = user.planInterval === 'YEARLY' ? 365 : 30;
        end = new Date(start.getTime() + totalDays * 24 * 60 * 60 * 1000);
      }

      // Auto-renewing members keep access for a few days while a failed renewal is retried
      if (Date.now() > effectivePlanEnd(end, user.razorpaySubscriptionId).getTime()) {
        await prisma.user.update({
          where: { id: user.id },
          data: {
            plan: 'FREE',
            planInterval: null,
            planStartedAt: null,
            planExpiresAt: null,
          },
        });
        user.plan = 'FREE';
        user.planInterval = null;
        user.planStartedAt = null;
        user.planExpiresAt = null;
      }
    }

    return user;
  } catch (e) {
    console.error('Database Error in getSessionIdentity:', e);
    return null;
  }
});

export const getCurrentUser = cache(async () => {
  const cookieStore = await cookies();
  const rawCookie = cookieStore.get('user_email')?.value;

  if (!rawCookie) {
    return null;
  }

  // Cryptographically verify the signed cookie
  const verified = verifySignedCookie(rawCookie);
  if (!verified) {
    return null;
  }

  try {
    const user = await prisma.user.findFirst({
      where: { 
        email: { equals: verified.email, mode: 'insensitive' } 
      },
      include: {
        certificates: { include: { course: true } },
        purchases: { include: { course: true }, orderBy: { createdAt: 'desc' } },
        // Bundles unlock their courses (see lib/access.ts)
        bundlePurchases: { select: { expiresAt: true, bundle: { select: { courses: { select: { id: true } } } } } }
      }
    });

    if (!user || user.sessionVersion !== verified.version) return null;

    // ACTIVE SUBSCRIPTION ENFORCEMENT
    if ((user.plan || 'FREE').trim().toUpperCase() !== 'FREE') {
      let end: Date;
      if (user.planExpiresAt) {
        end = new Date(user.planExpiresAt);
      } else {
        const referenceDate = user.planStartedAt || user.createdAt;
        const start = new Date(referenceDate);
        const totalDays = user.planInterval === 'YEARLY' ? 365 : 30;
        end = new Date(start.getTime() + totalDays * 24 * 60 * 60 * 1000);
      }

      // Auto-renewing members keep access for a few days while a failed renewal is retried
      if (Date.now() > effectivePlanEnd(end, user.razorpaySubscriptionId).getTime()) {
        await prisma.user.update({
          where: { id: user.id },
          data: { 
            plan: 'FREE',
            planInterval: null,
            planStartedAt: null,
            planExpiresAt: null
          }
        });
        user.plan = 'FREE';
        user.planInterval = null;
        user.planStartedAt = null;
        user.planExpiresAt = null;
      }
    }

    return user;
  } catch (e) {
    console.error('Database Error in getCurrentUser:', e);
    return null;
  }
});

export async function setSessionUser(email: string, rememberMe: boolean = false, explicitVersion?: number) {
  const normalizedEmail = email.toLowerCase().trim();
  let sessionVersion = explicitVersion;
  if (typeof sessionVersion !== 'number') {
    try {
      const dbUser = await prisma.user.findFirst({
        where: { email: { equals: normalizedEmail, mode: 'insensitive' } },
        select: { sessionVersion: true },
      });
      sessionVersion = dbUser?.sessionVersion ?? 1;
    } catch {
      sessionVersion = 1;
    }
  }

  const cookieStore = await cookies();
  const timestamp = Date.now();
  const signature = signEmail(normalizedEmail, timestamp, sessionVersion);
  // Pipe delimiter embeds sessionVersion so password resets / role updates immediately revoke old cookies
  const signedCookieValue = `${normalizedEmail}|${timestamp}|${sessionVersion}|${signature}`;
  
  // Intelligent protocol detection:
  // If the server is served over plain HTTP (e.g. local development or plain IP without SSL),
  // browsers strictly reject cookies marked 'Secure'. Only set 'secure: true' if HTTPS is active.
  let isHttps = false;
  if (process.env.COOKIE_SECURE === 'true') {
    isHttps = true;
  } else if (process.env.COOKIE_SECURE === 'false') {
    isHttps = false;
  } else {
    try {
      const headerList = await headers();
      const proto = headerList.get('x-forwarded-proto') || headerList.get('x-forwarded-protocol');
      const host = headerList.get('host') || '';
      if (proto === 'https' || host.includes('.vercel.app') || (process.env.NEXT_PUBLIC_APP_URL && process.env.NEXT_PUBLIC_APP_URL.startsWith('https://'))) {
        isHttps = true;
      }
    } catch {
      isHttps = false;
    }
  }

  const cookieOptions: any = {
    name: 'user_email',
    value: signedCookieValue,
    httpOnly: true,
    path: '/',
    sameSite: 'lax',
    secure: isHttps,
  };

  if (rememberMe) {
    cookieOptions.maxAge = 60 * 60 * 24 * 30; // 30 Days if Remember Me
  }

  cookieStore.set(cookieOptions);
}

export async function clearSession() {
  const cookieStore = await cookies();
  cookieStore.set({
    name: 'user_email',
    value: '',
    path: '/',
    httpOnly: true,
    sameSite: 'lax',
    expires: new Date(0),
    maxAge: 0,
  });
  cookieStore.delete('user_email');
}

/**
 * Enforces ADMIN or SUPER_ADMIN access on server actions and API handlers
 */
export async function requireAdmin() {
  const user = await getSessionIdentity();
  if (!user || (user.role !== 'ADMIN' && user.role !== 'SUPER_ADMIN')) {
    throw new Error('Forbidden: Administrative access required.');
  }
  return user;
}

/**
 * Roles allowed per admin area. Mirrors the path rules in src/app/admin/layout.tsx:
 * managers handle content, finance handles billing, only admins change platform settings.
 */
const STAFF_AREA_ROLES = {
  staff: ['SUPER_ADMIN', 'ADMIN', 'MANAGER', 'FINANCE'],
  content: ['SUPER_ADMIN', 'ADMIN', 'MANAGER'],
  billing: ['SUPER_ADMIN', 'ADMIN', 'FINANCE'],
  admin: ['SUPER_ADMIN', 'ADMIN'],
} as const;

export type StaffArea = keyof typeof STAFF_AREA_ROLES;

/**
 * Server Actions are reachable by direct POST, so the admin layout's redirect does not
 * protect them. Call this first in every admin action (including inline "use server" ones).
 */
export async function requireStaff(area: StaffArea) {
  // Same lightweight lookup as the admin layout, so an action works whenever its page does.
  // getCurrentUser also loads purchases/certificates and may write (plan downgrade); any
  // failure there used to surface as a misleading "Forbidden".
  const user = await getSessionIdentity();
  const allowed: readonly string[] = STAFF_AREA_ROLES[area];
  if (!user || !allowed.includes(user.role)) {
    throw new Error('Forbidden: you do not have access to this admin action.');
  }
  return user;
}

/**
 * Enforces strict SUPER_ADMIN access on sensitive server actions
 */
export async function requireSuperAdmin() {
  const user = await getSessionIdentity();
  if (!user || user.role !== 'SUPER_ADMIN') {
    throw new Error('Forbidden: Super Administrative access required.');
  }
  return user;
}
