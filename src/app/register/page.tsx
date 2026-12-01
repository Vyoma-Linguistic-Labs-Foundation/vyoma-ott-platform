import { Suspense } from 'react';
import prisma from '@/lib/prisma';
import RegisterFormClient from './RegisterFormClient';

// Rendered per request (as before): the root layout no longer forces dynamic rendering, and this
// page reads the database, which is not available at build time. Opt in to caching deliberately.
export const dynamic = 'force-dynamic';

export default async function RegisterPage() {
  let allowPassword = true;
  let allowGoogle = false;
  let googleClientId = "";

  try {
    const pSetting = await prisma.systemSetting.findUnique({ where: { key: 'AUTH_ALLOW_PASSWORD' } });
    if (pSetting) allowPassword = pSetting.value !== 'false';

    const gSetting = await prisma.systemSetting.findUnique({ where: { key: 'AUTH_ALLOW_GOOGLE' } });
    if (gSetting) allowGoogle = gSetting.value === 'true';

    const idSetting = await prisma.systemSetting.findUnique({ where: { key: 'AUTH_GOOGLE_CLIENT_ID' } });
    if (idSetting) googleClientId = idSetting.value;
  } catch (e) {}

  return (
    <Suspense fallback={
      <div style={{ minHeight: '100vh', background: '#050505', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff' }}>
        Loading...
      </div>
    }>
      <RegisterFormClient 
        allowPassword={allowPassword} 
        allowGoogle={allowGoogle} 
        googleClientId={googleClientId} 
      />
    </Suspense>
  );
}
