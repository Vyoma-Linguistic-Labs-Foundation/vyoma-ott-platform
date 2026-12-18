import type { Metadata } from 'next';
import { headers } from 'next/headers';
import prisma from '@/lib/prisma';
import { getSessionIdentity } from '@/lib/auth';
import GiftClientPage from './GiftClientPage';
import { buildPageMetadata } from '@/lib/seo-schema';
import { DEFAULT_PUBLIC_PLANS, filterPublicGiftPlans } from '@/lib/public-plans';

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
  const [headersList, user, rawPlans] = await Promise.all([
    headers(),
    getSessionIdentity(),
    // 1. Fetch Authentic, Authoritative Dynamic Pricing from PostgreSQL (excluding internal/QA test plans)
    prisma.plan.findMany(),
  ]);
  const defaultCurrency = headersList.get('x-user-currency') || 'INR';
  const publicPlans = filterPublicGiftPlans(rawPlans);
  
  // 2. Establish Resilient Fallback Arrays Matching Main Platform
  const plans = publicPlans.length ? publicPlans : [...DEFAULT_PUBLIC_PLANS];

  const currentUser = user
    ? {
        id: user.id,
        name: user.name || '',
        email: user.email,
        country: user.country,
        state: user.state ?? null,
        stateCode: user.stateCode ?? null,
        city: user.city ?? null,
        address: user.address ?? null,
        zipCode: user.zipCode ?? null,
      }
    : undefined;

  // 3. Pass real dynamic plan payloads & optional logged-in identity so visitors can preview before signing in at checkout
  return <GiftClientPage initialPlans={plans as any} currentUser={currentUser} defaultCurrency={defaultCurrency} />;
}
