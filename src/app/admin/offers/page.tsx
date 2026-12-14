import prisma from '@/lib/prisma';
import { requireStaff } from '@/lib/auth';
import OffersClient, { type OfferRow } from './OffersClient';

export const dynamic = 'force-dynamic';

/** Offers & coupons: discounts on new Gold/Platinum subscriptions (admins and finance). */
export default async function OffersPage() {
  await requireStaff('billing');

  let rows: OfferRow[] = [];
  let loadError = false;
  try {
    const [offers, redemptions] = await Promise.all([
      prisma.offer.findMany({ orderBy: { createdAt: 'desc' } }),
      prisma.offerRedemption.findMany({ select: { offerId: true, status: true, listPrice: true, discountedPrice: true, cycles: true } }),
    ]);
    rows = offers.map((o) => {
      const mine = redemptions.filter((r) => r.offerId === o.id);
      const redeemed = mine.filter((r) => r.status === 'REDEEMED');
      return {
        id: o.id,
        name: o.name,
        displayText: o.displayText,
        code: o.code,
        razorpayOfferId: o.razorpayOfferId,
        discountType: o.discountType,
        discountValue: o.discountValue,
        cycles: o.cycles,
        paymentMethod: o.paymentMethod,
        plans: o.plans,
        eligibility: o.eligibility,
        startsAt: o.startsAt ? o.startsAt.toISOString() : null,
        endsAt: o.endsAt ? o.endsAt.toISOString() : null,
        maxRedemptions: o.maxRedemptions,
        perUserLimit: o.perUserLimit,
        active: o.active,
        redeemed: redeemed.length,
        pending: mine.length - redeemed.length,
        discountGiven: Math.round(redeemed.reduce((sum, r) => sum + (r.listPrice - r.discountedPrice) * r.cycles, 0)),
      };
    });
  } catch (e) {
    console.error('Offers page load failed:', e);
    loadError = true;
  }

  return (
    <div>
      <div className="admin-header" style={{ marginBottom: 24 }}>
        <h1 style={{ fontSize: '2rem', fontWeight: 900 }}>Offers &amp; Coupons</h1>
        <p style={{ color: '#888', marginTop: 4, maxWidth: 900 }}>
          Discounts on new Gold and Platinum subscriptions paid in India (INR). The discount applies to the first few payments;
          after that auto-pay continues at the normal price. Not available on upgrades or USD payments.
        </p>
      </div>
      {loadError && <p style={{ color: '#f87171' }}>Could not load offers. Please refresh.</p>}
      <OffersClient offers={rows} nowMs={Date.now()} />
    </div>
  );
}
