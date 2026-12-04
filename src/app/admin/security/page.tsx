import { prisma } from '@/lib/prisma';
import SecurityClient from './SecurityClient';
import { getSessionIdentity } from '@/lib/auth';
import { redirect } from 'next/navigation';

export const metadata = {
  title: 'Security Center | Vyoma Admin',
};

export default async function SecurityPage() {
  const user = await getSessionIdentity();
  if (!user || (user.role !== 'SUPER_ADMIN' && user.role !== 'ADMIN')) {
    redirect('/admin?error=UnauthorizedSecurityAccess');
  }

  const [settings, adminUsers, ownRecord] = await Promise.all([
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
        updatedAt: true,
      },
      orderBy: { role: 'desc' },
    }),
    prisma.user.findUnique({
      where: { id: user.id },
      select: { id: true, email: true, role: true, twoFactorEnabled: true },
    }),
  ]);

  const settingsMap = new Map(settings.map((s) => [s.key, s.value]));
  const engineEnabled = settingsMap.get('SECURITY_MALWARE_SCANNER_ENABLED') === 'true';
  const twoFactorMasterEnabled = settingsMap.get('ADMIN_2FA_ENABLED') === 'true';

  return (
    <SecurityClient
      initialEngineEnabled={engineEnabled}
      initialTwoFactorMasterEnabled={twoFactorMasterEnabled}
      currentAdmin={
        ownRecord || {
          id: user.id,
          email: user.email,
          role: user.role,
          twoFactorEnabled: false,
        }
      }
      adminUsers={adminUsers}
    />
  );
}
