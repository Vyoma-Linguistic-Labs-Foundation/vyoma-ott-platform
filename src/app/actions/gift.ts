"use server";

import { computeVoucherGrant, voucherState, voucherDurationLabel } from '@/lib/voucher-grant';

import prisma from '@/lib/prisma';
import { getCurrentUser } from '@/lib/auth';
import { revalidatePath } from 'next/cache';
import { sendGiftVoucherEmail } from '@/lib/mail';
import crypto from 'crypto';

// Generates a cryptographically secure, random high-entropy alphanumeric code (Bug #62 fix)
function generateSecureCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = 'GIFT-VYOM-';
  for (let i = 0; i < 8; i++) {
    if (i === 4) code += '-';
    code += chars.charAt(crypto.randomInt(0, chars.length));
  }
  return code;
}

interface GiftParams {
  recipientName: string;
  recipientEmail: string;
  relationship: string;
  occasion?: string;
  personalMessage: string;
  planName: 'GOLD' | 'PLATINUM';
  months: number;
  quantity: number;
  amount?: number;
  currency?: string;
  cardTheme?: 'SWARNA' | 'UTSAV' | 'GURUKULA' | 'PADMA' | string;
  senderDisplayName?: string;
  paymentDetails?: {
    razorpay_order_id: string;
    razorpay_payment_id: string;
    razorpay_signature: string;
  };
}

/**
 * Server Action: Processes Bulk Gift Orders, Minting multiple Subscription Vouchers.
 * Strictly verifies cryptographic payment signature before minting any vouchers.
 */
export async function purchaseGiftVoucher(params: GiftParams) {
  const buyer = await getCurrentUser();
  if (!buyer) {
    throw new Error("AUTHENTICATION_REQUIRED: Please sign in to gift subscriptions.");
  }

  // Verify against the gift order the server created. Plan, months and quantity come from that
  // order (Razorpay notes), never from the browser.
  const pay = params.paymentDetails;
  const { verifyOrderPayment, withPaymentLock, PaymentVerificationError } = await import('@/lib/payments');
  let paid;
  try {
    paid = await verifyOrderPayment({
      orderId: pay?.razorpay_order_id,
      paymentId: pay?.razorpay_payment_id,
      signature: pay?.razorpay_signature,
      kind: 'GIFT',
      userId: buyer.id,
    });
  } catch (e: any) {
    if (e instanceof PaymentVerificationError) throw new Error(`PAYMENT_REJECTED: ${e.message}`);
    throw e;
  }
  const planName = paid.notes.giftPlanName as GiftParams['planName'];
  const months = Number(paid.notes.giftMonths);
  const quantity = Number(paid.notes.giftCount);
  if (!planName || !(months > 0) || !(quantity > 0)) {
    throw new Error("PAYMENT_REJECTED: The gift order is incomplete.");
  }

  const senderName = params.senderDisplayName?.trim() || buyer.name || buyer.email;
  const codes: string[] = [];
  const occasionText = params.occasion || 'Spiritual Wisdom';
  const theme = params.cardTheme || 'SWARNA';
  
  try {
    // 1. Mint the vouchers and record the gift once per paid order (safe against double submit)
    const mintedEventId = await withPaymentLock(paid.orderId, async (tx) => {
      const already = await tx.telemetryEvent.findFirst({
        where: { eventType: 'GIFT_PURCHASED', metadata: { contains: `"razorpayOrderId":"${paid.orderId}"` } }
      });
      if (already) return null;

      for (let i = 0; i < quantity; i++) {
        const uniqueCode = generateSecureCode();
        await tx.subscriptionVoucher.create({
          data: {
            code: uniqueCode,
            plan: planName,
            months,
            sponsoredBy: `Gift from ${senderName} to ${params.recipientName} (${params.relationship} • ${occasionText})`,
            isUsed: false
          }
        });
        codes.push(uniqueCode);
      }

      // 2. Telemetry for gift tracking, orders and invoices (amount = what was actually paid)
      // Its id is also the invoice id: /invoices/gift-<id>
      const { allocateNextInvoiceNumber } = await import('@/lib/invoice-sequence');
      const { buildInvoiceBillingSnapshot } = await import('@/lib/invoice');
      const { resolveTaxCountryLabel, normalizeCountryCode } = await import('@/lib/forex');
      // Place of Supply comes from the billing address the buyer confirmed at checkout (no IP guessing).
      const enrichedBuyer = (await tx.user.findUnique({ where: { id: buyer.id } })) || buyer;
      const now = new Date();
      const invoiceNumber = await allocateNextInvoiceNumber(tx, now);
      const rawCountry = normalizeCountryCode(enrichedBuyer.country);
      const customerCountry =
        rawCountry !== 'IN' ? rawCountry : paid.currency === 'USD' ? 'INTL' : 'IN';
      const billing = buildInvoiceBillingSnapshot({ ...enrichedBuyer, country: customerCountry });

      const giftEvent = await tx.telemetryEvent.create({
        data: {
          eventType: 'GIFT_PURCHASED',
          sourceId: `GIFT:${planName}:${months}M`,
          userId: buyer.id,
          metadata: JSON.stringify({
            senderName: senderName,
            senderEmail: buyer.email,
            senderId: buyer.id,
            recipientName: params.recipientName,
            recipientEmail: params.recipientEmail,
            relationship: params.relationship,
            occasion: occasionText,
            personalMessage: params.personalMessage,
            planName,
            months,
            quantity,
            codes: codes,
            invoiceNumber,
            sacCode: '998439',
            amount: paid.amount,
            basePriceGross: paid.amount,
            discountGross: 0,
            gatewayFee: paid.gatewayFee,
            gatewayTax: paid.gatewayTax,
            currency: paid.currency,
            exchangeRate: paid.exchangeRate,
            inrAmount: paid.inrAmount,
            fxSource: paid.fxSource,
            taxCountry: resolveTaxCountryLabel(customerCountry),
            country: customerCountry,
            city: enrichedBuyer.city || null,
            placeOfSupply: billing.placeOfSupply,
            stateCode: billing.stateCode,
            customerGstin: billing.customerGstin,
            billingAddress: billing.billingAddress,
            razorpayOrderId: paid.orderId,
            razorpayPaymentId: paid.paymentId,
            paymentMethod: paid.paymentMethod,
            paymentStatus: 'PAID',
            cardTheme: theme,
            timestamp: now.toISOString()
          })
        }
      });
      return giftEvent.id;
    });

    if (!mintedEventId) {
      return { success: false, error: "This payment has already been used to create gift codes. Check the recipient's email." };
    }
    const { invalidateFinancialLedgerCache } = await import('@/lib/financial-ledger');
    invalidateFinancialLedgerCache();

    // 3. Dispatch Dynamic Gift E-Card email automatically
    sendGiftVoucherEmail(
      params.recipientEmail,
      params.recipientName,
      senderName,
      params.relationship,
      planName,
      months,
      codes,
      params.personalMessage,
      theme
    ).catch(e => console.error("Gift email dispatch failed:", e));

    // 💬 WhatsApp order confirmation to the buyer (payment verified above). Not awaited.
    const { queueOrderConfirmation, planLabel } = await import('@/lib/whatsapp');
    const giftDuration = months > 0 ? `${months} month${months === 1 ? '' : 's'}` : '15 days';
    queueOrderConfirmation(
      buyer,
      `Gift: ${quantity} x ${planLabel(planName)} (${giftDuration})`,
      paid.paymentId,
      `gift-${mintedEventId}`
    );

    return {
      success: true,
      codes: codes,
      planName,
      recipientName: params.recipientName,
      months,
      quantity
    };

  } catch (e: any) {
    console.error("Bulk Gifting processing error:", e);
    return { success: false, error: e.message || "Transaction refused during code generation." };
  }
}

