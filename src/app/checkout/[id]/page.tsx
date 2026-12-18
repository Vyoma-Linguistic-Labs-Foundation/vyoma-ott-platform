import RazorpayCheckoutButton from '@/app/components/RazorpayCheckoutButton';
import BillingAddressGate from '@/app/components/BillingAddressGate';
import { createRazorpayOrder } from '@/app/actions/razorpay';
import Link from 'next/link';
import prisma from '@/lib/prisma';
import { getCurrentUser } from '@/lib/auth';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { isCourseAdminRole } from '@/lib/course-visibility';
import { headers } from 'next/headers';
import { resolveGeoFromHeaders } from '@/lib/geo-region';
import { normalizeCountryCode } from '@/lib/forex';

// Rendered per request (as before): the root layout no longer forces dynamic rendering, and this
// page reads the database, which is not available at build time. Opt in to caching deliberately.
export const dynamic = 'force-dynamic';

export default async function CheckoutPage(props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const courseId = params.id;

  const user = await getCurrentUser();
  if (!user) {
    redirect(`/login?redirect=/checkout/${courseId}`);
  }

  const course = await prisma.course.findUnique({
    where: { id: courseId }
  });

  if (!course || (course.isPrivate && !isCourseAdminRole(user.role))) {
    redirect('/');
  }

  const hdrs = await headers();
  const geo = resolveGeoFromHeaders(hdrs);
  const profileCountry = normalizeCountryCode(user.country);
  const isAbroad = Boolean(
    profileCountry !== 'IN' ||
    user.stateCode === '96' ||
    geo.isAbroad
  );
  const amount = isAbroad ? (course.priceUSD || Math.ceil((course.price || 299) / 80)) : (course.price || 299);
  const currency: 'INR' | 'USD' = isAbroad ? 'USD' : 'INR';

  // 1. Pre-fetch real Razorpay Order with server-side course verification
  const orderResult = await createRazorpayOrder({ amount, currency, courseId });

  // 2. Server Action for Payment Validation
  async function handleCompletePurchase(responsePayload: any) {
    "use server";

    // Verify against the order the server created: same user, this course, full amount, paid.
    const { verifyOrderPayment, withPaymentLock } = await import('@/lib/payments');
    const paid = await verifyOrderPayment({
      orderId: responsePayload?.razorpay_order_id,
      paymentId: responsePayload?.razorpay_payment_id,
      signature: responsePayload?.razorpay_signature,
      kind: 'COURSE',
      userId: user!.id,
    });
    if (paid.notes.courseId !== course!.id) {
      throw new Error("This payment was made for a different course.");
    }

    // One payment unlocks one course, once (also safe against a double submit)
    const purchaseId = await withPaymentLock(paid.paymentId, async (tx) => {
      const used = await tx.purchase.findFirst({ where: { razorpayPaymentId: paid.paymentId } });
      if (used) return null;
      const owned = await tx.purchase.findFirst({ where: { userId: user!.id, courseId: course!.id, accessRevoked: false } });
      if (owned) return null;

      const { allocateNextInvoiceNumber } = await import('@/lib/invoice-sequence');
      const { buildInvoiceBillingSnapshot } = await import('@/lib/invoice');
      const { enrichUserLocationFromHeaders } = await import('@/lib/geo-enrichment');
      const { resolveTaxCountryLabel } = await import('@/lib/forex');
      const freshUser = (await tx.user.findUnique({ where: { id: user!.id } })) || user!;
      const enrichedUser = await enrichUserLocationFromHeaders(tx, freshUser, paid.currency);
      const invoiceNumber = await allocateNextInvoiceNumber(tx);
      const enrichedCountry = normalizeCountryCode(enrichedUser.country);
      const effectiveCountry =
        enrichedCountry !== 'IN'
          ? enrichedCountry
          : paid.currency === 'USD'
            ? (geo.isAbroad ? geo.country : 'INTL')
            : enrichedCountry;
      const billing = buildInvoiceBillingSnapshot({ ...enrichedUser, country: effectiveCountry });
      const listPrice =
        paid.currency === 'USD'
          ? (course!.priceUSD ?? paid.amount)
          : (course!.price ?? paid.amount);
      const basePrice = Math.max(listPrice, paid.amount);
      const discountAmount = Math.max(0, Number((basePrice - paid.amount).toFixed(2)));

      const newPurchase = await tx.purchase.create({
        data: {
          userId: user!.id,
          courseId: course!.id,
          amount: paid.amount,
          currency: paid.currency,
          exchangeRate: paid.exchangeRate,
          inrAmount: paid.inrAmount,
          taxCountry: resolveTaxCountryLabel(effectiveCountry),
          basePrice,
          discountAmount,
          invoiceNumber,
          hsnCode: '998439',
          razorpayOrderId: paid.orderId,
          razorpayPaymentId: paid.paymentId,
          paymentMethod: paid.paymentMethod,
          paymentStatus: 'PAID',
          gatewayFee: paid.gatewayFee,
          gatewayTax: paid.gatewayTax,
          billingAddress: billing.billingAddress,
          placeOfSupply: billing.placeOfSupply,
          stateCode: billing.stateCode,
          customerGstin: billing.customerGstin,
        }
      });
      await tx.user.update({
        where: { id: user!.id },
        data: { coins: { increment: 50 } }
      });
      return newPurchase.id;
    });

    if (purchaseId) {
      const { invalidateFinancialLedgerCache } = await import('@/lib/financial-ledger');
      invalidateFinancialLedgerCache();
      // 💬 WhatsApp order confirmation (payment verified above). Not awaited, so it never delays the redirect.
      const { queueOrderConfirmation } = await import('@/lib/whatsapp');
      queueOrderConfirmation(user!, course!.title, paid.paymentId, purchaseId);
    }

    revalidatePath(`/watch/${courseId}`);
    redirect(`/watch/${courseId}`);
  }

  return (
    <main className="responsive-checkout-main" style={{ minHeight: '100vh', background: '#050505', color: '#fff', fontFamily: 'system-ui, sans-serif', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '140px 40px 40px 40px' }}>
       
       <div className="responsive-split-even" style={{ maxWidth: '900px', width: '100%', display: 'grid', gridTemplateColumns: '1.2fr 1fr', gap: '40px', background: '#111', border: '1px solid #222', borderRadius: '24px', overflow: 'hidden', boxShadow: '0 20px 60px rgba(0,0,0,0.6)' }}>
          
          {/* INVOICE DECK */}
          <div className="responsive-checkout-left" style={{ padding: '40px', borderRight: '1px solid #222' }}>
             <Link href={`/watch/${courseId}`} style={{ textDecoration: 'none', color: '#777', fontSize: '0.85rem', fontWeight: 800 }}>← RETURN TO PREVIEW</Link>
             <h1 style={{ marginTop: '20px', fontSize: '2rem', fontWeight: 900 }}>🛒 Checkout & Unlock</h1>
             <p style={{ color: '#666', fontSize: '0.9rem' }}>Complete secure micro-transaction to bind this course to your profile permanently.</p>
             
             <div style={{ marginTop: '40px', background: '#000', borderRadius: '16px', padding: '25px', border: '1px solid #222' }}>
                <div style={{ display: 'flex', gap: '15px', flexWrap: 'wrap', alignItems: 'center' }}>
                   <img src={course.thumbnailUrl || '/assets/Ayodhyakanda.jpg'} alt={(course as any).imageAlt || course.title || 'Course cover'} style={{ width: '100px', height: '60px', borderRadius: '8px', objectFit: 'cover', flexShrink: 0 }} />
                   <div style={{ minWidth: 0, flex: '1 1 160px' }}>
                      <div style={{ fontSize: '1rem', fontWeight: 'bold' }}>{course.title}</div>
                      <div style={{ fontSize: '0.75rem', color: 'var(--primary)', marginTop: '4px', fontWeight: 'bold' }}>INDIVIDUAL LIFETIME ACCESS</div>
                   </div>
                </div>
                
                <div style={{ height: '1px', background: '#222', margin: '25px 0' }}></div>
                
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '10px' }}>
                   <span style={{ color: '#777' }}>Course Listing Value</span>
                   <span>{isAbroad ? '$' : '₹'}{isAbroad ? amount : (amount / 1.18).toFixed(2)}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '10px' }}>
                   <span style={{ color: '#777' }}>{isAbroad ? 'Export GST (0%)' : 'Integrated GST (18%)'}</span>
                   <span>{isAbroad ? '$0.00' : `₹${(amount - amount / 1.18).toFixed(2)}`}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 'bold', fontSize: '1.1rem', color: '#fff', marginTop: '15px' }}>
                   <span>Total Due</span>
                   <span style={{ color: 'var(--primary)' }}>{isAbroad ? '$' : '₹'}{amount}</span>
                </div>
             </div>

             {isAbroad && (
               <div style={{ marginTop: '15px', padding: '10px', background: 'rgba(70,211,105,0.1)', color: '#46d369', borderRadius: '6px', fontSize: '0.8rem' }}>
                 🔒 Profile locked to International Billing ({user.country}). Rupee (INR) bypass disabled.
               </div>
             )}

             <div style={{ marginTop: '30px', fontSize: '0.75rem', color: '#555', display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px 10px' }}>
                <span>🔒 SSL Encrypted</span>
                <span>•</span>
                <span>📄 Instant Invoice Generated</span>
                <span>•</span>
                <span>🚀 50 Vyoma Coins Awarded</span>
             </div>
          </div>

          {/* ACTION PANEL */}
          <div className="responsive-checkout-right" style={{ padding: '40px', background: 'linear-gradient(145deg, #151515, #0d0d0d)', display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
             <div style={{ background: '#000', padding: '20px', borderRadius: '12px', border: '1px solid #222', marginBottom: '30px' }}>
                <div style={{ color: '#777', fontSize: '0.7rem', fontWeight: 'bold', textTransform: 'uppercase' }}>Purchasing Profile</div>
                <div style={{ fontWeight: 'bold', marginTop: '5px', fontSize: '0.95rem' }}>{user.name || user.email}</div>
                <div style={{ fontSize: '0.8rem', color: '#555' }}>Email: {user.email} | Country: {user.country || 'IN'}</div>
             </div>

             {orderResult.success ? (
               <BillingAddressGate
                 currency={currency}
                 initialAddress={{ country: user.country, state: user.state, stateCode: user.stateCode, city: user.city }}
               >
                 <RazorpayCheckoutButton 
                   amount={amount}
                   currency={currency}
                   name="Vyoma Ott"
                   description={`Purchase: ${course.title}`}
                   orderId={orderResult.orderId}
                   publicKey={orderResult.publicKey as string}
                   analyticsItem={{ item_id: course.id, item_name: course.title, item_category: 'course', price: amount }}
                    prefill={{
                      name: user.name || '',
                      email: user.email,
                      contact: user.phone || ''
                    }}
                   onSuccess={handleCompletePurchase}
                   onError={async (err: any) => {
                     "use server";
                     console.error("Payment failed", err);
                   }}
                 />
               </BillingAddressGate>
             ) : (
               <div style={{ color: 'red', textAlign: 'center' }}>Failed to initialize payment gateway. Please try again.</div>
             )}
             
             <div style={{ textAlign: 'center', marginTop: '20px' }}>
                <Link href={`/watch/${courseId}`} style={{ color: '#555', fontSize: '0.8rem', textDecoration: 'underline' }}>Cancel transaction</Link>
             </div>
          </div>

       </div>
    </main>
  );
}
