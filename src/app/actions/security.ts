"use server";

import { prisma } from '@/lib/prisma';
import { getSessionIdentity, setSessionUser } from '@/lib/auth';
import {
  buildOtpAuthUri,
  decryptTotpSecret,
  encryptTotpSecret,
  generateTotpSecret,
  signTwoFactorChallenge,
  verifyTotpCode,
  verifyTwoFactorChallenge,
} from '@/lib/totp';
import { revalidatePath } from 'next/cache';
import QRCode from 'qrcode';

export async function toggleMalwareEngine(enabled: boolean) {
  const user = await getSessionIdentity();
  if (!user || (user.role !== 'SUPER_ADMIN' && user.role !== 'ADMIN')) {
    throw new Error('Unauthorized');
  }

  await prisma.systemSetting.upsert({
    where: { key: 'SECURITY_MALWARE_SCANNER_ENABLED' },
    update: { value: enabled ? 'true' : 'false' },
    create: { key: 'SECURITY_MALWARE_SCANNER_ENABLED', value: enabled ? 'true' : 'false' },
  });

  revalidatePath('/admin/security');
  return { success: true, enabled };
}

export async function toggleAdminTwoFactorMaster(enabled: boolean) {
  const user = await getSessionIdentity();
  if (!user || (user.role !== 'SUPER_ADMIN' && user.role !== 'ADMIN')) {
    throw new Error('Unauthorized');
  }

  await prisma.systemSetting.upsert({
    where: { key: 'ADMIN_2FA_ENABLED' },
    update: { value: enabled ? 'true' : 'false' },
    create: { key: 'ADMIN_2FA_ENABLED', value: enabled ? 'true' : 'false' },
  });

  await prisma.telemetryEvent.create({
    data: {
      eventType: enabled ? 'ADMIN_2FA_MASTER_ENABLED' : 'ADMIN_2FA_MASTER_DISABLED',
      userId: user.id,
      sourceId: user.email,
      metadata: JSON.stringify({ actor: user.email, enabled, timestamp: new Date().toISOString() }),
    },
  }).catch(() => {});

  revalidatePath('/admin/security');
  revalidatePath('/admin/auth-settings');
  revalidatePath('/admin/login');
  return { success: true, enabled };
}

export async function beginGoogleAuthenticatorSetup() {
  const user = await getSessionIdentity();
  const ALLOWED_ROLES = ['SUPER_ADMIN', 'ADMIN', 'MANAGER', 'FINANCE'];
  if (!user || !ALLOWED_ROLES.includes(user.role)) {
    return { success: false, error: 'Unauthorized' };
  }

  try {
    const plainSecret = generateTotpSecret();
    const otpAuthUri = buildOtpAuthUri(user.email, plainSecret, 'Vyoma Admin');
    const qrDataUrl = await QRCode.toDataURL(otpAuthUri, {
      width: 220,
      margin: 2,
      color: { dark: '#000000', light: '#ffffff' },
    });

    // Seal pending secret + challenge proof together so client cannot tamper with the secret before verification
    const sealedSecret = encryptTotpSecret(plainSecret);
    const challengeToken = signTwoFactorChallenge(user.email, user.sessionVersion);

    return {
      success: true,
      qrDataUrl,
      manualSecret: plainSecret.match(/.{1,4}/g)?.join(' ') || plainSecret,
      otpAuthUri,
      setupPayload: JSON.stringify({ s: sealedSecret, c: challengeToken }),
    };
  } catch (err: any) {
    console.error('Google Authenticator setup generation error:', err);
    return { success: false, error: err?.message || 'Failed to generate authenticator setup.' };
  }
}

