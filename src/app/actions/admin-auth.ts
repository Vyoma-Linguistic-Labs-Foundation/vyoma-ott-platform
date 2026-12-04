"use server";

import prisma from '@/lib/prisma';
import { setSessionUser, clearSession } from '@/lib/auth';
import { checkDistributedRateLimit, clearDistributedRateLimit } from '@/lib/rate-limit';
import { decryptTotpSecret, signTwoFactorChallenge, verifyTotpCode, verifyTwoFactorChallenge } from '@/lib/totp';
import { revalidatePath } from 'next/cache';

const ADMIN_ROLES = ['SUPER_ADMIN', 'ADMIN', 'MANAGER', 'FINANCE'];

async function finishAdminStep1(user: {
  id: string;
  email: string;
  sessionVersion: number;
  twoFactorEnabled: boolean;
  twoFactorSecret: string | null;
}) {
  const twoFactorSetting = await prisma.systemSetting.findUnique({
    where: { key: 'ADMIN_2FA_ENABLED' },
  });
  const isTwoFactorMasterOn = twoFactorSetting?.value === 'true';

  if (isTwoFactorMasterOn && user.twoFactorEnabled && user.twoFactorSecret) {
    // Hold off minting the session cookie until Google Authenticator 6-digit TOTP verifies
    const challengeToken = signTwoFactorChallenge(user.email, user.sessionVersion);
    return {
      success: false,
      requiresTwoFactor: true,
      challengeToken,
      email: user.email,
    };
  }

  await setSessionUser(user.email, false, user.sessionVersion);
  revalidatePath('/admin', 'layout');

  return {
    success: true,
    redirectTo: isTwoFactorMasterOn && !user.twoFactorEnabled ? '/admin/security?setup2fa=1' : '/admin',
  };
}

/**
 * Advanced Server-Side Gatekeeper for Administrative Provisioning.
 * Validates secure passphrases, enforces optional Google Authenticator 2FA, and sets HTTP-Only sessions.
 */
export async function authenticateAdmin(formData: FormData) {
  const rawEmail = ((formData.get('email') as string) || '').trim();
  const password = ((formData.get('password') as string) || '').trim();

  if (!rawEmail || !password) {
    return { success: false, message: 'All fields are mandatory.' };
  }

  const email = rawEmail.toLowerCase();

  const allowed = await checkDistributedRateLimit(`admin-login:${email}`, 7, 15 * 60 * 1000);
  if (!allowed) {
    return { success: false, message: 'Too many failed login attempts. Wait 15 minutes before retrying.' };
  }

  const SECURE_PASS = process.env.ADMIN_MASTER_KEY?.trim();
  const isMasterKeyMatch = Boolean(SECURE_PASS && password === SECURE_PASS);
  const isRootAdminEmail = email === 'admin@digitalsanskrit.com';

  // Accept root administrator credentials
  if (isMasterKeyMatch && isRootAdminEmail) {
    try {
      let user = await prisma.user.findFirst({
        where: { email: { equals: email, mode: 'insensitive' } },
      });

      if (!user) {
        user = await prisma.user.create({
          data: {
            email,
            name: 'Primary Administrator',
            role: 'SUPER_ADMIN',
            plan: 'PLATINUM',
          },
        });
      } else if (user.role === 'USER') {
        user = await prisma.user.update({
          where: { id: user.id },
          data: { role: 'SUPER_ADMIN' },
        });
      }

      await clearDistributedRateLimit(`admin-login:${email}`);
      return await finishAdminStep1(user);
    } catch (e) {
      console.error('Admin authentication internal failure:', e);
      return { success: false, message: 'Critical identity error.' };
    }
  }

  // Standard Administrator credential verification
  try {
    const { verifyPassword } = await import('@/lib/hash');
    const existingUser = await prisma.user.findFirst({
      where: { email: { equals: email, mode: 'insensitive' } },
    });

    if (existingUser && ADMIN_ROLES.includes(existingUser.role)) {
      if (isMasterKeyMatch || (existingUser.password && verifyPassword(password, existingUser.password))) {
        await clearDistributedRateLimit(`admin-login:${email}`);
        return await finishAdminStep1(existingUser);
      }
    }
  } catch (e) {
    console.error('Admin authentication standard check error:', e);
  }

  return { success: false, message: 'Access Refused. Invalid authorizations.' };
}

/** Step 2: Verifies 6-digit Google Authenticator TOTP code after password/master-key verification */
export async function verifyAdminTwoFactor(challengeToken: string, otpCode: string) {
  const challenge = verifyTwoFactorChallenge(challengeToken);
  if (!challenge) {
    return { success: false, message: 'Two-factor session expired. Please sign in again.' };
  }

  const rateAllowed = await checkDistributedRateLimit(`admin-2fa:${challenge.email}`, 6, 10 * 60 * 1000);
  if (!rateAllowed) {
    return { success: false, message: 'Too many invalid authenticator attempts. Wait 10 minutes.' };
  }

  try {
    const user = await prisma.user.findFirst({
      where: { email: { equals: challenge.email, mode: 'insensitive' } },
      select: {
        id: true,
        email: true,
        role: true,
        sessionVersion: true,
        twoFactorEnabled: true,
        twoFactorSecret: true,
      },
    });

    if (
      !user ||
      !ADMIN_ROLES.includes(user.role) ||
      user.sessionVersion !== challenge.sessionVersion ||
      !user.twoFactorEnabled ||
      !user.twoFactorSecret
    ) {
      return { success: false, message: 'Account authorization changed. Please sign in again.' };
    }

    const plainSecret = decryptTotpSecret(user.twoFactorSecret);
    if (!verifyTotpCode(plainSecret, otpCode, 1)) {
      return { success: false, message: 'Invalid Google Authenticator 6-digit code.' };
    }

    await clearDistributedRateLimit(`admin-2fa:${challenge.email}`);
    await setSessionUser(user.email, false, user.sessionVersion);
    revalidatePath('/admin', 'layout');

    return { success: true, redirectTo: '/admin' };
  } catch (err) {
    console.error('Admin 2FA verification failure:', err);
    return { success: false, message: 'Two-factor verification error.' };
  }
}

export async function logoutAdmin() {
  await clearSession();
  revalidatePath('/admin', 'layout');
  return { success: true };
}
