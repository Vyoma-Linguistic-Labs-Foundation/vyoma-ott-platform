import { applyVerifiedSubscription } from '@/lib/subscription-activation';
import { NextResponse } from 'next/server';
import crypto from 'crypto';
import prisma from '@/lib/prisma';
import { sendPurchaseSuccess, sendCancelNotification, sendPaymentFailedNotification } from '@/lib/mail';
import { stoppedSubscriptionReason, cancelSubscriptionsAfterRefund, cancelReplacedSubscription, paidUntil, CHARGE_AFTER_REFUND_EVENT } from '@/lib/subscription-cancel';
import { RENEWAL_GRACE_DAYS } from '@/lib/subscription-cancel-rules';
import { syncContact, trackEvent } from '@/lib/mailmodo';
import { getRazorpayWebhookSecret } from '@/lib/razorpay';

export async function POST(req: Request) {
  try {
    const bodyText = await req.text();
    const signature = req.headers.get('x-razorpay-signature');

    if (!signature) {
      return NextResponse.json({ error: 'Missing signature' }, { status: 400 });
    }

    const secret = await getRazorpayWebhookSecret();

    if (!secret) {
      console.error('[Razorpay Webhook] Critical Error: Webhook Secret not configured.');
      return NextResponse.json({ error: 'Server misconfiguration' }, { status: 500 });
    }

    const expectedSignature = crypto.createHmac('sha256', secret).update(bodyText).digest('hex');

    // Timing-safe signature comparison to mitigate side-channel timing attacks
    const sigBuffer = Buffer.from(signature);
    const expBuffer = Buffer.from(expectedSignature);
    if (sigBuffer.length !== expBuffer.length || !crypto.timingSafeEqual(sigBuffer, expBuffer)) {
      console.warn('[Razorpay Webhook] Invalid signature detected.');
      return NextResponse.json({ error: 'Invalid signature' }, { status: 400 });
    }

    const event = JSON.parse(bodyText);
    const eventId = event.id || `${event.event}_${event.payload?.subscription?.entity?.id || event.payload?.payment?.entity?.id}_${event.created_at || Date.now()}`;

    // Webhook Idempotency: Ignore duplicate webhook deliveries from Razorpay retries
    const existingProcessed = await prisma.telemetryEvent.findFirst({
      where: {
        eventType: 'RAZORPAY_WEBHOOK_EVENT',
        sourceId: eventId
      }
    });

    if (existingProcessed) {
      console.log(`[Razorpay Webhook] Duplicate event ${eventId} ignored.`);
      return NextResponse.json({ success: true, duplicate: true });
    }

    const SUBSCRIPTION_PAID_EVENTS = ['subscription.authenticated', 'subscription.activated', 'subscription.charged'];

    if (SUBSCRIPTION_PAID_EVENTS.includes(event.event)) {
      const subscriptionEntity = event.payload?.subscription?.entity;
      const razorpaySubscriptionId = subscriptionEntity?.id;
      // Written by createRazorpaySubscription on the server: kind, userId, planName, interval, ...
      const notes: Record<string, string> = Object.fromEntries(
        Object.entries(subscriptionEntity?.notes || {}).map(([k, v]) => [k, String(v ?? '')])
      );
      const paymentEntity = event.payload?.payment?.entity;

      // A subscription the platform stopped (refunded, or replaced by an upgrade) must never grant a
      // plan again. If Razorpay still charged it (cancel failed or raced the renewal), flag it for finance.
      const stoppedBecause = await stoppedSubscriptionReason(razorpaySubscriptionId);
      if (stoppedBecause) {
        if (event.event === 'subscription.charged') {
          console.error(JSON.stringify({ level: 'error', event: 'refund_autopay', msg: `CHARGE on a ${stoppedBecause} subscription - refund this payment`, subscriptionId: razorpaySubscriptionId, paymentId: paymentEntity?.id ?? null, amount: paymentEntity?.amount ?? null }));
          await prisma.telemetryEvent.create({
            data: {
              eventType: CHARGE_AFTER_REFUND_EVENT,
              sourceId: razorpaySubscriptionId,
              userId: notes.userId || null,
              metadata: JSON.stringify({ subscriptionId: razorpaySubscriptionId, stoppedBecause, paymentId: paymentEntity?.id ?? null, amountSubunits: paymentEntity?.amount ?? null, currency: paymentEntity?.currency ?? null, at: new Date().toISOString() }),
            },
          }).catch(e => console.error('Charge-after-refund telemetry error:', e));
          // Try once more to stop further charges
          if (stoppedBecause === 'replaced') await cancelReplacedSubscription(razorpaySubscriptionId, { userId: notes.userId || '', newSubscriptionId: '-' });
          else await cancelSubscriptionsAfterRefund([razorpaySubscriptionId], { userId: notes.userId || null, creditNoteNumber: '-', reason: 'Charged after being refunded' });
        }
        await recordProcessed(eventId, event.event);
        return NextResponse.json({ success: true, ignored: `${stoppedBecause}_subscription` });
      }

      let user = razorpaySubscriptionId
        ? await prisma.user.findFirst({ where: { razorpaySubscriptionId } })
        : null;

      // First payment of a new subscription that the browser never activated (tab closed, network
      // error): grant it here from the notes. Same lock and "already bound?" check as
      // activateSubscription, so it is granted exactly once.
      if (!user && notes.kind === 'PLAN' && notes.userId && razorpaySubscriptionId) {
        const owner = await prisma.user.findUnique({ where: { id: notes.userId } });
        if (owner) {
          const firstCharge = Number(notes.firstChargeSubunits) || 0;
          const paidSubunits = typeof paymentEntity?.amount === 'number' ? paymentEntity.amount : firstCharge;
          const { normalizeRazorpayFeeAndTax } = await import('@/lib/reconciliation');
          const { resolvePurchaseForex } = await import('@/lib/forex');
          const feeInfo = normalizeRazorpayFeeAndTax(paymentEntity?.fee, paymentEntity?.tax);
          const paidCurrency = paymentEntity?.currency || notes.currency || 'INR';
          const paidMajor = paidSubunits / 100;
          const fx = await resolvePurchaseForex({
            currency: paidCurrency,
            majorAmount: paidMajor,
            baseAmountSubunits: typeof paymentEntity?.base_amount === 'number' ? paymentEntity.base_amount : null,
            baseCurrency: paymentEntity?.base_currency,
            country: owner.country,
          });
          await applyVerifiedSubscription({
            userId: owner.id,
            subscriptionId: razorpaySubscriptionId,
            paymentId: paymentEntity?.id || `${razorpaySubscriptionId}_first`,
            amount: paidMajor,
            currency: paidCurrency,
            exchangeRate: fx.exchangeRate,
            inrAmount: fx.inrAmount,
            fxSource: fx.fxSource,
            gatewayFee: feeInfo.commissionFee,
            gatewayTax: feeInfo.gstOnCommission,
            paymentMethod: typeof paymentEntity?.method === 'string' ? paymentEntity.method.toUpperCase() : null,
            notes,
          });
          console.log(`[Razorpay Webhook] ${event.event}: activated ${notes.planName} ${notes.interval} for user ${owner.id} from ${razorpaySubscriptionId}.`);
          await recordProcessed(eventId, event.event);
          return NextResponse.json({ success: true, activated: true });
        }
      }

      // Authentication / activation of a subscription that is already bound: nothing to extend.
      if (event.event !== 'subscription.charged') {
        await recordProcessed(eventId, event.event);
        return NextResponse.json({ success: true });
      }

      // Older subscriptions (created before notes carried userId): match by customer email
      if (!user) {
        const payloadEmail = event.payload?.payment?.entity?.email || subscriptionEntity?.customer_email;
        if (payloadEmail) {
          user = await prisma.user.findUnique({ where: { email: payloadEmail } });
          if (user && razorpaySubscriptionId) {
            await prisma.user.update({
              where: { id: user.id },
              data: { razorpaySubscriptionId }
            });
          }
        }
      }

      if (!user) {
        console.error(`[Razorpay Webhook] Auto-renew succeeded but user with subscription ID ${razorpaySubscriptionId} not found.`);
        return NextResponse.json({ success: true, warning: 'User not found' });
      }

      // Guard against double-extending the initial cycle when Razorpay sends subscription.charged
      // immediately after client activateSubscription() for the exact same newly authorized mandate.
      const recentActivation = await prisma.telemetryEvent.findFirst({
        where: {
          userId: user.id,
          eventType: 'PLAN_UPGRADE',
          createdAt: { gte: new Date(Date.now() - 15 * 60 * 1000) },
          metadata: { contains: razorpaySubscriptionId || '' },
        },
      });
      if (recentActivation) {
        console.log(`[Razorpay Webhook] Initial cycle already activated for ${razorpaySubscriptionId}; skipping duplicate extension.`);
        await prisma.telemetryEvent.create({
          data: {
            eventType: 'RAZORPAY_WEBHOOK_EVENT',
            sourceId: eventId,
            metadata: JSON.stringify({ event: event.event, skippedDuplicateInitial: true, processedAt: new Date().toISOString() })
          }
        }).catch(() => {});
        return NextResponse.json({ success: true, alreadyActivated: true });
      }

      // Calculate extended expiration date for recurring billing. Plan and interval come from the
      // subscription itself when known, so a renewal also restores a plan that lapsed to FREE
      // (getCurrentUser clears plan and interval once planExpiresAt has passed).
      const notedPlan = ['GOLD', 'PLATINUM'].includes(notes.planName) ? notes.planName : null;
      const notedInterval = ['MONTHLY', 'YEARLY'].includes(notes.interval) ? notes.interval : null;
      const renewedPlan = notedPlan || (user.plan !== 'FREE' ? user.plan : null);
      const interval = notedInterval || user.planInterval || 'MONTHLY';
      const daysToAdd = interval === 'YEARLY' ? 365 : 30;
      const now = new Date();
      let baseTime = now.getTime();
      if (user.planExpiresAt && new Date(user.planExpiresAt).getTime() > now.getTime()) {
        baseTime = new Date(user.planExpiresAt).getTime();
      }
      const newExpiry = new Date(baseTime + daysToAdd * 24 * 60 * 60 * 1000);

      // Dispatch auto-renewal confirmation values & persist renewal + monotonic invoice atomically
      const rawSubunits = typeof paymentEntity?.amount === 'number' ? paymentEntity.amount : 0;
      const chargeAmount = rawSubunits > 0 ? rawSubunits / 100 : (user.plan === 'PLATINUM' ? 490 : 390);
      const chargeCurrency = paymentEntity?.currency === 'USD' ? 'USD' : 'INR';
      const { allocateNextInvoiceNumber } = await import('@/lib/invoice-sequence');
      const { buildInvoiceBillingSnapshot } = await import('@/lib/invoice');
      const { resolvePurchaseForex } = await import('@/lib/forex');
      const billing = buildInvoiceBillingSnapshot(user);
      const fx = await resolvePurchaseForex({
        currency: chargeCurrency,
        majorAmount: chargeAmount,
        baseAmountSubunits: typeof paymentEntity?.base_amount === 'number' ? paymentEntity.base_amount : null,
        baseCurrency: paymentEntity?.base_currency,
        country: user.country,
        date: now,
      });

      const renewalEvent = await prisma.$transaction(async (tx) => {
        await tx.user.update({
          where: { id: user.id },
          data: {
            ...(renewedPlan ? { plan: renewedPlan } : {}),
            planInterval: interval,
            planStartedAt: now,
            planExpiresAt: newExpiry,
            coins: { increment: 200 }
          }
        });

        const invoiceNumber = await allocateNextInvoiceNumber(tx, now);
        const { normalizeRazorpayFeeAndTax } = await import('@/lib/reconciliation');
        const feeInfo = normalizeRazorpayFeeAndTax(paymentEntity?.fee, paymentEntity?.tax);

        return tx.telemetryEvent.create({
          data: {
            eventType: 'AUTO_RENEWAL',
            sourceId: renewedPlan || user.plan || 'MEMBER',
            userId: user.id,
            metadata: JSON.stringify({
              subscriptionId: razorpaySubscriptionId,
              email: user.email,
              plan: renewedPlan || user.plan,
              interval,
              paymentId: paymentEntity?.id,
              paymentMethod: typeof paymentEntity?.method === 'string' ? paymentEntity.method.toUpperCase() : null,
              paymentStatus: 'PAID',
              gatewayFee: feeInfo.commissionFee,
              gatewayTax: feeInfo.gstOnCommission,
              invoiceNumber,
              sacCode: '998439',
              country: fx.customerCountry,
              currency: chargeCurrency,
              exchangeRate: fx.exchangeRate,
              inrAmount: fx.inrAmount,
              fxSource: fx.fxSource,
              taxCountry: fx.taxCountry,
              startDate: now.toISOString(),
              endDate: newExpiry.toISOString(),
              nextRenewalDate: razorpaySubscriptionId?.startsWith('sub_') ? newExpiry.toISOString() : null,
              autoRenew: Boolean(razorpaySubscriptionId?.startsWith('sub_')),
              prorationCredit: 0,
              changeType: 'AUTO_RENEWAL',
              placeOfSupply: billing.placeOfSupply,
              stateCode: billing.stateCode,
              customerGstin: billing.customerGstin,
              billingAddress: billing.billingAddress,
              chargeDate: now.toISOString(),
              amount: chargeAmount,
              // Discounted renewal (offer for N payments): record the normal price and the discount
              basePriceGross: Math.max(chargeAmount, (Number(notes.listPriceSubunits) || 0) / 100),
              discountGross: Math.max(0, Number(((Number(notes.listPriceSubunits) || 0) / 100 - chargeAmount).toFixed(2))),
              ...(notes.offerId ? { offerId: notes.offerId, offerCode: notes.offerCode || null } : {}),
            })
          }
        });
      }).catch(e => {
        console.error("Renewal transaction error:", e);
        return null;
      });

      const { invalidateFinancialLedgerCache } = await import('@/lib/financial-ledger');
      invalidateFinancialLedgerCache();

      sendPurchaseSuccess(user.email, `${renewedPlan || user.plan || 'PREMIUM'} (Auto-Renewed)`, chargeAmount).catch(e => {});
      syncContact(user.id);
      trackEvent(user.email, 'subscription_renewed', { plan: renewedPlan || user.plan, amount: chargeAmount });

      // 💬 WhatsApp order confirmation for the charge. Not awaited: the webhook must finish (and write
      // its idempotency record) without waiting on WhatsApp, so Razorpay never retries because of it.
      const chargedPaymentId = event.payload?.payment?.entity?.id || `${razorpaySubscriptionId}_${event.created_at || Date.now()}`;
      const { queueOrderConfirmation, planLabel } = await import('@/lib/whatsapp');
      queueOrderConfirmation(
        user,
        planLabel(renewedPlan || user.plan || 'PREMIUM', interval),
        chargedPaymentId,
        renewalEvent ? `sub-${renewalEvent.id}` : `sub-${user.id}`
      );

      console.log(`[Razorpay Webhook] Successfully processed auto-renewal and extended expiry for ${user.email}`);
    } else if (event.event === 'subscription.cancelled' || event.event === 'subscription.halted') {
      const subscriptionEntity = event.payload?.subscription?.entity;
      const razorpaySubscriptionId = subscriptionEntity?.id;

      const user = await prisma.user.findFirst({
        where: { razorpaySubscriptionId }
      });

      if (user) {
        const halted = event.event === 'subscription.halted';
        // Cancelled (member stopped the mandate in their bank / UPI app, or Razorpay ended it):
        // they keep the plan until the end of the period they already paid for, just no renewal.
        // Halted (renewal payments kept failing): the plan ends now.
        const accessUntil = halted ? new Date() : paidUntil(user.planExpiresAt, subscriptionEntity?.current_end);
        const keepsPlan = !halted && accessUntil.getTime() > Date.now();

        await prisma.user.update({
          where: { id: user.id },
          data: keepsPlan
            ? { razorpaySubscriptionId: null, planExpiresAt: accessUntil }
            : { plan: 'FREE', planInterval: null, razorpaySubscriptionId: null, planExpiresAt: new Date() },
        });

        if (halted) sendPaymentFailedNotification(user.email, { final: true }).catch(() => {});
        else sendCancelNotification(user.email, keepsPlan ? accessUntil : null).catch(e => {});
        syncContact(user.id);
        trackEvent(user.email, 'subscription_cancelled', { plan: user.plan, reason: event.event });

        const cancelDate = new Date();
        await prisma.telemetryEvent.create({
          data: {
            eventType: 'SUBSCRIPTION_CANCELLED',
            sourceId: keepsPlan ? `${user.plan} (no renewal)` : `${user.plan} -> FREE`,
            userId: user.id,
            metadata: JSON.stringify({
              subscriptionId: razorpaySubscriptionId,
              email: user.email,
              previousPlan: user.plan,
              plan: keepsPlan ? user.plan : 'FREE',
              interval: user.planInterval,
              country: user.country || 'IN',
              amount: 0,
              prorationCredit: 0,
              startDate: user.planStartedAt ? new Date(user.planStartedAt).toISOString() : cancelDate.toISOString(),
              endDate: accessUntil.toISOString(),
              nextRenewalDate: null,
              autoRenew: false,
              changeType: halted ? 'HALTED' : 'CANCELLED',
              reason: subscriptionEntity?.cancel_reason || (halted ? 'Renewal payments failed' : 'Mandate cancelled'),
              timestamp: cancelDate.toISOString()
            })
          }
        }).catch(e => console.error("Telemetry error:", e));
      }
    } else if (event.event === 'payment.refunded' || event.event === 'refund.processed') {
      const paymentEntity = event.payload?.payment?.entity;
      const refundEntity = event.payload?.refund?.entity;
      const paymentId = paymentEntity?.id || refundEntity?.payment_id;
      const orderId = paymentEntity?.order_id;
      const email = paymentEntity?.email;

      const { processRefundAndIssueCreditNote } = await import('@/lib/refunds');
      const rawRefundSubunits =
        typeof refundEntity?.amount === 'number'
          ? refundEntity.amount
          : typeof paymentEntity?.amount_refunded === 'number'
            ? paymentEntity.amount_refunded
            : 0;
      const refundMajor = rawRefundSubunits > 0 ? rawRefundSubunits / 100 : null;
      const refundDate =
        typeof refundEntity?.created_at === 'number'
          ? new Date(refundEntity.created_at * 1000)
          : new Date();
      const reason =
        refundEntity?.notes?.reason ||
        refundEntity?.notes?.comment ||
        refundEntity?.speed_processed ||
        'Gateway Refund Processed';
      const acquirerRrn =
        refundEntity?.acquirer_data?.arn ||
        refundEntity?.acquirer_data?.rrn ||
        null;

      const creditNote = await processRefundAndIssueCreditNote({
        gatewayRefundId: refundEntity?.id || null,
        gatewayPaymentId: paymentId || null,
        gatewayOrderId: orderId || null,
        email: email || null,
        refundAmount: refundMajor,
        refundDate,
        reason,
        acquirerRrn,
        status: 'PROCESSED',
        // Only a full refund takes the plan/course away (and stops auto-pay). A partial refund made
        // in the Razorpay dashboard is a goodwill credit; same rule as the admin refund screen.
        revokeAccess: isFullRefund(paymentEntity),
      });

      console.log(
        `[Razorpay Webhook] Processed refund ${creditNote.gatewayRefundId} and issued Credit Note ${creditNote.creditNoteNumber} for order ${creditNote.originalOrderId}.`
      );
    } else if (event.event === 'payment.failed' || event.event === 'subscription.pending') {
      const paymentEntity = event.payload?.payment?.entity;
      const subscriptionId = paymentEntity?.subscription_id || event.payload?.subscription?.entity?.id;
      const errorDescription = paymentEntity?.error_description || paymentEntity?.error_reason || 'Recurring payment failure';

      const user = subscriptionId ? await prisma.user.findFirst({ where: { razorpaySubscriptionId: subscriptionId } }) : null;

      // Tell the member once per renewal (Razorpay retries and sends several failures)
      if (user && subscriptionId) {
        const recentFailure = await prisma.telemetryEvent.findFirst({
          where: { eventType: 'SUBSCRIPTION_PAYMENT_FAILED', sourceId: subscriptionId, createdAt: { gte: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000) } },
          select: { id: true },
        });
        if (!recentFailure) sendPaymentFailedNotification(user.email, { final: false, graceDays: RENEWAL_GRACE_DAYS }).catch(() => {});
      }

      await prisma.telemetryEvent.create({
        data: {
          eventType: 'SUBSCRIPTION_PAYMENT_FAILED',
          sourceId: subscriptionId || 'GATEWAY_ERROR',
          userId: user?.id,
          metadata: JSON.stringify({
            subscriptionId,
            email: user?.email || paymentEntity?.email,
            plan: user?.plan || 'UNKNOWN',
            country: user?.country || 'IN',
            error: errorDescription,
            amount: paymentEntity?.amount ? paymentEntity.amount / 100 : 0,
            timestamp: new Date().toISOString()
          })
        }
      }).catch(e => console.error("Telemetry error:", e));
    } else if (event.event === 'settlement.processed') {
      const settlementEntity = event.payload?.settlement?.entity;
      if (settlementEntity?.id) {
        const { upsertSettlementRecord } = await import('@/lib/settlements');
        const { getRazorpayClient } = await import('@/lib/razorpay');
        let reconItems: any[] = [];
        try {
          const tsSec = settlementEntity.processed_at || settlementEntity.created_at || Math.floor(Date.now() / 1000);
          const dt = new Date(tsSec * 1000);
          const client = await getRazorpayClient();
          const reconRes: any = await client.settlements.reports({
            year: dt.getFullYear(),
            month: dt.getMonth() + 1,
            count: 1000,
          });
          if (Array.isArray(reconRes?.items)) {
            reconItems = reconRes.items.filter((it: any) => it.settlement_id === settlementEntity.id);
          }
        } catch (err) {
          console.warn('[Razorpay Webhook] Settlement recon fetch skipped:', err);
        }

        await upsertSettlementRecord(settlementEntity, reconItems);
        console.log(`[Razorpay Webhook] Recorded settlement ${settlementEntity.id} (UTR: ${settlementEntity.utr || 'N/A'}) with ${reconItems.length} item(s).`);
      }
    }

    // Record webhook event to enforce idempotency across retries
    await recordProcessed(eventId, event.event);

    return NextResponse.json({ success: true });
  } catch (error: any) {
    console.error('[Razorpay Webhook] Internal Error:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}

/** Marks a webhook event as processed (idempotency across Razorpay retries). */
async function recordProcessed(eventId: string, eventName: string) {
  await prisma.telemetryEvent.create({
    data: {
      eventType: 'RAZORPAY_WEBHOOK_EVENT',
      sourceId: eventId,
      metadata: JSON.stringify({ event: eventName, processedAt: new Date().toISOString() })
    }
  }).catch(e => console.error("Webhook idempotency record error:", e));
}

/** Razorpay marks a payment fully refunded with refund_status "full" (or refunded >= amount). Unknown → full. */
function isFullRefund(payment: any): boolean {
  if (!payment) return true;
  if (payment.refund_status === 'partial') return false;
  if (payment.refund_status === 'full') return true;
  if (typeof payment.amount === 'number' && typeof payment.amount_refunded === 'number') {
    return payment.amount_refunded >= payment.amount;
  }
  return true;
}