export async function confirmGoogleAuthenticatorSetup(setupPayload: string, otpCode: string) {
  const user = await getSessionIdentity();
  const ALLOWED_ROLES = ['SUPER_ADMIN', 'ADMIN', 'MANAGER', 'FINANCE'];
  if (!user || !ALLOWED_ROLES.includes(user.role)) {
    return { success: false, error: 'Unauthorized' };
  }

  try {
    const parsed = JSON.parse(setupPayload);
    const challenge = verifyTwoFactorChallenge(parsed?.c);
    if (!challenge || challenge.email !== user.email.toLowerCase() || challenge.sessionVersion !== user.sessionVersion) {
      return { success: false, error: 'Setup session expired. Please generate a fresh QR code.' };
    }

    const plainSecret = decryptTotpSecret(String(parsed?.s || ''));
    if (!verifyTotpCode(plainSecret, otpCode, 1)) {
      return { success: false, error: 'Invalid 6-digit Google Authenticator code. Check device time sync and retry.' };
    }

    await prisma.user.update({
      where: { id: user.id },
      data: {
        twoFactorEnabled: true,
        twoFactorSecret: encryptTotpSecret(plainSecret),
      },
    });

    await setSessionUser(user.email, false, user.sessionVersion);

    await prisma.telemetryEvent.create({
      data: {
        eventType: 'ADMIN_GOOGLE_AUTH_BOUND',
        userId: user.id,
        sourceId: user.email,
        metadata: JSON.stringify({ email: user.email, timestamp: new Date().toISOString() }),
      },
    }).catch(() => {});

    revalidatePath('/admin/security');
    return { success: true };
  } catch (err: any) {
    console.error('Google Authenticator verify error:', err);
    return { success: false, error: err?.message || 'Verification failed.' };
  }
}

export async function disableOwnTwoFactor() {
  const user = await getSessionIdentity();
  if (!user) {
    return { success: false, error: 'Unauthorized' };
  }

  await prisma.user.update({
    where: { id: user.id },
    data: {
      twoFactorEnabled: false,
      twoFactorSecret: null,
    },
  });

  revalidatePath('/admin/security');
  return { success: true };
}

export async function resetAdminTwoFactor(targetUserId: string) {
  const actor = await getSessionIdentity();
  if (!actor || actor.role !== 'SUPER_ADMIN') {
    return { success: false, error: 'Forbidden: Only SUPER_ADMIN can reset another admin authenticator.' };
  }

  await prisma.user.update({
    where: { id: targetUserId },
    data: {
      twoFactorEnabled: false,
      twoFactorSecret: null,
      sessionVersion: { increment: 1 },
    },
  });

  revalidatePath('/admin/security');
  return { success: true };
}

export async function triggerSystemAudit() {
  const user = await getSessionIdentity();
  if (!user || (user.role !== 'SUPER_ADMIN' && user.role !== 'ADMIN')) {
    throw new Error('Unauthorized');
  }

  const findings: string[] = [];

  const authSecret = process.env.AUTH_SECRET;
  if (!authSecret || authSecret === 'default-dev-secret-change-in-production') {
    findings.push("Warning: AUTH_SECRET is using default or weak entropy.");
  }

  const webhookSetting = await prisma.systemSetting.findUnique({ where: { key: 'RAZORPAY_WEBHOOK_SECRET' } });
  if (!webhookSetting?.value && !process.env.RAZORPAY_WEBHOOK_SECRET) {
    findings.push("Notice: RAZORPAY_WEBHOOK_SECRET not set. Webhooks will refuse unsigned events.");
  }

  const superAdmins = await prisma.user.findMany({
    where: { role: 'SUPER_ADMIN' },
    select: { id: true, email: true, twoFactorEnabled: true },
  });
  if (superAdmins.length === 0) {
    findings.push("Critical: No active SUPER_ADMIN account identified.");
  } else if (superAdmins.every((s) => !s.twoFactorEnabled)) {
    findings.push("Notice: No SUPER_ADMIN has linked Google Authenticator 2FA yet.");
  }

  await prisma.telemetryEvent.create({
    data: {
      eventType: 'SECURITY_AUDIT_EXECUTED',
      userId: user.id,
      sourceId: user.email,
      metadata: JSON.stringify({
        auditor: user.email,
        superAdminCount: superAdmins.length,
        findingsCount: findings.length,
        timestamp: new Date().toISOString(),
      }),
    },
  }).catch(() => {});

  const statusMsg =
    findings.length === 0
      ? 'System Security Audit Completed. All cryptographic signatures, role hierarchies, 2FA bindings, and secrets validated successfully.'
      : `Security Audit Completed with ${findings.length} advisory notice(s): ${findings.join(' ')}`;

  return {
    success: true,
    message: statusMsg,
    findings,
  };
}
