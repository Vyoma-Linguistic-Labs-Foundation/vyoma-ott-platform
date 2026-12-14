import type { Metadata } from 'next';
import prisma from '@/lib/prisma';
import SubscribeClientPage from './SubscribeClientPage';
import { headers } from 'next/headers';
import { getCurrentUser } from '@/lib/auth';
import { buildPageMetadata } from '@/lib/seo-schema';

// Rendered per request (as before): the root layout no longer forces dynamic rendering, and this
// page reads the database, which is not available at build time. Opt in to caching deliberately.
export const dynamic = 'force-dynamic';

export const metadata: Metadata = buildPageMetadata({
  title: 'Membership Plans — Gold & Platinum Access',
  description:
    'Compare Free, Gold, and Platinum memberships on Vyoma OTT. Unlock unlimited Digital Sanskrit streaming and Sanskrit From Home certification courses.',
  path: '/subscribe',
  keywords: [
    'Vyoma OTT subscription',
    'Digital Sanskrit streaming membership',
    'Sanskrit From Home courses plan',
    'Gold Platinum Sanskrit plan',
  ],
});

export default async function SubscribePage() {
  const [headersList, rawPlans, user, paidCourses] = await Promise.all([
    headers(),
    prisma.plan.findMany(),
    getCurrentUser(),
    prisma.course.findMany({
      where: { accessLevel: 'PAID', isPrivate: false },
      select: {
        id: true,
        title: true,
        description: true,
        thumbnailUrl: true,
        price: true,
      },
    }),
  ]);
  const currency = headersList.get('x-user-currency') || 'INR';

  const plans = rawPlans.length ? rawPlans : [
    { name: 'GOLD', interval: 'MONTHLY', priceINR: 39, priceUSD: 3 },
    { name: 'GOLD', interval: 'YEARLY', priceINR: 390, priceUSD: 25 },
    { name: 'PLATINUM', interval: 'MONTHLY', priceINR: 49, priceUSD: 5 },
    { name: 'PLATINUM', interval: 'YEARLY', priceINR: 490, priceUSD: 50 },
  ];

  const activeUser = user || {
    plan: 'FREE',
    planInterval: 'YEARLY',
    planStartedAt: new Date(),
    email: 'guest@vyoma.com'
  };

  return <SubscribeClientPage initialPlans={plans as any} currentUser={activeUser as any} paidCourses={paidCourses} defaultCurrency={currency} />;
}
