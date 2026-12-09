import type { Metadata } from 'next';
import prisma from '@/lib/prisma';
import { getSessionIdentity } from '@/lib/auth';
import GiftClientPage from './GiftClientPage';
import { buildPageMetadata } from '@/lib/seo-schema';

// Rendered per request (as before): the root layout no longer forces dynamic rendering, and this
// page reads the database, which is not available at build time. Opt in to caching deliberately.
export const dynamic = 'force-dynamic';

export const metadata: Metadata = buildPageMetadata({
  title: 'Sacred Gifting Studio — Gift Sanskrit Subscriptions',
  description:
    'Gift a Gold or Platinum membership e-card for Digital Sanskrit streaming and Sanskrit From Home courses to loved ones worldwide.',
  path: '/gift',
  keywords: [
    'gift Sanskrit subscription',
    'Digital Sanskrit gift card',
    'Sanskrit From Home gift pass',
  ],
});

export default async function GiftPage() {
  const user = await getSessionIdentity();

  // 1. Fetch Authentic, Authoritative Dynamic Pricing from PostgreSQL
  const rawPlans = await prisma.plan.findMany();
  
  // 2. Establish Resilient Fallback Arrays Matching Main Platform
  const plans = rawPlans.length ? rawPlans : [
    { name: 'GOLD', interval: 'MONTHLY', priceINR: 39, priceUSD: 3 },
    { name: 'GOLD', interval: 'YEARLY', priceINR: 390, priceUSD: 25 },
    { name: 'PLATINUM', interval: 'MONTHLY', priceINR: 49, priceUSD: 5 },
    { name: 'PLATINUM', interval: 'YEARLY', priceINR: 490, priceUSD: 50 },
  ];

  const currentUser = user
    ? {
        id: user.id,
        name: user.name || '',
        email: user.email,
      }
    : undefined;

  // 3. Pass real dynamic plan payloads & optional logged-in identity so visitors can preview before signing in at checkout
  return <GiftClientPage initialPlans={plans as any} currentUser={currentUser} />;
}
