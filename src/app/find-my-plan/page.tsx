import type { Metadata } from 'next';
import { headers } from 'next/headers';
import prisma from '@/lib/prisma';
import { getCurrentUser } from '@/lib/auth';
import NavBar from '@/app/components/NavBar';
import Footer from '@/app/components/Footer';
import { FindMyPlanView, type FindMyPlanUserData } from '@/app/components/FindMyPlanModal';
import { buildPageMetadata } from '@/lib/seo-schema';
import { DEFAULT_PUBLIC_PLANS, filterPublicGiftPlans } from '@/lib/public-plans';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = buildPageMetadata({
  title: 'Find My Plan & Pricing — Gold & Platinum Memberships',
  description:
    'Compare Free, Gold, and Platinum Digital Sanskrit memberships with monthly & yearly pricing, prorated upgrades, and gift voucher activation.',
  path: '/find-my-plan',
  keywords: [
    'Vyoma OTT pricing',
    'Find My Plan Digital Sanskrit',
    'Gold Platinum Sanskrit subscription',
    'Sanskrit From Home plans',
  ],
});

export default async function FindMyPlanPage({
  searchParams,
}: {
  searchParams: Promise<{ voucher?: string; code?: string }>;
}) {
  const [headersList, rawPlans, user, sp] = await Promise.all([
    headers(),
    prisma.plan.findMany().catch(() => []),
    getCurrentUser(),
    searchParams,
  ]);

  const publicPlans = filterPublicGiftPlans(rawPlans);
  const plans = publicPlans.length ? publicPlans : [...DEFAULT_PUBLIC_PLANS];

  const userCountry = (user?.country || '').trim().toUpperCase();
  const initialIsAbroad =
    Boolean(userCountry && userCountry !== 'IN' && userCountry !== 'INDIA') ||
    headersList.get('x-user-currency') === 'USD';

  const daysRemaining =
    user?.planExpiresAt
      ? Math.max(
          0,
          Math.ceil(
            (new Date(user.planExpiresAt).getTime() - Date.now()) / (1000 * 60 * 60 * 24)
          )
        )
      : null;

  const userPlanData: FindMyPlanUserData = user
    ? {
        isLoggedIn: true,
        user: {
          id: user.id,
          name: user.name ?? null,
          email: user.email,
          plan: user.plan || 'FREE',
          planInterval: user.planInterval || 'YEARLY',
          planStartedAt: user.planStartedAt ? new Date(user.planStartedAt).toISOString() : null,
          planExpiresAt: user.planExpiresAt ? new Date(user.planExpiresAt).toISOString() : null,
          createdAt: user.createdAt ? new Date(user.createdAt).toISOString() : null,
          daysRemaining,
          coins: user.coins ?? 0,
          country: user.country ?? null,
          state: user.state ?? null,
          stateCode: user.stateCode ?? null,
          city: user.city ?? null,
          address: user.address ?? null,
          zipCode: user.zipCode ?? null,
        },
      }
    : { isLoggedIn: false, user: null };

  const initialGiftCode = typeof sp.code === 'string' ? sp.code.trim().toUpperCase() : '';
  const initialShowGift = sp.voucher === '1' || sp.voucher === 'true' || Boolean(initialGiftCode);

  return (
    <div style={{ minHeight: '100vh', background: '#050811', color: '#fff', display: 'flex', flexDirection: 'column' }}>
      <NavBar />
      <main
        style={{
          flex: 1,
          padding: 'clamp(108px, 12vw, 150px) 16px 64px',
          background: 'radial-gradient(circle at 50% 0%, rgba(242, 100, 34, 0.14) 0%, rgba(5, 8, 17, 1) 60%)',
        }}
      >
        <FindMyPlanView
          variant="page"
          userPlanData={userPlanData}
          initialPlans={plans}
          initialIsAbroad={initialIsAbroad}
          initialShowGift={initialShowGift}
          initialGiftCode={initialGiftCode}
        />
      </main>
      <Footer userPlanData={userPlanData} />
    </div>
  );
}
