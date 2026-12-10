import { prisma } from '@/lib/prisma';
import SecurityClient from './SecurityClient';
import { getSessionIdentity } from '@/lib/auth';
import { redirect } from 'next/navigation';
import { getSecurityCenterSnapshot } from '@/lib/self-heal';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'Security Center | Vyoma Admin',
};

export default async function SecurityPage() {
  const user = await getSessionIdentity();
  if (!user || (user.role !== 'SUPER_ADMIN' && user.role !== 'ADMIN')) {
    redirect('/admin?error=UnauthorizedSecurityAccess');
  }

  const [settings, adminUsersRaw, ownRecord, ownDevicesRaw, initialSnapshot] = await Promise.all([
    prisma.systemSetting.findMany({
      where: {
        key: { in: ['SECURITY_MALWARE_SCANNER_ENABLED', 'ADMIN_2FA_ENABLED'] },
      },
    }),
    prisma.user.findMany({
      where: {
        role: { in: ['SUPER_ADMIN', 'ADMIN', 'MANAGER', 'FINANCE'] },
      },
      select: {
        id: true,
        email: true,
        role: true,
        twoFactorEnabled: true,
        twoFactorSecret: true,
        updatedAt: true,
        _count: { select: { authenticatorDevices: true } },
      },
      orderBy: { role: 'desc' },
    }),
    prisma.user.findUnique({
      where: { id: user.id },
      select: { id: true, email: true, role: true, twoFactorEnabled: true, twoFactorSecret: true, updatedAt: true },
    }),
    prisma.adminAuthenticatorDevice.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: 'asc' },
      select: { id: true, label: true, createdAt: true, lastUsedAt: true },
    }),
    getSecurityCenterSnapshot(),
  ]);

  const settingsMap = new Map(settings.map((s) => [s.key, s.value]));
  const engineEnabled = settingsMap.get('SECURITY_MALWARE_SCANNER_ENABLED') !== 'false';
  const twoFactorMasterEnabled = settingsMap.get('ADMIN_2FA_ENABLED') === 'true';

  const initialDevices = ownDevicesRaw.map((d) => ({
    id: d.id,
    label: d.label,
    createdAt: d.createdAt.toISOString(),
    lastUsedAt: d.lastUsedAt ? d.lastUsedAt.toISOString() : null,
  }));

  if (initialDevices.length === 0 && ownRecord?.twoFactorEnabled && ownRecord.twoFactorSecret) {
    initialDevices.push({
      id: 'legacy',
      label: 'Primary Authenticator',
      createdAt: ownRecord.updatedAt.toISOString(),
      lastUsedAt: null,
    });
  }

  const adminUsers = adminUsersRaw.map((u) => {
    const devCount = u._count.authenticatorDevices || (u.twoFactorEnabled && u.twoFactorSecret ? 1 : 0);
    return {
      id: u.id,
      email: u.email,
      role: u.role,
      twoFactorEnabled: u.twoFactorEnabled && devCount > 0,
      deviceCount: devCount,
      updatedAt: u.updatedAt.toISOString(),
    };
  });

  return (
    <SecurityClient
      initialEngineEnabled={engineEnabled}
      initialTwoFactorMasterEnabled={twoFactorMasterEnabled}
      initialSnapshot={initialSnapshot}
      currentAdmin={{
        id: user.id,
        email: user.email,
        role: user.role,
        twoFactorEnabled: initialDevices.length > 0,
      }}
      initialDevices={initialDevices}
      adminUsers={adminUsers}
    />
  );
}
