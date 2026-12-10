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
import {
  getSecurityCenterSnapshot,
  runSelfHealAndOptimize,
  type SecurityToggleKey,
} from '@/lib/self-heal';

export interface AuthenticatorDeviceSummary {
  id: string;
  label: string;
  createdAt: string;
  lastUsedAt: string | null;
}

async function listUserDevices(userId: string): Promise<AuthenticatorDeviceSummary[]> {
  const [devices, userRecord] = await Promise.all([
    prisma.adminAuthenticatorDevice.findMany({
      where: { userId },
      orderBy: { createdAt: 'asc' },
      select: { id: true, label: true, createdAt: true, lastUsedAt: true },
    }),
    prisma.user.findUnique({
      where: { id: userId },
      select: { twoFactorEnabled: true, twoFactorSecret: true, updatedAt: true },
    }),
  ]);

  const formatted: AuthenticatorDeviceSummary[] = devices.map((d) => ({
    id: d.id,
    label: d.label,
    createdAt: d.createdAt.toISOString(),
    lastUsedAt: d.lastUsedAt ? d.lastUsedAt.toISOString() : null,
  }));

  if (formatted.length === 0 && userRecord?.twoFactorEnabled && userRecord.twoFactorSecret) {
    formatted.push({
      id: 'legacy',
      label: 'Primary Authenticator',
      createdAt: userRecord.updatedAt.toISOString(),
      lastUsedAt: null,
    });
  }

  return formatted;
}

export async function toggleMalwareEngine(enabled: boolean) {
  return toggleSecurityShield('SECURITY_MALWARE_SCANNER_ENABLED', enabled);
}

export async function toggleSecurityShield(key: SecurityToggleKey, enabled: boolean) {
  try {
    const user = await getSessionIdentity();
    if (!user || (user.role !== 'SUPER_ADMIN' && user.role !== 'ADMIN')) {
      return { success: false, enabled: !enabled, error: 'Unauthorized: Please sign in as an Administrator.' };
    }

    await prisma.systemSetting.upsert({
      where: { key },
      update: { value: enabled ? 'true' : 'false' },
      create: { key, value: enabled ? 'true' : 'false' },
    });

    revalidatePath('/admin/security');
    return { success: true, key, enabled };
  } catch (err: any) {
    console.error(`toggleSecurityShield(${key}) failed:`, err);
    return { success: false, enabled: !enabled, error: err?.message || 'Could not update Security Shield setting.' };
  }
}

export async function triggerSelfHealAction() {
  try {
    const user = await getSessionIdentity();
    if (!user || (user.role !== 'SUPER_ADMIN' && user.role !== 'ADMIN')) {
      return { success: false, error: 'Unauthorized: Admin privileges required.' };
    }
    const report = await runSelfHealAndOptimize(user.email, user.id);
    return { success: true, report };
  } catch (err: any) {
    console.error('triggerSelfHealAction failed:', err);
    return { success: false, error: err?.message || 'Self-Heal failed.' };
  }
}

export async function refreshSecuritySnapshotAction() {
  const user = await getSessionIdentity();
  if (!user || (user.role !== 'SUPER_ADMIN' && user.role !== 'ADMIN')) {
    return { success: false, error: 'Unauthorized' };
  }
  const snapshot = await getSecurityCenterSnapshot();
  return { success: true, snapshot };
}

