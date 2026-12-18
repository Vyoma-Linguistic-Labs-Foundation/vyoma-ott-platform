"use client";

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { ShieldCheck, CheckCircle2, AlertTriangle, X, CreditCard, RefreshCw, Globe, MapPin, ArrowLeft, Key, Share2, Check, Unlock, Crown, Gem } from 'lucide-react';
import { TIER_ICON } from '@/lib/tier-badge';
import { createRazorpaySubscription } from '@/app/actions/razorpay';
import { activateSubscription, getActivePlans } from '@/app/actions/plans';
import { redeemVoucherCode } from '@/app/actions/gift';
import RazorpayCheckoutButton from '@/app/components/RazorpayCheckoutButton';
import { computePlanProration, type ProrationResult, type UpgradePricingMode } from '@/lib/proration';
import { showVyomaAlert } from '@/lib/app-dialog';
import { detectClientGeo } from '@/lib/geo-client';
import BillingAddressGate from '@/app/components/BillingAddressGate';

export interface FindMyPlanUserData {
  isLoggedIn: boolean;
  user: {
    id: string;
    name: string | null;
    email: string;
    plan: string;
    planInterval: string;
    planStartedAt: string | null;
    planExpiresAt: string | null;
    createdAt?: string | null;
    daysRemaining: number | null;
    coins: number;
    country?: string | null;
    state?: string | null;
    stateCode?: string | null;
    city?: string | null;
  } | null;
}

interface FindMyPlanViewProps {
  variant?: 'page' | 'modal';
  onClose?: () => void;
  userPlanData: FindMyPlanUserData | null;
  initialPlans?: any[];
  initialIsAbroad?: boolean;
  initialShowGift?: boolean;
  initialGiftCode?: string;
}

interface FindMyPlanModalProps {
  isOpen: boolean;
  onClose: () => void;
  userPlanData: FindMyPlanUserData | null;
}

async function requestBrowserLocationForCheckout(): Promise<{ country?: string; state?: string; city?: string } | null> {
  if (typeof window === 'undefined' || !('geolocation' in navigator)) return null;
  try {
    const pos = await new Promise<GeolocationPosition>((resolve, reject) => {
      navigator.geolocation.getCurrentPosition(resolve, reject, {
        enableHighAccuracy: false,
        timeout: 3500,
        maximumAge: 300000,
      });
    });
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3000);
    const res = await fetch(
      `https://nominatim.openstreetmap.org/reverse?format=json&lat=${pos.coords.latitude}&lon=${pos.coords.longitude}&zoom=10`,
      { signal: controller.signal, headers: { Accept: 'application/json' } }
    );
    clearTimeout(timer);
    if (!res.ok) return null;
    const data = await res.json();
    const addr = data?.address || {};
    const country = addr.country_code ? String(addr.country_code).toUpperCase() : undefined;
    const state = addr.state || addr.region || undefined;
    const city = addr.city || addr.town || addr.village || addr.state_district || undefined;
    return country || state || city ? { country, state, city } : null;
  } catch {
    return null;
  }
}

