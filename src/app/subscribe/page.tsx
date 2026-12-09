import type { Metadata } from 'next';
import prisma from '@/lib/prisma';
import SubscribeClientPage from './SubscribeClientPage';
import { headers } from 'next/headers';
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
  const headersList = await headers();
  const currency = headersList.get('x-user-currency') || 'INR';
  // Fetch real dynamic pricing from DB
  const rawPlans = await prisma.plan.findMany();
  
  // Standardized fallback in case DB empty, but usually loaded
  const plans = rawPlans.length ? rawPlans : [
    { name: 'GOLD', interval: 'MONTHLY', priceINR: 39, priceUSD: 3 },
    { name: 'GOLD', interval: 'YEARLY', priceINR: 390, priceUSD: 25 },
    { name: 'PLATINUM', interval: 'MONTHLY', priceINR: 49, priceUSD: 5 },
    { name: 'PLATINUM', interval: 'YEARLY', priceINR: 490, priceUSD: 50 },
  ];

  // Fetch authentic logged in user for precise live calculation (no fake data)
  const { getCurrentUser } = await import('@/lib/auth');
  const user = await getCurrentUser();

  // Fallback minimal user structure if entirely logged out, forcing active calculations
  const activeUser = user || {
    plan: 'FREE',
    planInterval: 'YEARLY',
    planStartedAt: new Date(),
    email: 'guest@vyoma.com'
  };

  // Fetch individual PAID courses
  const paidCourses = await prisma.course.findMany({
    where: { accessLevel: 'PAID' }
  });

  return <SubscribeClientPage initialPlans={plans as any} currentUser={activeUser as any} paidCourses={paidCourses} defaultCurrency={currency} />;
}