/**
 * Server Action: Redeem an active Subscription Voucher to elevate the current user's tier.
 */
export async function redeemVoucherCode(rawCode: string) {
  const user = await getCurrentUser();
  if (!user) {
    return { success: false, error: "Please log in or register to activate this gift." };
  }

  const cleanCode = rawCode.trim().toUpperCase();
  
  try {
    // 1. Audit the code and fetch current user state
    const voucher = await prisma.subscriptionVoucher.findUnique({
      where: { code: cleanCode }
    });

    if (!voucher) {
      return { success: false, error: "Invalid Activation Code. Please verify spelling." };
    }

    const state = voucherState(voucher);
    if (state === 'USED') {
      return { success: false, error: "This Activation Code has already been redeemed." };
    }
    if (state === 'EXPIRED') {
      return { success: false, error: "This Activation Code has expired." };
    }
    if (state === 'DISABLED') {
      return { success: false, error: "This Activation Code is no longer valid. Please contact support." };
    }

    const userInDb = await prisma.user.findUnique({ where: { id: user.id } });
    if (!userInDb) return { success: false, error: "User account not found." };

    // 2. Atomically burn the voucher (double-redeem safe); still unused, enabled and unexpired
    const now = new Date();
    const burned = await prisma.subscriptionVoucher.updateMany({
      where: { code: cleanCode, isUsed: false, disabled: false, OR: [{ expiresAt: null }, { expiresAt: { gt: now } }] },
      data: {
        isUsed: true,
        usedById: user.id
      }
    });

    if (burned.count === 0) {
      return { success: false, error: "This Activation Code has already been redeemed or is invalid." };
    }

    // 3. What the code gives this member (see src/lib/voucher-grant.ts for the rules)
    const yearly = await prisma.plan.findMany({ where: { interval: 'YEARLY' }, select: { name: true, priceINR: true } }).catch(() => []);
    const prices: Record<string, number> = Object.fromEntries(yearly.map(p => [p.name.toUpperCase(), p.priceINR]));
    const grant = computeVoucherGrant(
      { plan: userInDb.plan, planInterval: userInDb.planInterval, planStartedAt: userInDb.planStartedAt, planExpiresAt: userInDb.planExpiresAt },
      { plan: voucher.plan, months: voucher.months, days: voucher.days },
      prices,
      now,
    );
    const daysToAdd = grant.addedDays;
    const durationLabel = grant.durationLabel;

    await prisma.user.update({
      where: { id: user.id },
      data: {
        plan: grant.plan,
        planInterval: grant.planInterval as any,
        planStartedAt: grant.planStartedAt,
        planExpiresAt: grant.planExpiresAt
      }
    });

    // 4. Log Telemetry Event for Gift Redemption
    await prisma.telemetryEvent.create({
      data: {
        eventType: 'GIFT_REDEEMED',
        sourceId: `VOUCHER:${cleanCode}`,
        userId: user.id,
        metadata: JSON.stringify({
          code: cleanCode,
          redeemedByEmail: user.email,
          redeemedByName: user.name || "Subscriber",
          redeemedById: user.id,
          plan: voucher.plan,
          grantedPlan: grant.plan,
          addedDays: daysToAdd,
          months: voucher.months,
          sponsoredBy: voucher.sponsoredBy,
          timestamp: new Date().toISOString()
        })
      }
    }).catch(e => console.error("Gift redemption telemetry error:", e));

    revalidatePath('/profile');
    revalidatePath('/subscribe');
    return { 
      success: true, 
      plan: grant.plan,
      months: voucher.months,
      days: daysToAdd,
      durationLabel,
      note: grant.note,
      sponsoredBy: voucher.sponsoredBy,
      autoRenewActive: Boolean(userInDb.razorpaySubscriptionId?.startsWith('sub_')),
      planExpiresAt: grant.planExpiresAt.toISOString(),
    };

  } catch (e: any) {
    console.error("Voucher redemption failed:", e);
    return { success: false, error: e.message || "Systems level verification failure." };
  }
}