export function FindMyPlanView({
  variant = 'page',
  onClose,
  userPlanData,
  initialPlans,
  initialIsAbroad = false,
  initialShowGift = false,
  initialGiftCode = '',
}: FindMyPlanViewProps) {
  const isPage = variant === 'page';
  const [isAbroad, setIsAbroad] = useState(initialIsAbroad);
  const [detectedAbroad, setDetectedAbroad] = useState(
    initialIsAbroad || Boolean(userPlanData?.user?.country && userPlanData.user.country !== 'IN')
  );
  const [isInitializing, setIsInitializing] = useState(false);
  const [pricingMode, setPricingMode] = useState<UpgradePricingMode>('PRORATED');
  const [fetchedAuthData, setFetchedAuthData] = useState<FindMyPlanUserData | null>(null);
  const [checkoutData, setCheckoutData] = useState<{
    planName: 'GOLD' | 'PLATINUM';
    interval: 'MONTHLY' | 'YEARLY';
    currency: 'INR' | 'USD';
    amount: number;
    isUpgrade: boolean;
    proration: ProrationResult;
    pricingMode: UpgradePricingMode;
    subData: any;
  } | null>(null);

  // 🔑 Gift Code / Voucher Redemption State
  const [showGiftInput, setShowGiftInput] = useState(Boolean(initialShowGift || initialGiftCode));
  const [giftCode, setGiftCode] = useState(initialGiftCode);
  const [giftLoading, setGiftLoading] = useState(false);
  const [giftStatus, setGiftStatus] = useState<{ type: 'idle' | 'success' | 'error'; message?: string; meta?: any }>({ type: 'idle' });
  const [activePlans, setActivePlans] = useState<any[]>(initialPlans || []);
  const [copiedShareLink, setCopiedShareLink] = useState(false);

  const effectiveUserData = userPlanData || fetchedAuthData;
  const [checkoutGeoHint, setCheckoutGeoHint] = useState<{ country?: string; state?: string; city?: string } | null>(null);
  const user = effectiveUserData?.user;
  const isLoggedIn = effectiveUserData?.isLoggedIn;

  useEffect(() => {
    if (!initialPlans || initialPlans.length === 0) {
      getActivePlans().then(setActivePlans).catch(() => {});
    }
    if (!userPlanData) {
      fetch('/api/auth/status')
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          if (data) setFetchedAuthData(data);
        })
        .catch(() => {});
    }
  }, [initialPlans, userPlanData]);

  useEffect(() => {
    if (user?.country && user.country !== 'IN') {
      setDetectedAbroad(true);
      setIsAbroad(true);
      return;
    }

    let cancelled = false;
    detectClientGeo().then((geo) => {
      if (!cancelled) {
        setDetectedAbroad(geo.isAbroad);
        setIsAbroad(geo.isAbroad);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [user]);

  const handleSharePage = async () => {
    const shareUrl =
      typeof window !== 'undefined'
        ? `${window.location.origin}/find-my-plan`
        : 'https://digitalsanskrit.com/find-my-plan';
    try {
      if (typeof navigator !== 'undefined' && navigator.share) {
        await navigator.share({
          title: 'Vyoma Digital Sanskrit — Find My Plan & Pricing',
          text: 'Compare Free, Gold, and Platinum Digital Sanskrit memberships:',
          url: shareUrl,
        });
        return;
      }
    } catch {
      // User dismissed native share sheet or browser blocked it; fall back to clipboard copy
    }
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedShareLink(true);
      setTimeout(() => setCopiedShareLink(false), 2500);
    } catch {}
  };

  const getPlanPrice = (pName: string, pInterval: string) => {
    const match = activePlans.find(p => p.name === pName && p.interval === pInterval);
    if (match) {
      return isAbroad ? match.priceUSD : match.priceINR;
    }
    if (pName === 'GOLD') {
      return isAbroad ? (pInterval === 'MONTHLY' ? 3 : 25) : (pInterval === 'MONTHLY' ? 39 : 390);
    }
    return isAbroad ? (pInterval === 'MONTHLY' ? 5 : 50) : (pInterval === 'MONTHLY' ? 49 : 490);
  };

  const getPlanDisplayPrice = (pName: string, pInterval: string) => {
    const p = getPlanPrice(pName, pInterval);
    return isAbroad ? `$${p}` : `₹${p}`;
  };

  const getUpgradeProration = (
    pName: 'GOLD' | 'PLATINUM',
    pInterval: 'MONTHLY' | 'YEARLY',
    currencyOverride?: 'INR' | 'USD',
    modeOverride?: UpgradePricingMode
  ): ProrationResult => {
    const cur: 'INR' | 'USD' = currencyOverride || (isAbroad ? 'USD' : 'INR');
    return computePlanProration({
      user,
      targetPlanName: pName,
      targetInterval: pInterval,
      plans: activePlans,
      currency: cur,
      pricingMode: modeOverride || pricingMode,
    });
  };

  const currentPlan = (user?.plan || 'FREE').toUpperCase();
  const currentInterval = (user?.planInterval || 'YEARLY').toUpperCase();
  const daysRemaining = user?.daysRemaining ?? null;
  const isExpiringSoon = daysRemaining !== null && daysRemaining <= 14;

  const formatExpiryDate = (isoString: string | null) => {
    if (!isoString) return 'N/A';
    try {
      return new Date(isoString).toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric'
      });
    } catch {
      return isoString;
    }
  };

  const handleCheckout = async (
    planName: 'GOLD' | 'PLATINUM',
    interval: 'MONTHLY' | 'YEARLY',
    overrideAbroad?: boolean,
    modeOverride?: UpgradePricingMode
  ) => {
    if (!isLoggedIn || !user) {
      const returnUrl = typeof window !== 'undefined' ? window.location.pathname + window.location.search : '/subscribe';
      window.location.href = `/login?callbackUrl=${encodeURIComponent(returnUrl)}`;
      return;
    }

    const useAbroad = overrideAbroad !== undefined ? overrideAbroad : isAbroad;
    const currency: 'INR' | 'USD' = useAbroad ? 'USD' : 'INR';
    const selectedMode = modeOverride || pricingMode;

    setIsInitializing(true);
    const browserGeo = await requestBrowserLocationForCheckout();
    if (browserGeo) setCheckoutGeoHint(browserGeo);
    const proration = getUpgradeProration(planName, interval, currency, selectedMode);
    const amount = proration.isUpgrade ? proration.effectiveDue : getPlanPrice(planName, interval);
    const totalCount = interval === 'MONTHLY' ? 120 : 10;

    try {
      // ALL plans AND prorated upgrades create a true recurring Razorpay AutoPay subscription (`sub_...`).
      // For upgrades, `addons` charges only the prorated difference today and `start_at` schedules next cycle renewal.
      const res = await createRazorpaySubscription({
        name: `Vyoma ${planName} Tier`,
        description: proration.isUpgrade
          ? `Prorated upgrade from ${proration.currentPlan} (${interval} auto-renewal)`
          : `Auto-renewing ${interval} mandate`,
        amount: amount,
        currency: currency,
        interval: interval.toLowerCase(),
        totalCount: totalCount,
        planName: planName,
        upgradeMode: selectedMode,
      });

      if (res.success) {
        const verifiedAmount = typeof res.amount === 'number' ? res.amount : amount;
        setCheckoutData({
          planName,
          interval,
          currency,
          amount: verifiedAmount,
          isUpgrade: proration.isUpgrade,
          proration,
          pricingMode: selectedMode,
          subData: res
        });
      } else {
        showVyomaAlert({
          title: 'Payment Initialization Failed',
          message: res.error || 'Unable to initialize secure session. Please try again.',
          variant: 'error',
        });
      }
    } catch (e: any) {
      showVyomaAlert({
        title: 'Subscription Error',
        message: e.message || 'Subscription initialization failed.',
        variant: 'error',
      });
    } finally {
      setIsInitializing(false);
    }
  };

  const handleSuccess = async (response: any) => {
    if (!checkoutData || !user) return;
    // The server reads plan, interval and amount from the verified subscription itself
    const res = await activateSubscription({
      razorpay_subscription_id: response.razorpay_subscription_id || checkoutData.subData?.subscriptionId,
      razorpay_payment_id: response.razorpay_payment_id,
      razorpay_signature: response.razorpay_signature,
    });
    if (!res?.success) {
      showVyomaAlert({
        title: 'Activation Pending',
        message:
          `Your payment was received but the plan could not be activated yet: ${res?.error || 'unknown error'}. ` +
          'It will be activated automatically within a few minutes; if not, please contact support with your payment id ' +
          `${response.razorpay_payment_id || ''}.`,
        variant: 'warning',
      });
    }
    setCheckoutData(null);
    window.location.reload();
  };

  const handleRedeemGift = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!giftCode.trim()) return;

    setGiftLoading(true);
    setGiftStatus({ type: 'idle' });

    try {
      const res = await redeemVoucherCode(giftCode);
      if (res.success) {
        setGiftStatus({ type: 'success', meta: res });
        setGiftCode('');
        setTimeout(() => {
          window.location.reload();
        }, 1500);
      } else {
        setGiftStatus({ type: 'error', message: res.error || "Failed to activate voucher." });
      }
    } catch (err: any) {
      setGiftStatus({ type: 'error', message: "Connection error. Make sure you are logged in." });
    } finally {
      setGiftLoading(false);
    }
  };

  const cardBody = (
      <div
        onClick={(e) => {
          if (!isPage) e.stopPropagation();
        }}
        style={{
          position: 'relative',
          width: '100%',
          maxWidth: '1020px',
          background: 'linear-gradient(135deg, #0e1424 0%, #050811 100%)',
          borderRadius: '24px',
          border: '1px solid rgba(255, 255, 255, 0.1)',
          boxShadow: '0 30px 80px rgba(0, 0, 0, 0.8), 0 0 40px rgba(242, 100, 34, 0.15)',
          padding: isPage ? 'clamp(24px, 4vw, 40px)' : '40px 36px 36px 36px',
          color: '#fff',
          margin: '0 auto'
        }}
      >
        {/* Header */}
        <div style={{ textAlign: 'center', marginBottom: '24px' }}>
          <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '10px', flexWrap: 'wrap', marginBottom: '12px' }}>
            <span style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '6px 14px',
              borderRadius: '20px',
              background: 'rgba(242, 100, 34, 0.15)',
              border: '1px solid rgba(242, 100, 34, 0.3)',
              color: 'var(--primary)',
              fontSize: '0.75rem',
              fontWeight: 800,
              letterSpacing: '1.5px',
              textTransform: 'uppercase',
            }}>
              <ShieldCheck size={14} /> FIND MY PLAN &amp; DIRECT CHECKOUT
            </span>
            <button
              type="button"
              onClick={handleSharePage}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                padding: '6px 14px',
                borderRadius: '20px',
                background: copiedShareLink ? 'rgba(70, 211, 105, 0.16)' : 'rgba(255, 255, 255, 0.06)',
                border: copiedShareLink ? '1px solid rgba(70, 211, 105, 0.45)' : '1px solid rgba(255, 255, 255, 0.16)',
                color: copiedShareLink ? '#46d369' : '#e2e8f0',
                fontSize: '0.76rem',
                fontWeight: 700,
                cursor: 'pointer',
              }}
              title="Copy shareable link to Find My Plan & Pricing"
            >
              {copiedShareLink ? <Check size={14} /> : <Share2 size={14} />}
              <span>{copiedShareLink ? 'Link Copied!' : 'Share Page'}</span>
            </button>
          </div>
          <h1 style={{ fontSize: 'clamp(1.7rem, 3.5vw, 2.3rem)', fontWeight: 950, letterSpacing: '-0.8px', margin: 0, paddingTop: '6px' }}>
            Your Plan &amp; Pricing
          </h1>
          <p style={{ color: '#aaa', fontSize: '1rem', marginTop: '8px', margin: '8px 0 0' }}>
            Both Monthly &amp; Yearly options displayed together on each plan.
          </p>
        </div>

        {/* ACTIVE PLAN TELEMETRY BAR */}
        {isLoggedIn && user ? (
          <div style={{
            background: isExpiringSoon
              ? 'linear-gradient(135deg, rgba(201, 146, 42, 0.18) 0%, rgba(239, 68, 68, 0.18) 100%)'
              : 'linear-gradient(135deg, rgba(242, 100, 34, 0.12) 0%, rgba(16, 185, 129, 0.12) 100%)',
            border: `1px solid ${isExpiringSoon ? 'rgba(201, 146, 42, 0.4)' : 'rgba(242, 100, 34, 0.3)'}`,
            borderRadius: '16px',
            padding: '20px 24px',
            marginBottom: '20px',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '16px'
          }}>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <span style={{
                  padding: '4px 10px',
                  borderRadius: '12px',
                  background: currentPlan === 'PLATINUM' ? '#e5e4e2' : currentPlan === 'GOLD' ? '#c9922a' : 'rgba(255,255,255,0.1)',
                  color: (currentPlan === 'PLATINUM' || currentPlan === 'GOLD') ? '#000' : '#fff',
                  fontSize: '0.75rem',
                  fontWeight: 900
                }}>
                  {currentPlan === 'FREE' ? 'FREE TIER' : `${currentPlan} ACTIVE`}
                </span>
                <span style={{ color: '#fff', fontWeight: 800, fontSize: '1.1rem' }}>
                  {user.email}
                </span>
              </div>

              {currentPlan !== 'FREE' && user.planExpiresAt && (
                <div style={{ display: 'flex', gap: '15px', marginTop: '8px', fontSize: '0.85rem', color: '#ccc' }}>
                  <span>Expires on: <strong>{formatExpiryDate(user.planExpiresAt)}</strong></span>
                  {daysRemaining !== null && (
                    <span style={{ color: isExpiringSoon ? '#f87171' : '#46d369', fontWeight: 800 }}>
                      ({daysRemaining} Days Remaining)
                    </span>
                  )}
                </div>
              )}
            </div>

            {/* EXPIRING SOON RENEW PROMPT */}
            {isExpiringSoon ? (
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <span style={{ color: '#c9922a', fontSize: '0.85rem', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <AlertTriangle size={16} /> Expiring Soon!
                </span>
                <button
                  onClick={() => {
                    const matchingPlans = activePlans.filter(
                      (p: any) => p.name?.toUpperCase() === currentPlan.toUpperCase()
                    );
                    const userInterval = (user?.planInterval || 'YEARLY').toUpperCase();
                    const preferred =
                      matchingPlans.find((p: any) => p.interval?.toUpperCase() === userInterval) ||
                      matchingPlans[0];
                    const targetInterval = preferred?.interval?.toUpperCase() === 'MONTHLY' ? 'MONTHLY' : 'YEARLY';
                    handleCheckout(currentPlan as any, targetInterval);
                  }}
                  disabled={isInitializing}
                  className="btn btn-primary"
                  style={{ padding: '8px 18px', fontSize: '0.85rem', fontWeight: 800, borderRadius: '12px', border: 'none', cursor: 'pointer' }}
                >
                  <RefreshCw size={14} style={{ marginRight: '4px' }} /> Renew Plan Now
                </button>
              </div>
            ) : currentPlan !== 'FREE' ? (
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: '#46d369', fontSize: '0.85rem', fontWeight: 700 }}>
                <CheckCircle2 size={18} />
                <span>Subscription Active &amp; Synced</span>
              </div>
            ) : (
              <div style={{ fontSize: '0.85rem', color: '#aaa' }}>
                Upgrade below to unlock full OTT access.
              </div>
            )}
          </div>
        ) : (
          <div style={{
            background: 'rgba(255, 255, 255, 0.03)',
            border: '1px solid rgba(255, 255, 255, 0.08)',
            borderRadius: '16px',
            padding: '16px 20px',
            marginBottom: '20px',
            textAlign: 'center',
            fontSize: '0.9rem',
            color: '#aaa'
          }}>
            🔐 <Link href="/login?callbackUrl=%2Ffind-my-plan" onClick={onClose} style={{ color: 'var(--primary)', fontWeight: 'bold', textDecoration: 'underline' }}>Sign In</Link> to view active plan &amp; Pricing subscriptions.
          </div>
        )}

        {/* 🔑 HAVE A GIFT CODE / VOUCHER REDEMPTION BOX */}
        <div id="redeem-voucher" style={{
          background: 'rgba(242, 100, 34, 0.07)',
          border: '1px solid rgba(242, 100, 34, 0.3)',
          borderRadius: '16px',
          padding: '16px 20px',
          marginBottom: '24px'
        }}>
          <div 
            onClick={() => setShowGiftInput(!showGiftInput)}
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              cursor: 'pointer',
              userSelect: 'none'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', fontSize: '0.95rem', fontWeight: 800, color: '#fff' }}>
              <Key size={18} color="#ff8c53" />
              <span>🔑 Have a Gift Code?</span>
              <span style={{ fontSize: '0.75rem', color: '#ff8c53', background: 'rgba(242,100,34,0.15)', border: '1px solid rgba(242,100,34,0.3)', padding: '2px 8px', borderRadius: '10px', fontWeight: 800 }}>
                Redeem Voucher
              </span>
            </div>
            <span style={{ fontSize: '0.85rem', color: '#ff8c53', fontWeight: 800 }}>
              {showGiftInput ? '▲ Hide' : '▼ Activate Key Now'}
            </span>
          </div>

          {showGiftInput && (
            <form onSubmit={handleRedeemGift} style={{ marginTop: '16px' }}>
              <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
                <input
                  type="text"
                  required
                  value={giftCode}
                  onChange={(e) => setGiftCode(e.target.value)}
                  placeholder="e.g. GIFT-VYOM-ABCD-1234"
                  style={{
                    flex: 1,
                    minWidth: '220px',
                    background: '#050a14',
                    border: '1px solid rgba(255,255,255,0.2)',
                    borderRadius: '10px',
                    padding: '12px 16px',
                    color: '#fff',
                    fontSize: '0.95rem',
                    fontWeight: 900,
                    letterSpacing: '1.5px',
                    textTransform: 'uppercase',
                    outline: 'none'
                  }}
                />
                <button
                  type="submit"
                  disabled={giftLoading}
                  style={{
                    padding: '12px 22px',
                    borderRadius: '10px',
                    border: 'none',
                    background: 'linear-gradient(135deg, #f26422 0%, #ff8c53 100%)',
                    color: '#fff',
                    fontWeight: 900,
                    fontSize: '0.9rem',
                    cursor: giftLoading ? 'wait' : 'pointer',
                    boxShadow: '0 4px 15px rgba(242,100,34,0.3)'
                  }}
                >
                  {giftLoading ? 'VALIDATING...' : 'UNLOCK MEMBERSHIP 🔓'}
                </button>
              </div>

              {giftStatus.type === 'error' && (
                <div style={{ marginTop: '12px', color: '#f87171', fontSize: '0.85rem', fontWeight: 800, background: 'rgba(239, 68, 68, 0.1)', border: '1px solid rgba(239, 68, 68, 0.3)', padding: '10px 14px', borderRadius: '8px' }}>
                  🚨 {giftStatus.message}
                </div>
              )}

              {giftStatus.type === 'success' && (
                <div style={{ marginTop: '12px', color: '#46d369', fontSize: '0.9rem', fontWeight: 900, background: 'rgba(70, 211, 105, 0.1)', border: '1px solid rgba(70, 211, 105, 0.3)', padding: '10px 14px', borderRadius: '8px' }}>
                  🎉 Voucher Activated! Unlocked {giftStatus.meta?.durationLabel || (giftStatus.meta?.months ? `${giftStatus.meta?.months} Months` : '15 Days')} {giftStatus.meta?.plan} Access!{giftStatus.meta?.note ? ` ${giftStatus.meta.note}` : ''} Reloading...
                </div>
              )}
            </form>
          )}
        </div>

        {/* INTERACTIVE CHECKOUT OVERLAY (INSIDE POPUP ONLY - NO EXTRA PAGE) */}
        {checkoutData ? (
          <div style={{
            background: 'rgba(10, 18, 32, 0.95)',
            border: '1px solid rgba(242, 100, 34, 0.3)',
            borderRadius: '20px',
            padding: '28px',
            marginBottom: '28px',
            boxShadow: '0 20px 40px rgba(0,0,0,0.5)',
            animation: 'fadeIn 0.3s ease'
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
              <button
                onClick={() => setCheckoutData(null)}
                style={{
                  background: 'rgba(255,255,255,0.06)',
                  border: 'none',
                  color: '#fff',
                  borderRadius: '12px',
                  padding: '6px 14px',
                  fontSize: '0.85rem',
                  fontWeight: 700,
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  cursor: 'pointer'
                }}
              >
                <ArrowLeft size={16} /> Back to Plans
              </button>
              <span style={{ fontSize: '0.8rem', color: '#ff8c53', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '1px' }}>
                SECURE DIRECT CHECKOUT
              </span>
            </div>

            <div style={{ textAlign: 'center', marginBottom: '20px' }}>
              <h3 style={{ fontSize: '1.6rem', fontWeight: 900, margin: '0 0 6px 0' }}>
                {checkoutData.isUpgrade
                  ? `Confirm Prorated Upgrade to ${checkoutData.planName}`
                  : `Confirm ${checkoutData.planName} Membership Mandate`}
              </h3>
              <p style={{ color: '#aaa', fontSize: '0.9rem', margin: 0 }}>
                {checkoutData.currency === 'INR' ? '🇮🇳 Local Domestic' : '🌍 International Abroad'} ({checkoutData.interval} Billing)
              </p>
              <div style={{ fontSize: '2.5rem', fontWeight: 950, color: '#fff', margin: '14px 0 6px 0' }}>
                {checkoutData.currency === 'INR' ? '₹' : '$'}{checkoutData.amount}
              </div>
              {checkoutData.isUpgrade && (
                <div style={{ fontSize: '0.8rem', color: '#46d369', fontWeight: 700 }}>
                  ✓ Prorated upgrade difference only (Unused credit: {checkoutData.currency === 'INR' ? '₹' : '$'}{checkoutData.proration.unusedCredit} applied across {checkoutData.proration.remainingDays} remaining days)
                </div>
              )}
            </div>

            {checkoutData.isUpgrade && (
              <div style={{
                background: 'rgba(255,255,255,0.03)',
                border: '1px solid rgba(255,255,255,0.08)',
                borderRadius: '14px',
                padding: '14px 16px',
                marginBottom: '18px',
                fontSize: '0.84rem',
                color: '#cbd5e1'
              }}>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', background: 'rgba(255,255,255,0.04)', padding: '4px', borderRadius: '10px', marginBottom: '12px' }}>
                  <button
                    type="button"
                    disabled={isInitializing}
                    onClick={() => {
                      setPricingMode('PRORATED');
                      handleCheckout(checkoutData.planName, checkoutData.interval, checkoutData.currency === 'USD', 'PRORATED');
                    }}
                    style={{
                      padding: '8px 10px',
                      borderRadius: '8px',
                      border: 'none',
                      fontSize: '0.78rem',
                      fontWeight: 700,
                      cursor: 'pointer',
                      background: checkoutData.pricingMode === 'PRORATED' ? '#f26422' : 'transparent',
                      color: '#fff'
                    }}
                  >
                    ⏱️ Daily Prorated ({checkoutData.currency === 'INR' ? '₹' : '$'}{checkoutData.proration.proratedDue})
                  </button>
                  <button
                    type="button"
                    disabled={isInitializing}
                    onClick={() => {
                      setPricingMode('FLAT');
                      handleCheckout(checkoutData.planName, checkoutData.interval, checkoutData.currency === 'USD', 'FLAT');
                    }}
                    style={{
                      padding: '8px 10px',
                      borderRadius: '8px',
                      border: 'none',
                      fontSize: '0.78rem',
                      fontWeight: 700,
                      cursor: 'pointer',
                      background: checkoutData.pricingMode === 'FLAT' ? '#f26422' : 'transparent',
                      color: '#fff'
                    }}
                  >
                    ⚡ Flat Difference ({checkoutData.currency === 'INR' ? '₹' : '$'}{checkoutData.proration.flatDifference})
                  </button>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '4px' }}>
                  <span>Current Plan ({checkoutData.proration.currentPlan} {checkoutData.proration.currentInterval}):</span>
                  <span>{checkoutData.currency === 'INR' ? '₹' : '$'}{checkoutData.proration.oldPrice}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '4px' }}>
                  <span>Target Plan ({checkoutData.planName} {checkoutData.interval}):</span>
                  <span>{checkoutData.currency === 'INR' ? '₹' : '$'}{checkoutData.proration.newPrice}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', color: '#46d369', fontWeight: 700, marginBottom: '4px' }}>
                  <span>Unused Credit Refunded:</span>
                  <span>− {checkoutData.currency === 'INR' ? '₹' : '$'}{checkoutData.proration.unusedCredit}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', color: '#94a3b8', fontSize: '0.76rem', borderTop: '1px solid rgba(255,255,255,0.06)', paddingTop: '6px', marginTop: '6px' }}>
                  <span>Auto-Renewal Mandate Next Cycle:</span>
                  <span style={{ color: '#fff', fontWeight: 700 }}>
                    {checkoutData.currency === 'INR' ? '₹' : '$'}{checkoutData.proration.newPrice} / {checkoutData.interval.toLowerCase()}
                    {checkoutData.subData?.startAt ? ` starting ${formatExpiryDate(checkoutData.subData.startAt)}` : ''}
                  </span>
                </div>
              </div>
            )}

            {/* Billing address is mandatory: the invoice's Place of Supply comes from it */}
            <BillingAddressGate currency={checkoutData.currency} initialAddress={user} geoHint={checkoutGeoHint}>
              <RazorpayCheckoutButton
                amount={checkoutData.amount}
                currency={checkoutData.currency}
                name={`Vyoma ${checkoutData.planName} ${checkoutData.isUpgrade ? 'Upgrade Mandate' : 'Tier'}`}
                description={checkoutData.isUpgrade
                  ? `Pay ${checkoutData.currency === 'INR' ? '₹' : '$'}${checkoutData.amount} today • Auto-renews ${checkoutData.currency === 'INR' ? '₹' : '$'}${checkoutData.proration.newPrice}/${checkoutData.interval.toLowerCase()}`
                  : `Auto-renewing ${checkoutData.interval} mandate`}
                subscriptionId={checkoutData.subData.subscriptionId}
                publicKey={checkoutData.subData.publicKey}
                analyticsItem={{ item_id: `${String(checkoutData.planName).toUpperCase()}_${String(checkoutData.interval).toUpperCase()}`, item_name: `${checkoutData.planName} ${checkoutData.interval}`, item_category: 'subscription', item_variant: checkoutData.isUpgrade ? 'upgrade' : 'new' }}
                prefill={{
                  name: user?.name || '',
                  email: user?.email || ''
                }}
                onSuccess={handleSuccess}
                onError={(err: any) => console.error("Payment failed", err)}
                buttonText={checkoutData.isUpgrade
                  ? `💳 PAY ${checkoutData.currency === 'INR' ? '₹' : '$'}${checkoutData.amount} & ACTIVATE AUTO-MANDATE`
                  : `CONFIRM MANDATE & SUBSCRIBE (${checkoutData.currency === 'INR' ? '₹' : '$'}${checkoutData.amount})`}
              />
            </BillingAddressGate>
          </div>
        ) : (
          <>
            {/* AUTOMATIC GEO LOCATION BANNER WITH STRICT ANTI-EVASION LOCK */}
            <div style={{ display: 'flex', justifyContent: 'center', marginBottom: '28px' }}>
              <div style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '12px',
                padding: '10px 24px',
                borderRadius: '30px',
                border: isAbroad ? '1px solid rgba(59,130,246,0.4)' : '1px solid rgba(242,100,34,0.4)',
                background: isAbroad ? 'rgba(59,130,246,0.1)' : 'rgba(242,100,34,0.1)',
                color: '#fff',
                fontSize: '0.85rem',
                fontWeight: 700
              }}>
                {detectedAbroad ? (
                  <>
                    <Globe size={16} color="#60a5fa" />
                    <span>
                      {user?.country && user.country !== 'IN'
                        ? `Abroad Region (${user.country}): Displaying USD ($) Pricing`
                        : 'Abroad Region Detected: Displaying USD ($) Pricing'}
                    </span>
                  </>
                ) : isAbroad ? (
                  <>
                    <Globe size={16} color="#60a5fa" />
                    <span>Displaying USD ($) Pricing</span>
                    <button
                      onClick={() => setIsAbroad(false)}
                      style={{ background: 'transparent', border: 'none', color: '#93c5fd', textDecoration: 'underline', cursor: 'pointer', marginLeft: '6px', fontSize: '0.8rem', fontWeight: 800 }}
                    >
                      (Switch to INR ₹)
                    </button>
                  </>
                ) : (
                  <>
                    <MapPin size={16} color="#ff8c53" />
                    <span>Local Region Detected: Displaying India (INR ₹) Pricing</span>
                    <button
                      onClick={() => setIsAbroad(true)}
                      style={{ background: 'transparent', border: 'none', color: '#ff8c53', textDecoration: 'underline', cursor: 'pointer', marginLeft: '6px', fontSize: '0.8rem', fontWeight: 800 }}
                    >
                      (Switch to USD $)
                    </button>
                  </>
                )}
              </div>
            </div>

            {/* PRICING PLANS GRID */}
            <div style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(270px, 1fr))',
              gap: '24px'
            }}>
              {/* TIER 1: FREE */}
              <div style={{
                background: 'rgba(255, 255, 255, 0.02)',
                border: `1px solid ${currentPlan === 'FREE' ? 'rgba(255, 255, 255, 0.2)' : 'rgba(255, 255, 255, 0.05)'}`,
                borderRadius: '20px',
                padding: '24px',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                gap: '20px'
              }}>
                <div>
                  <div style={{ fontSize: '0.75rem', color: '#888', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '1px', display: 'flex', alignItems: 'center', gap: '5px' }}><Unlock size={13} color="var(--primary)" aria-hidden="true" /> Starter</div>
                  <h3 style={{ fontSize: '1.5rem', fontWeight: 900, marginTop: '4px', margin: '4px 0 10px' }}>Free Tier</h3>
                  <div style={{ fontSize: '1.8rem', fontWeight: 900, color: '#fff' }}>
                    {isAbroad ? '$0' : '₹0'} <span style={{ fontSize: '0.85rem', color: '#888' }}>/ forever</span>
                  </div>
                  <div style={{ height: '1px', background: 'rgba(255,255,255,0.06)', margin: '16px 0' }}></div>
                  <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'flex', flexDirection: 'column', gap: '10px', fontSize: '0.85rem', color: '#ccc' }}>
                    <li style={{ display: 'flex', gap: '8px' }}><CheckCircle2 size={16} color="#888" /> Free preview video modules</li>
                    <li style={{ display: 'flex', gap: '8px' }}><CheckCircle2 size={16} color="#888" /> Daily Subhashita quotes</li>
                    <li style={{ display: 'flex', gap: '8px' }}><CheckCircle2 size={16} color="#888" /> Community discussion access</li>
                  </ul>
                </div>

                <button
                  disabled
                  style={{
                    width: '100%',
                    padding: '12px',
                    borderRadius: '12px',
                    border: '1px solid rgba(255,255,255,0.1)',
                    background: 'rgba(255,255,255,0.05)',
                    color: '#888',
                    fontWeight: 800,
                    fontSize: '0.85rem',
                    cursor: 'not-allowed'
                  }}
                >
                  {currentPlan === 'FREE' ? 'Current Tier' : 'Included'}
                </button>
              </div>

              {/* TIER 2: GOLD */}
              <div style={{
                background: currentPlan === 'GOLD' ? 'rgba(201, 146, 42, 0.12)' : 'rgba(255, 255, 255, 0.03)',
                border: `1px solid ${currentPlan === 'GOLD' ? '#c9922a' : 'rgba(255, 255, 255, 0.1)'}`,
                borderRadius: '20px',
                padding: '24px',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                gap: '20px',
                position: 'relative'
              }}>
                {currentPlan === 'GOLD' && (
                  <span style={{ position: 'absolute', top: '-12px', right: '20px', background: '#c9922a', color: '#000', padding: '3px 10px', borderRadius: '12px', fontSize: '0.65rem', fontWeight: 900 }}>
                    YOUR ACTIVE PLAN
                  </span>
                )}
                <div>
                  <div style={{ fontSize: '0.75rem', color: '#c9922a', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '1px', display: 'flex', alignItems: 'center', gap: '4px' }}>
                    <Crown size={13} color="var(--primary)" aria-hidden="true" /> Popular Choice
                  </div>
                  <h3 style={{ fontSize: '1.5rem', fontWeight: 900, marginTop: '4px', margin: '4px 0 10px' }}>Gold Membership</h3>
                  
                  {/* BOTH MONTHLY & YEARLY PRICES DISPLAYED TOGETHER (NO SWITCH NEEDED) */}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', background: 'rgba(0,0,0,0.3)', padding: '12px 14px', borderRadius: '12px', border: '1px solid rgba(255,255,255,0.06)' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
                      <span style={{ fontSize: '0.85rem', color: '#ccc' }}>Monthly:</span>
                      <span style={{ fontSize: '1.4rem', fontWeight: 900, color: '#fff' }}>
                        {getPlanDisplayPrice('GOLD', 'MONTHLY')} <span style={{ fontSize: '0.75rem', color: '#888' }}>/ mo</span>
                      </span>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
                      <span style={{ fontSize: '0.85rem', color: '#22c55e', fontWeight: 700 }}>Yearly (Save 15%):</span>
                      <span style={{ fontSize: '1.4rem', fontWeight: 900, color: '#22c55e' }}>
                        {getPlanDisplayPrice('GOLD', 'YEARLY')} <span style={{ fontSize: '0.75rem', color: '#888' }}>/ yr</span>
                      </span>
                    </div>
                  </div>

                  <div style={{ height: '1px', background: 'rgba(255,255,255,0.06)', margin: '16px 0' }}></div>
                  <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'flex', flexDirection: 'column', gap: '10px', fontSize: '0.85rem', color: '#ccc' }}>
                    <li style={{ display: 'flex', gap: '8px' }}><CheckCircle2 size={16} color="#c9922a" /> Full HD Video Lectures</li>
                    <li style={{ display: 'flex', gap: '8px' }}><CheckCircle2 size={16} color="#c9922a" /> Sanskrit Audiobooks &amp; Podcasts</li>
                    <li style={{ display: 'flex', gap: '8px' }}><CheckCircle2 size={16} color="#c9922a" /> Subhashita Wisdom Library</li>
                    <li style={{ display: 'flex', gap: '8px' }}><CheckCircle2 size={16} color="#c9922a" /> Coin Wallet Gamification Rewards</li>
                  </ul>
                </div>

                {currentPlan === 'GOLD' && currentInterval === 'YEARLY' ? (
                  <button
                    disabled
                    style={{
                      width: '100%',
                      padding: '12px',
                      borderRadius: '12px',
                      border: '1px solid #c9922a',
                      background: 'rgba(201, 146, 42, 0.15)',
                      color: '#c9922a',
                      fontWeight: 900,
                      fontSize: '0.85rem',
                      cursor: 'not-allowed'
                    }}
                  >
                    Active Subscribed Plan
                  </button>
                ) : currentPlan === 'GOLD' && currentInterval === 'MONTHLY' ? (
                  (() => {
                    const goldYrProration = getUpgradeProration('GOLD', 'YEARLY');
                    const curSym = isAbroad ? '$' : '₹';
                    return (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                        <div style={{
                          padding: '8px 12px',
                          borderRadius: '10px',
                          border: '1px solid rgba(201, 146, 42,0.4)',
                          background: 'rgba(201, 146, 42, 0.1)',
                          color: '#c9922a',
                          fontWeight: 800,
                          fontSize: '0.78rem',
                          textAlign: 'center'
                        }}>
                          ✓ Gold Monthly Active
                        </div>
                        <button
                          onClick={() => handleCheckout('GOLD', 'YEARLY')}
                          disabled={isInitializing}
                          style={{
                            width: '100%',
                            padding: '10px',
                            borderRadius: '10px',
                            border: 'none',
                            background: 'linear-gradient(135deg, #f26422 0%, #ff8c53 100%)',
                            color: '#fff',
                            fontWeight: 900,
                            fontSize: '0.85rem',
                            cursor: 'pointer',
                            boxShadow: '0 4px 15px rgba(242, 100, 34, 0.3)'
                          }}
                        >
                          {goldYrProration.isUpgrade
                            ? `Upgrade to Yearly (${curSym}${goldYrProration.effectiveDue} Prorated)`
                            : `Subscribe Yearly (${getPlanDisplayPrice('GOLD', 'YEARLY')})`}
                        </button>
                      </div>
                    );
                  })()
                ) : currentPlan === 'PLATINUM' ? (
                  <button
                    disabled
                    style={{
                      width: '100%',
                      padding: '12px',
                      borderRadius: '12px',
                      border: '1px solid rgba(255,255,255,0.1)',
                      background: 'rgba(255,255,255,0.05)',
                      color: '#888',
                      fontWeight: 800,
                      fontSize: '0.85rem',
                      cursor: 'not-allowed'
                    }}
                  >
                    Included in Platinum
                  </button>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    <button
                      onClick={() => handleCheckout('GOLD', 'MONTHLY')}
                      disabled={isInitializing}
                      style={{
                        width: '100%',
                        padding: '10px',
                        borderRadius: '10px',
                        border: '1px solid #f26422',
                        background: 'linear-gradient(135deg, rgba(242,100,34,0.2) 0%, rgba(242,100,34,0.05) 100%)',
                        color: '#fff',
                        fontWeight: 800,
                        fontSize: '0.85rem',
                        cursor: 'pointer'
                      }}
                    >
                      Subscribe Monthly ({getPlanDisplayPrice('GOLD', 'MONTHLY')})
                    </button>
                    <button
                      onClick={() => handleCheckout('GOLD', 'YEARLY')}
                      disabled={isInitializing}
                      style={{
                        width: '100%',
                        padding: '10px',
                        borderRadius: '10px',
                        border: 'none',
                        background: 'linear-gradient(135deg, #f26422 0%, #ff8c53 100%)',
                        color: '#fff',
                        fontWeight: 900,
                        fontSize: '0.85rem',
                        cursor: 'pointer',
                        boxShadow: '0 4px 15px rgba(242, 100, 34, 0.3)'
                      }}
                    >
                      Subscribe Yearly ({getPlanDisplayPrice('GOLD', 'YEARLY')})
                    </button>
                  </div>
                )}
              </div>

              {/* PLAN 3: PLATINUM MEMBERSHIP */}
              <div style={{
                background: currentPlan === 'PLATINUM' ? 'rgba(59, 130, 246, 0.15)' : 'linear-gradient(135deg, rgba(242, 100, 34, 0.15) 0%, rgba(168, 85, 247, 0.15) 100%)',
                border: `1px solid ${currentPlan === 'PLATINUM' ? '#e5e4e2' : 'var(--primary)'}`,
                borderRadius: '20px',
                padding: '24px',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                gap: '20px',
                position: 'relative'
              }}>
                <span style={{ position: 'absolute', top: '-12px', right: '20px', background: 'var(--primary)', color: '#fff', padding: '3px 10px', borderRadius: '12px', fontSize: '0.65rem', fontWeight: 900 }}>
                  {currentPlan === 'PLATINUM' ? 'YOUR ACTIVE MEMBERSHIP' : 'RECOMMENDED UPGRADE'}
                </span>
                <div>
                  <div style={{ fontSize: '0.75rem', color: '#c084fc', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '1px', display: 'flex', alignItems: 'center', gap: '4px' }}>
                    <Gem size={13} color="var(--primary)" aria-hidden="true" /> Ultimate Membership Access
                  </div>
                  <h3 style={{ fontSize: '1.5rem', fontWeight: 900, marginTop: '4px', margin: '4px 0 10px' }}>Platinum Membership</h3>
                  
                  {/* BOTH MONTHLY & YEARLY PRICES DISPLAYED TOGETHER (NO SWITCH NEEDED) */}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', background: 'rgba(0,0,0,0.3)', padding: '12px 14px', borderRadius: '12px', border: '1px solid rgba(255,255,255,0.06)' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
                      <span style={{ fontSize: '0.85rem', color: '#ccc' }}>Monthly:</span>
                      <span style={{ fontSize: '1.4rem', fontWeight: 900, color: '#fff' }}>
                        {getPlanDisplayPrice('PLATINUM', 'MONTHLY')} <span style={{ fontSize: '0.75rem', color: '#888' }}>/ mo</span>
                      </span>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
                      <span style={{ fontSize: '0.85rem', color: '#22c55e', fontWeight: 700 }}>Yearly (Save 15%):</span>
                      <span style={{ fontSize: '1.4rem', fontWeight: 900, color: '#22c55e' }}>
                        {getPlanDisplayPrice('PLATINUM', 'YEARLY')} <span style={{ fontSize: '0.75rem', color: '#888' }}>/ yr</span>
                      </span>
                    </div>
                  </div>

                  <div style={{ height: '1px', background: 'rgba(255,255,255,0.06)', margin: '16px 0' }}></div>
                  <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'flex', flexDirection: 'column', gap: '10px', fontSize: '0.85rem', color: '#ccc' }}>
                    <li style={{ display: 'flex', gap: '8px' }}><CheckCircle2 size={16} color="var(--primary)" /> Everything in Gold Plan</li>
                    <li style={{ display: 'flex', gap: '8px' }}><CheckCircle2 size={16} color="var(--primary)" /> Interactive Games &amp; Quizzes</li>
                    <li style={{ display: 'flex', gap: '8px' }}><CheckCircle2 size={16} color="var(--primary)" /> 1-on-1 Sanskrit AI Tutor</li>
                    <li style={{ display: 'flex', gap: '8px' }}><CheckCircle2 size={16} color="var(--primary)" /> Offline Video Downloads</li>
                    <li style={{ display: 'flex', gap: '8px' }}><CheckCircle2 size={16} color="var(--primary)" /> Verified Course Certificates</li>
                  </ul>
                </div>

                {currentPlan === 'PLATINUM' && currentInterval === 'YEARLY' ? (
                  <button
                    disabled
                    style={{
                      width: '100%',
                      padding: '12px',
                      borderRadius: '12px',
                      border: '1px solid #e5e4e2',
                      background: 'rgba(229, 228, 226, 0.2)',
                      color: '#fff',
                      fontWeight: 900,
                      fontSize: '0.85rem',
                      cursor: 'not-allowed'
                    }}
                  >
                    Active Subscribed Membership
                  </button>
                ) : (
                  (() => {
                    const platMoProration = getUpgradeProration('PLATINUM', 'MONTHLY');
                    const platYrProration = getUpgradeProration('PLATINUM', 'YEARLY');
                    const curSym = isAbroad ? '$' : '₹';
                    return (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                        {currentPlan !== 'PLATINUM' && !(currentPlan === 'GOLD' && currentInterval === 'YEARLY') && (
                          <button
                            onClick={() => handleCheckout('PLATINUM', 'MONTHLY')}
                            disabled={isInitializing}
                            style={{
                              width: '100%',
                              padding: '10px',
                              borderRadius: '10px',
                              border: '1px solid #c084fc',
                              background: 'linear-gradient(135deg, rgba(192,132,252,0.2) 0%, rgba(192,132,252,0.05) 100%)',
                              color: '#fff',
                              fontWeight: 800,
                              fontSize: '0.85rem',
                              cursor: 'pointer'
                            }}
                          >
                            {platMoProration.isUpgrade
                              ? `Upgrade Monthly (${curSym}${platMoProration.effectiveDue} Prorated)`
                              : `Subscribe Monthly (${getPlanDisplayPrice('PLATINUM', 'MONTHLY')})`}
                          </button>
                        )}
                        <button
                          onClick={() => handleCheckout('PLATINUM', 'YEARLY')}
                          disabled={isInitializing}
                          style={{
                            width: '100%',
                            padding: '10px',
                            borderRadius: '10px',
                            border: 'none',
                            background: 'linear-gradient(135deg, #f26422 0%, #ff8c53 100%)',
                            color: '#fff',
                            fontWeight: 900,
                            fontSize: '0.85rem',
                            cursor: 'pointer',
                            boxShadow: '0 4px 15px rgba(242, 100, 34, 0.4)'
                          }}
                        >
                          {platYrProration.isUpgrade
                            ? `Upgrade Yearly (${curSym}${platYrProration.effectiveDue} Prorated)`
                            : `Subscribe Yearly (${getPlanDisplayPrice('PLATINUM', 'YEARLY')})`}
                        </button>
                      </div>
                    );
                  })()
                )}
              </div>
            </div>
          </>
        )}

        {/* Footer Links */}
        <div style={{ marginTop: '30px', paddingTop: '20px', borderTop: '1px solid rgba(255,255,255,0.06)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px', fontSize: '0.85rem', color: '#888' }}>
          <Link href="/profile" onClick={onClose} style={{ color: '#aaa', textDecoration: 'underline', display: 'flex', alignItems: 'center', gap: '6px' }}>
            <CreditCard size={14} /> View Billing Invoices &amp; History
          </Link>
          <span>Direct Mandates &amp; Voucher Activation powered by Razorpay</span>
        </div>
      </div>
  );

  if (isPage) {
    return cardBody;
  }

  return (
    <div
      onClick={onClose}
      style={{
        position: 'fixed',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        zIndex: 9999999,
        display: 'flex',
        alignItems: 'flex-start',
        justifyContent: 'center',
        background: 'rgba(0, 0, 0, 0.92)',
        backdropFilter: 'blur(16px)',
        overflowY: 'auto',
        padding: '140px 20px 40px 20px',
        animation: 'fadeIn 0.3s cubic-bezier(0.16, 1, 0.3, 1)'
      }}
    >
      <button
        onClick={onClose}
        title="Close Modal (Esc)"
        style={{
          position: 'fixed',
          top: '25px',
          right: '25px',
          background: 'linear-gradient(135deg, #f26422 0%, #ff4444 100%)',
          border: '2px solid #ffffff',
          color: '#ffffff',
          borderRadius: '50%',
          width: '46px',
          height: '46px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          cursor: 'pointer',
          transition: 'all 0.2s ease',
          zIndex: 10000000,
          boxShadow: '0 6px 20px rgba(242, 100, 34, 0.8)'
        }}
        onMouseEnter={e => {
          e.currentTarget.style.transform = 'scale(1.15)';
        }}
        onMouseLeave={e => {
          e.currentTarget.style.transform = 'scale(1)';
        }}
      >
        <X size={26} strokeWidth={3} />
      </button>
      {cardBody}
    </div>
  );
}

export default function FindMyPlanModal({ isOpen, onClose, userPlanData }: FindMyPlanModalProps) {
  if (!isOpen) return null;
  return <FindMyPlanView variant="modal" onClose={onClose} userPlanData={userPlanData} />;
}