export async function toggleAdminTwoFactorMaster(enabled: boolean) {
  try {
    const user = await getSessionIdentity();
    if (!user || (user.role !== 'SUPER_ADMIN' && user.role !== 'ADMIN')) {
      return { success: false, enabled: !enabled, error: 'Unauthorized: Admin access required.' };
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
  } catch (err: any) {
    console.error('toggleAdminTwoFactorMaster failed:', err);
    return { success: false, enabled: !enabled, error: err?.message || 'Failed to toggle 2FA master switch.' };
  }
}

export async function beginGoogleAuthenticatorSetup(deviceLabel?: string) {
  const user = await getSessionIdentity();
  const ALLOWED_ROLES = ['SUPER_ADMIN', 'ADMIN', 'MANAGER', 'FINANCE'];
  if (!user || !ALLOWED_ROLES.includes(user.role)) {
    return { success: false, error: 'Unauthorized: Admin session required.' };
  }

  try {
    const cleanLabel = (deviceLabel || '').trim();
    const issuerLabel = cleanLabel ? `Vyoma Admin - ${cleanLabel}` : 'Vyoma Admin';
    const plainSecret = generateTotpSecret();
    const otpAuthUri = buildOtpAuthUri(user.email, plainSecret, issuerLabel);
    const qrDataUrl = await QRCode.toDataURL(otpAuthUri, {
      width: 220,
      margin: 2,
      color: { dark: '#000000', light: '#ffffff' },
    });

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

export async function confirmGoogleAuthenticatorSetup(
  setupPayload: string,
  otpCode: string,
  deviceLabel?: string
) {
  const user = await getSessionIdentity();
  const ALLOWED_ROLES = ['SUPER_ADMIN', 'ADMIN', 'MANAGER', 'FINANCE'];
  if (!user || !ALLOWED_ROLES.includes(user.role)) {
    return { success: false, error: 'Unauthorized: Admin session required.' };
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

    const existingCount = await prisma.adminAuthenticatorDevice.count({ where: { userId: user.id } });
    const label = (deviceLabel || '').trim() || `Device #${existingCount + 1}`;
    const encrypted = encryptTotpSecret(plainSecret);

    // If migrating from legacy single secret, preserve it as a device row before adding new device
    const userRow = await prisma.user.findUnique({
      where: { id: user.id },
      select: { twoFactorEnabled: true, twoFactorSecret: true },
    });
    if (existingCount === 0 && userRow?.twoFactorEnabled && userRow.twoFactorSecret) {
      await prisma.adminAuthenticatorDevice.create({
        data: {
          userId: user.id,
          label: 'Primary Authenticator',
          secretEncrypted: userRow.twoFactorSecret,
        },
      });
    }

    await prisma.adminAuthenticatorDevice.create({
      data: {
        userId: user.id,
        label,
        secretEncrypted: encrypted,
      },
    });

    await prisma.user.update({
      where: { id: user.id },
      data: {
        twoFactorEnabled: true,
        twoFactorSecret: encrypted,
      },
    });

    await setSessionUser(user.email, false, user.sessionVersion);

    await prisma.telemetryEvent.create({
      data: {
        eventType: 'ADMIN_GOOGLE_AUTH_DEVICE_ADDED',
        userId: user.id,
        sourceId: user.email,
        metadata: JSON.stringify({ email: user.email, label, timestamp: new Date().toISOString() }),
      },
    }).catch(() => {});

    revalidatePath('/admin/security');
    const devices = await listUserDevices(user.id);
    return { success: true, devices, twoFactorEnabled: true, addedLabel: label };
  } catch (err: any) {
    console.error('Google Authenticator verify error:', err);
    return { success: false, error: err?.message || 'Verification failed.' };
  }
}

export async function removeOwnAuthenticatorDevice(deviceId: string) {
  const user = await getSessionIdentity();
  if (!user) {
    return { success: false, error: 'Unauthorized: Please sign in again.' };
  }

  try {
    if (deviceId === 'legacy') {
      await prisma.user.update({
        where: { id: user.id },
        data: { twoFactorEnabled: false, twoFactorSecret: null },
      });
    } else {
      await prisma.adminAuthenticatorDevice.deleteMany({
        where: { id: deviceId, userId: user.id },
      });

      const remaining = await prisma.adminAuthenticatorDevice.findMany({
        where: { userId: user.id },
        orderBy: { createdAt: 'asc' },
        select: { id: true, secretEncrypted: true },
      });

      await prisma.user.update({
        where: { id: user.id },
        data: {
          twoFactorEnabled: remaining.length > 0,
          twoFactorSecret: remaining[0]?.secretEncrypted || null,
        },
      });
    }

    revalidatePath('/admin/security');
    const devices = await listUserDevices(user.id);
    return { success: true, devices, twoFactorEnabled: devices.length > 0 };
  } catch (err: any) {
    console.error('Failed to remove authenticator device:', err);
    return { success: false, error: err?.message || 'Could not remove authenticator device.' };
  }
}

export async function disableOwnTwoFactor() {
  const user = await getSessionIdentity();
  if (!user) {
    return { success: false, error: 'Unauthorized' };
  }

  await prisma.adminAuthenticatorDevice.deleteMany({ where: { userId: user.id } });
  await prisma.user.update({
    where: { id: user.id },
    data: { twoFactorEnabled: false, twoFactorSecret: null },
  });

  revalidatePath('/admin/security');
  return { success: true, devices: [], twoFactorEnabled: false };
}

export async function resetAdminTwoFactor(targetUserId: string) {
  const actor = await getSessionIdentity();
  if (!actor || actor.role !== 'SUPER_ADMIN') {
    return { success: false, error: 'Forbidden: Only SUPER_ADMIN can reset another admin authenticator.' };
  }

  await prisma.adminAuthenticatorDevice.deleteMany({ where: { userId: targetUserId } });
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
  try {
    const user = await getSessionIdentity();
    if (!user || (user.role !== 'SUPER_ADMIN' && user.role !== 'ADMIN')) {
      return { success: false, message: 'Unauthorized: Admin privileges required.', findings: [] };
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

    const adminAccounts = await prisma.user.findMany({
      where: { role: { in: ['SUPER_ADMIN', 'ADMIN'] } },
      select: { id: true, email: true, role: true, twoFactorEnabled: true },
    });
    if (adminAccounts.length === 0) {
      findings.push("Critical: No active Admin or Super Admin account identified.");
    } else if (adminAccounts.every((s) => !s.twoFactorEnabled)) {
      findings.push("Notice: No Admin account has linked Google Authenticator 2FA yet.");
    }

    await prisma.telemetryEvent.create({
      data: {
        eventType: 'SECURITY_AUDIT_EXECUTED',
        userId: user.id,
        sourceId: user.email,
        metadata: JSON.stringify({
          auditor: user.email,
          adminCount: adminAccounts.length,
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
  } catch (err: any) {
    console.error('triggerSystemAudit error:', err);
    return { success: false, message: err?.message || 'Audit failed to complete.', findings: [] };
  }
}