/**
 * Server Action: Inspects voucher claim details for interactive unboxing recipient page.
 */
export async function getVoucherClaimDetails(rawCode: string) {
  const cleanCode = (rawCode || '').trim().toUpperCase();
  const currentUser = await getCurrentUser();

  try {
    const voucher = await prisma.subscriptionVoucher.findUnique({
      where: { code: cleanCode }
    });

    if (!voucher) {
      return { success: false, error: "Invalid activation code. Please verify your link or code." };
    }
    const claimState = voucherState(voucher);
    if (claimState === 'EXPIRED') return { success: false, error: "This gift code has expired." };
    if (claimState === 'DISABLED') return { success: false, error: "This gift code is no longer valid. Please contact support." };

    // Try to find the telemetry purchase event that includes this voucher code
    let giftMeta: any = null;
    try {
      const event = await prisma.telemetryEvent.findFirst({
        where: {
          eventType: 'GIFT_PURCHASED',
          metadata: { contains: cleanCode }
        },
        orderBy: { createdAt: 'desc' }
      });
      if (event?.metadata) {
        giftMeta = JSON.parse(event.metadata);
      }
    } catch (e) {}

    // Fallback: parse from sponsoredBy if telemetry not found
    let senderName = giftMeta?.senderName || 'A generous well-wisher';
    let recipientName = giftMeta?.recipientName || 'Dear Learner';
    let relationship = giftMeta?.relationship || 'Loved One';
    let occasion = giftMeta?.occasion || 'Sacred Wisdom';
    let personalMessage = giftMeta?.personalMessage || 'Wishing you peace, enlightenment, and joyful Sanskrit learning on this auspicious path.';
    let cardTheme = giftMeta?.cardTheme || 'SWARNA';

    if (!giftMeta && voucher.sponsoredBy) {
      const match = voucher.sponsoredBy.match(/Gift from (.*?) to (.*?) \((.*?) • (.*?)\)/);
      if (match) {
        senderName = match[1];
        recipientName = match[2];
        relationship = match[3];
        occasion = match[4];
      }
    }

    return {
      success: true,
      code: voucher.code,
      plan: voucher.plan,
      months: voucher.months,
      durationLabel: voucherDurationLabel(voucher),
      isUsed: voucher.isUsed,
      usedById: voucher.usedById,
      createdAt: voucher.createdAt,
      senderName,
      recipientName,
      relationship,
      occasion,
      personalMessage,
      cardTheme,
      isLoggedIn: !!currentUser,
      currentUserEmail: currentUser?.email || null,
      currentUserName: currentUser?.name || null
    };
  } catch (err: any) {
    console.error("Failed to load voucher claim details:", err);
    return { success: false, error: "Failed to load gift details." };
  }
}
