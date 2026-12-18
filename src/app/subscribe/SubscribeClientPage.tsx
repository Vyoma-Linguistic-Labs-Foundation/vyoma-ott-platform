"use client";

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { createRazorpaySubscription } from '@/app/actions/razorpay';
import { previewOffer, type OfferPreview } from '@/app/actions/offers';
import { redeemVoucherCode } from '@/app/actions/gift';
import { activateSubscription } from '@/app/actions/plans';
import RazorpayCheckoutButton from '@/app/components/RazorpayCheckoutButton';
import BillingAddressGate from '@/app/components/BillingAddressGate';
import GiftVoucherBox from '@/app/components/GiftVoucherBox';
import { trackViewPlans, trackSelectPlan, type AnalyticsItem } from '@/lib/analytics';
import { computePlanProration, getDaysForInterval, type UpgradePricingMode } from '@/lib/proration';
import { buildVoucherAutoRenewNotice, formatVoucherExpiry, isGiftVoucherCode } from '@/lib/voucher-grant';
import { showVyomaAlert } from '@/lib/app-dialog';
import { realDescription } from '@/lib/course-text';
import { detectClientGeo } from '@/lib/geo-client';

interface Plan {
  id?: string;
  name: string;
  interval: string;
  priceINR: number;
  priceUSD: number;
}

export default function SubscribeClientPage({ initialPlans, currentUser, paidCourses = [], defaultCurrency = 'INR' }: { initialPlans: Plan[], currentUser?: any, paidCourses?: any[], defaultCurrency?: string }) {
  const router = useRouter();
  const [region, setRegion] = useState<'INDIA' | 'ABROAD'>(defaultCurrency === 'USD' ? 'ABROAD' : 'INDIA');
  const [billingPeriod, setBillingPeriod] = useState<'MONTHLY' | 'YEARLY'>('YEARLY');
  
  // UPGRADE CALCULATION MATRIX STATE
  const [isCalculating, setIsCalculating] = useState(false);
  const [targetPlan, setTargetPlan] = useState<Plan | null>(null);
  const [isInitializing, setIsInitializing] = useState(false);
  const [subData, setSubData] = useState<any>(null);
  const [pricingMode, setPricingMode] = useState<UpgradePricingMode>('PRORATED');
  // Offers & coupons (new INR subscriptions only; the server re-checks everything)
  const [couponInput, setCouponInput] = useState('');
  const [appliedCode, setAppliedCode] = useState('');
  const [offer, setOffer] = useState<OfferPreview | null>(null);
  const [offerChecking, setOfferChecking] = useState(false);
  const [detectedGiftCode, setDetectedGiftCode] = useState('');
  const [giftRedeemState, setGiftRedeemState] = useState<{
    loading: boolean;
    error?: string;
    plan?: string;
    durationLabel?: string;
    note?: string | null;
    autoRenewActive?: boolean;
    planExpiresAt?: string | null;
  } | null>(null);
  
  useEffect(() => {
    // If the registered profile country is abroad, bypass IP check and lock to ABROAD (prevents VPN bypass)
    if (currentUser?.country && currentUser.country !== 'IN') {
      setRegion('ABROAD');
      return;
    }

    let cancelled = false;
    detectClientGeo().then((geo) => {
      if (!cancelled) {
        setRegion(geo.isAbroad ? 'ABROAD' : 'INDIA');
      }
    });
    return () => {
      cancelled = true;
    };
  }, [currentUser]);

  const currentTier = currentUser?.plan || 'FREE';
  const currentInterval = currentUser?.planInterval || 'YEARLY';

  const monthlyGold = initialPlans.find(p => p.name === 'GOLD' && p.interval === 'MONTHLY');
  const yearlyGold = initialPlans.find(p => p.name === 'GOLD' && p.interval === 'YEARLY');
  const monthlyPlatinum = initialPlans.find(p => p.name === 'PLATINUM' && p.interval === 'MONTHLY');
  const yearlyPlatinum = initialPlans.find(p => p.name === 'PLATINUM' && p.interval === 'YEARLY');

  const getINRPrice = (plan: any) => {
    if (!plan) return 0;
    if (typeof plan.priceINR === 'number') return plan.priceINR;
    if (plan.name === 'GOLD' && plan.interval === 'MONTHLY') return 39;
    if (plan.name === 'GOLD' && plan.interval === 'YEARLY') return 390;
    if (plan.name === 'PLATINUM' && plan.interval === 'MONTHLY') return 49;
    if (plan.name === 'PLATINUM' && plan.interval === 'YEARLY') return 490;
    return 0;
  };

  const getUSDPrice = (plan: any) => {
    if (!plan) return 0;
    if (typeof plan.priceUSD === 'number') return plan.priceUSD;
    if (plan.name === 'GOLD' && plan.interval === 'MONTHLY') return 3;
    if (plan.name === 'GOLD' && plan.interval === 'YEARLY') return 25;
    if (plan.name === 'PLATINUM' && plan.interval === 'MONTHLY') return 5;
    if (plan.name === 'PLATINUM' && plan.interval === 'YEARLY') return 50;
    return 0;
  };

  const currency = region === 'INDIA' ? '₹' : '$';

  const getP = (plan: any, targetRegion?: 'INDIA' | 'ABROAD') => {
    const reg = targetRegion || region;
    return reg === 'INDIA' ? getINRPrice(plan) : getUSDPrice(plan);
  };

  const getProrationFor = (plan: Plan | undefined | null, targetRegion?: 'INDIA' | 'ABROAD', modeOverride?: UpgradePricingMode) => {
    if (!plan) return null;
    const cur: 'INR' | 'USD' = (targetRegion || region) === 'INDIA' ? 'INR' : 'USD';
    return computePlanProration({
      user: currentUser,
      targetPlanName: plan.name,
      targetInterval: plan.interval,
      plans: initialPlans,
      currency: cur,
      pricingMode: modeOverride || pricingMode,
      targetPlanRecord: plan,
    });
  };

  // DYNAMIC PRORATION ENGINE
  const calculateProration = () => {
    if (!targetPlan) return { 
      unusedCredit: '0.00', 
      newProRatedCost: '0.00', 
      netDue: '0.00', 
      flatDifference: '0.00',
      effectiveDue: '0.00',
      remainingDays: 0, 
      daysUsed: 0,
      currentDays: 365,
      dailyOld: '0.00', 
      dailyNew: '0.00',
      isUpgrade: false,
      keepsCurrentExpiry: false
    };

    const res = computePlanProration({
      user: currentUser,
      targetPlanName: targetPlan.name,
      targetInterval: targetPlan.interval,
      plans: initialPlans,
      currency: region === 'INDIA' ? 'INR' : 'USD',
      pricingMode,
      targetPlanRecord: targetPlan,
    });

    return {
      unusedCredit: res.unusedCredit.toFixed(2),
      newProRatedCost: res.newProRatedCost.toFixed(2),
      netDue: res.proratedDue.toFixed(2),
      flatDifference: res.flatDifference.toFixed(2),
      effectiveDue: res.effectiveDue.toFixed(2),
      dailyOld: res.dailyOld.toFixed(2),
      dailyNew: res.dailyNew.toFixed(2),
      remainingDays: res.remainingDays,
      daysUsed: res.daysUsed,
      currentDays: res.currentDays,
      isUpgrade: res.isUpgrade,
      keepsCurrentExpiry: res.keepsCurrentExpiry
    };
  };

  // Analytics: plans shown (per billing period / region) and plan chosen
  const planItem = (p: Plan, reg: 'INDIA' | 'ABROAD'): AnalyticsItem => ({
    item_id: `${p.name}_${p.interval}`,
    item_name: `${p.name} ${p.interval}`,
    item_category: 'subscription',
    price: Number(getP(p, reg)) || 0,
  });
  useEffect(() => {
    const shown = [billingPeriod === 'YEARLY' ? yearlyGold : monthlyGold, billingPeriod === 'YEARLY' ? yearlyPlatinum : monthlyPlatinum]
      .filter(Boolean) as Plan[];
    if (shown.length) trackViewPlans(shown.map((p) => planItem(p, region)), region === 'INDIA' ? 'INR' : 'USD');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [billingPeriod, region]);

  const startUpgradeFlow = (p: Plan, targetRegion: 'INDIA' | 'ABROAD' = 'INDIA') => {
    trackSelectPlan(planItem(p, targetRegion), targetRegion === 'INDIA' ? 'INR' : 'USD');
    if (!currentUser || !currentUser.id) {
      window.location.href = '/login?callbackUrl=/subscribe';
      return;
    }
    setSubData(null);
    setRegion(targetRegion);
    setTargetPlan(p);
    setIsCalculating(true);
  };

  const calc = calculateProration();

  const offerEligibleCheckout = Boolean(targetPlan && isCalculating && region === 'INDIA' && !calc.isUpgrade);
  const appliedOffer = offerEligibleCheckout && offer?.status === 'applied' ? offer : null;
  const dueToday = appliedOffer ? appliedOffer.discountedPrice.toFixed(2) : calc.effectiveDue;
  const intervalWord = (targetPlan?.interval || 'MONTHLY').toUpperCase() === 'YEARLY' ? 'year' : 'month';

  // Look up an automatic offer (festival sale etc.) whenever the checkout opens for a new plan
  useEffect(() => {
    if (!offerEligibleCheckout || !targetPlan) { setOffer(null); setAppliedCode(''); return; }
    let cancelled = false;
    setOfferChecking(true);
    previewOffer({ planName: targetPlan.name, interval: targetPlan.interval, currency: 'INR' })
      .then((res) => { if (!cancelled) { setOffer(res.status === 'applied' ? res : null); setAppliedCode(''); } })
      .finally(() => { if (!cancelled) setOfferChecking(false); });
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [offerEligibleCheckout, targetPlan?.name, targetPlan?.interval]);

  const applyCoupon = async () => {
    if (!targetPlan) return;
    const code = couponInput.trim().toUpperCase();
    if (!code) return;
    setGiftRedeemState(null);
    if (isGiftVoucherCode(code)) {
      setDetectedGiftCode(code);
      setOffer(null);
      setAppliedCode('');
      return;
    }
    setDetectedGiftCode('');
    setOfferChecking(true);
    setSubData(null);
    const res = await previewOffer({ code, planName: targetPlan.name, interval: targetPlan.interval, currency: 'INR' });
    setOffer(res);
    setAppliedCode(res.status === 'applied' ? code : '');
    setOfferChecking(false);
  };

  const activateDetectedGift = async () => {
    const clean = detectedGiftCode.trim().toUpperCase();
    if (!clean) return;
    setGiftRedeemState({ loading: true });
    try {
      const res = await redeemVoucherCode(clean);
      if (res.success) {
        setGiftRedeemState({
          loading: false,
          plan: res.plan,
          durationLabel: res.durationLabel,
          note: res.note,
          autoRenewActive: res.autoRenewActive,
          planExpiresAt: res.planExpiresAt,
        });
        setCouponInput('');
        setDetectedGiftCode('');
        router.refresh();
      } else {
        setGiftRedeemState({ loading: false, error: res.error || 'Could not redeem gift voucher.' });
      }
    } catch {
      setGiftRedeemState({ loading: false, error: 'Failed to redeem gift voucher. Please try again.' });
    }
  };

  const removeCoupon = async () => {
    setCouponInput('');
    setAppliedCode('');
    setDetectedGiftCode('');
    setGiftRedeemState(null);
    setSubData(null);
    setOffer(null);
    if (!targetPlan) return;
    // Fall back to the automatic offer, if one applies
    const res = await previewOffer({ planName: targetPlan.name, interval: targetPlan.interval, currency: 'INR' });
    setOffer(res.status === 'applied' ? res : null);
  };

  const handleAuthorize = async () => {
    if (!targetPlan || !currentUser) return;
    setIsInitializing(true);
    
    const amountToCharge = parseFloat(calc.effectiveDue.toString()) > 0 ? parseFloat(calc.effectiveDue.toString()) : 1;

    const getTotalCount = (inv: string) => {
      switch (inv.toUpperCase()) {
        case 'YEARLY': return 10; // 10 years
        case 'QUARTERLY': return 40; // 10 years
        case 'MONTHLY': return 120; // 10 years
        case 'WEEKLY': return 520; // 10 years
        case 'DAILY': return 3650; // 10 years
        default: return 120;
      }
    };

    // ALL plan signups AND mid-cycle prorated upgrades use recurring Razorpay AutoPay subscriptions
    // (upgrades charge only the prorated difference today via add-on and auto-renew full price next cycle)
    const res = await createRazorpaySubscription({
      name: `Vyoma ${targetPlan.name} Plan`,
      description: calc.isUpgrade
        ? `Prorated upgrade from ${currentTier} (${targetPlan.interval} auto-renewal)`
        : `Auto-renewing ${targetPlan.interval} mandate`,
      amount: amountToCharge,
      currency: region === 'INDIA' ? 'INR' : 'USD',
      interval: targetPlan.interval.toLowerCase(),
      totalCount: getTotalCount(targetPlan.interval),
      planName: targetPlan.name,
      upgradeMode: pricingMode,
      ...(appliedCode ? { offerCode: appliedCode } : {}),
    });
    
    if (res && !res.success && res.error) {
      showVyomaAlert({
        title: 'Payment Initialization Failed',
        message: res.error,
        variant: 'error',
      });
    }
    setSubData(res);
    setIsInitializing(false);
  };

  const handleSuccess = async (response: any) => {
     if (!targetPlan || !currentUser) return;
     // The server reads plan, interval and amount from the verified subscription itself
     const res = await activateSubscription({
       razorpay_subscription_id: response.razorpay_subscription_id || subData?.subscriptionId,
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
     window.location.href='/profile';
  };

  // Determine active plans based on toggle state
  const selectedGold = billingPeriod === 'YEARLY' ? yearlyGold : monthlyGold;
  const selectedPlatinum = billingPeriod === 'YEARLY' ? yearlyPlatinum : monthlyPlatinum;

  return (
    <div style={{ 
      minHeight: '100vh', 
      backgroundColor: '#020710', 
      color: '#fff', 
      fontFamily: "'Futura', 'Futura PT', 'Jost', 'Outfit', 'Inter', system-ui, -apple-system, sans-serif",
      position: 'relative',
      overflowX: 'hidden'
    }}>
      
      {/* Dynamic Sanskrit Aura styles & micro-interactions */}
      <style dangerouslySetInnerHTML={{__html: `
        @keyframes orbFloat1 {
          0% { transform: translate(0px, 0px) scale(1); }
          33% { transform: translate(50px, -70px) scale(1.15); }
          66% { transform: translate(-30px, 40px) scale(0.9); }
          100% { transform: translate(0px, 0px) scale(1); }
        }
        @keyframes orbFloat2 {
          0% { transform: translate(0px, 0px) scale(1); }
          50% { transform: translate(-60px, 50px) scale(1.1); }
          100% { transform: translate(0px, 0px) scale(1); }
        }
        @keyframes floatBadge {
          0% { transform: translateX(-50%) translateY(0px); }
          50% { transform: translateX(-50%) translateY(-6px); }
          100% { transform: translateX(-50%) translateY(0px); }
        }
        @keyframes scalePop {
          0% { transform: scale(0.85); opacity: 0.5; }
          50% { transform: scale(1.06); text-shadow: 0 0 20px rgba(242,100,34,0.6); }
          100% { transform: scale(1); opacity: 1; }
        }
        @keyframes slideUp {
          from { transform: translateY(50px); opacity: 0; }
          to { transform: translateY(0); opacity: 1; }
        }
        @keyframes fadeIn {
          from { opacity: 0; }
          to { opacity: 1; }
        }
        @keyframes shimmer {
          0% { left: -150%; }
          100% { left: 150%; }
        }
        @keyframes borderPulse {
          0% { border-color: rgba(242, 100, 34, 0.4); box-shadow: 0 20px 45px rgba(242, 100, 34, 0.15); }
          50% { border-color: rgba(255, 140, 83, 0.85); box-shadow: 0 20px 45px rgba(255, 140, 83, 0.35); }
          100% { border-color: rgba(242, 100, 34, 0.4); box-shadow: 0 20px 45px rgba(242, 100, 34, 0.15); }
        }
        
        .sub-card {
          position: relative;
          background: rgba(10, 18, 32, 0.55);
          backdrop-filter: blur(25px);
          border: 1px solid rgba(255,255,255,0.05);
          border-radius: 24px;
          padding: 45px 35px;
          display: flex;
          flex-direction: column;
          transition: all 0.5s cubic-bezier(0.16, 1, 0.3, 1);
          box-shadow: 0 15px 35px rgba(0,0,0,0.3);
          /* Remove overflow:hidden to allow floating elements like RECOMMENDED to stand outside */
          overflow: visible;
          animation: slideUp 0.8s cubic-bezier(0.16, 1, 0.3, 1) both;
        }
        .sub-card:hover {
          transform: translateY(-12px);
          border-color: rgba(242,100,34,0.3);
          box-shadow: 0 30px 60px rgba(242,100,34,0.12), 0 10px 20px rgba(0,0,0,0.4);
        }

        /* Inner container clipping the shimmer effect safely */
        .card-shimmer-overlay {
          position: absolute;
          inset: 0;
          overflow: hidden;
          border-radius: 24px;
          pointer-events: none;
          z-index: 1;
        }
        .card-shimmer-overlay::before {
          content: '';
          position: absolute;
          top: 0;
          left: -150%;
          width: 60%;
          height: 100%;
          background: linear-gradient(
            90deg,
            rgba(255, 255, 255, 0) 0%,
            rgba(255, 255, 255, 0.08) 50%,
            rgba(255, 255, 255, 0) 100%
          );
          transform: skewX(-30deg);
        }
        .sub-card:hover .card-shimmer-overlay::before {
          animation: shimmer 1.6s ease-in-out infinite;
        }
        
        /* Premium Platinum dynamic border animations */
        .sub-card.recommended {
          border: 2px solid rgba(242, 100, 34, 0.4);
          background: linear-gradient(180deg, rgba(12, 22, 38, 0.85) 0%, rgba(3, 11, 23, 0.95) 100%);
          animation: slideUp 0.8s cubic-bezier(0.16, 1, 0.3, 1) both, borderPulse 5s infinite ease-in-out;
        }
        .sub-card.recommended:hover {
          transform: translateY(-12px);
          box-shadow: 0 30px 60px rgba(242, 100, 34, 0.25), 0 10px 20px rgba(0,0,0,0.4);
        }

        .toggle-btn {
          background: transparent;
          border: none;
          color: #8f98a9;
          padding: 12px 30px;
          border-radius: 30px;
          cursor: pointer;
          font-weight: 700;
          font-size: 0.95rem;
          white-space: nowrap;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 6px;
          transition: all 0.3s ease;
        }
        @media (max-width: 600px) {
          .toggle-btn {
            padding: 10px 16px;
            font-size: 0.86rem;
          }
        }
        .toggle-btn.active {
          background: linear-gradient(135deg, #f26422 0%, #ff8c53 100%);
          color: #fff;
          box-shadow: 0 6px 20px rgba(242,100,34,0.4);
        }
        .price-text {
          font-size: 3.5rem;
          font-weight: 900;
          letter-spacing: -2px;
          margin: 15px 0;
          color: #fff;
          line-height: 1;
        }
        .price-sub {
          font-size: 0.9rem;
          color: #8f98a9;
          margin-bottom: 25px;
        }
        .feature-item {
          display: flex;
          align-items: center;
          gap: 12px;
          font-size: 0.95rem;
          color: #cbd5e1;
          margin-bottom: 14px;
          text-align: left;
          transition: all 0.25s ease;
        }
        .sub-card:hover .feature-item {
          transform: translateX(4px);
          color: #fff;
        }
        .feature-icon {
          color: #22c55e;
          flex-shrink: 0;
          font-weight: bold;
        }
        .matrix-table {
          width: 100%;
          min-width: 720px;
          table-layout: fixed;
          border-collapse: collapse;
          font-size: 0.94rem;
          text-align: left;
        }
        .matrix-table th,
        .matrix-table td {
          padding: 18px 20px;
          vertical-align: middle;
        }
        .matrix-table thead th {
          background: rgba(255, 255, 255, 0.03);
          border-bottom: 1px solid rgba(255, 255, 255, 0.1);
          color: #fff;
          font-weight: 700;
        }
        .matrix-table tbody td {
          border-bottom: 1px solid rgba(255, 255, 255, 0.05);
          color: #cbd5e1;
          font-weight: 400;
          line-height: 1.45;
        }
        .matrix-table tbody tr:nth-child(even) td {
          background: rgba(255, 255, 255, 0.015);
        }
        .matrix-table tbody tr:last-child td {
          border-bottom: none;
        }
        .matrix-table tbody tr:hover td {
          background: rgba(255, 255, 255, 0.035);
        }
        .matrix-col-platinum {
          background: rgba(242, 100, 34, 0.055) !important;
          border-left: 1px solid rgba(242, 100, 34, 0.16);
          border-right: 1px solid rgba(242, 100, 34, 0.16);
        }
        .matrix-feature-name {
          font-weight: 600;
          color: #f8fafc;
        }
        .matrix-cell {
          display: flex;
          align-items: center;
          gap: 9px;
        }
        .matrix-icon-yes {
          color: #22c55e;
          font-weight: 800;
          flex-shrink: 0;
          width: 16px;
          text-align: center;
        }
        .matrix-icon-no {
          color: rgba(248, 113, 113, 0.72);
          font-weight: 700;
          flex-shrink: 0;
          width: 16px;
          text-align: center;
        }
        .matrix-text-muted {
          color: #64748b;
        }
      `}} />

      {/* Interactive Background Glow Orbs */}
      <div style={{
        position: 'absolute',
        top: '10%',
        left: '5%',
        width: '450px',
        height: '450px',
        borderRadius: '50%',
        background: 'radial-gradient(circle, rgba(242,100,34,0.07) 0%, transparent 70%)',
        zIndex: 0,
        pointerEvents: 'none',
        animation: 'orbFloat1 22s infinite ease-in-out'
      }}></div>
      <div style={{
        position: 'absolute',
        bottom: '20%',
        right: '5%',
        width: '500px',
        height: '500px',
        borderRadius: '50%',
        background: 'radial-gradient(circle, rgba(229,9,20,0.06) 0%, transparent 70%)',
        zIndex: 0,
        pointerEvents: 'none',
        animation: 'orbFloat2 28s infinite ease-in-out'
      }}></div>

      {/* Global Sleek Navigation Header */}
      <nav style={{ 
        position: 'sticky',
        top: 0,
        zIndex: 100,
        padding: '20px 6%', 
        display: 'flex', 
        justifyContent: 'space-between', 
        alignItems: 'center', 
        background: 'rgba(2, 7, 16, 0.75)', 
        backdropFilter: 'blur(20px)',
        borderBottom: '1px solid rgba(255,255,255,0.05)' 
      }}>
        <Link href="/">
          <img src="/assets/logo-200-x-70-px.png" alt="Vyoma" style={{ height: '42px', objectFit: 'contain' }} />
        </Link>
        <Link href="/" style={{ 
          color: '#fff', 
          textDecoration: 'none', 
          fontSize: '0.9rem', 
          fontWeight: 700,
          background: 'rgba(255,255,255,0.04)',
          padding: '8px 22px',
          borderRadius: '20px',
          border: '1px solid rgba(255,255,255,0.08)',
          transition: 'all 0.3s ease',
          boxShadow: '0 4px 12px rgba(0,0,0,0.1)'
        }} onMouseEnter={(e) => { e.currentTarget.style.background = 'rgba(255,255,255,0.08)'; e.currentTarget.style.transform = 'translateY(-1px)'; }} onMouseLeave={(e) => { e.currentTarget.style.background = 'rgba(255,255,255,0.04)'; e.currentTarget.style.transform = 'translateY(0)'; }}>
          ← Back Home
        </Link>
      </nav>

      <main style={{ maxWidth: '1200px', margin: '0 auto', padding: 'clamp(96px, 12vw, 160px) 20px 100px 20px', zIndex: 1, position: 'relative' }}>
        
        {/* Title Section */}
        <div style={{ textAlign: 'center', marginBottom: '50px', animation: 'fadeIn 0.8s ease' }}>
          <span style={{
            background: 'rgba(242, 100, 34, 0.1)',
            color: '#f26422',
            padding: '6px 18px',
            borderRadius: '20px',
            fontSize: '0.75rem',
            fontWeight: 500,
            textTransform: 'uppercase',
            letterSpacing: '2px',
            display: 'inline-block',
            marginBottom: '15px',
            border: '1px solid rgba(242, 100, 34, 0.15)'
          }}>
            Vyoma Sanskrit OTT Premium
          </span>
          
          <h1 style={{ 
            fontSize: 'clamp(2rem, 3.2vw, 2.75rem)', 
            fontWeight: 700, 
            marginBottom: '15px', 
            letterSpacing: '-1px',
            background: 'linear-gradient(135deg, #fff 30%, #94a3b8 100%)',
            WebkitBackgroundClip: 'text',
            WebkitTextFillColor: 'transparent',
            lineHeight: 1.15
          }}>
            Choose Your Learning Path
          </h1>
          <p style={{ color: '#8f98a9', maxWidth: '680px', margin: '0 auto', lineHeight: '1.65', fontSize: '1.1rem', fontWeight: 300 }}>
            Unlock unlimited access to Sanskrit E-books, Interactive Quizzes, Podcast streams, HD Video Lectures, and immersive Educational Games.
          </p>
          
          <div style={{ 
            marginTop: '25px', 
            color: '#cbd5e1', 
            fontSize: '0.85rem', 
            display: 'inline-flex', 
            alignItems: 'center', 
            gap: '10px',
            background: 'rgba(15, 22, 36, 0.5)',
            padding: '8px 20px',
            borderRadius: '25px',
            border: '1px solid rgba(255,255,255,0.05)',
            boxShadow: '0 4px 15px rgba(0,0,0,0.1)'
          }}>
            {currentUser?.country && currentUser.country !== 'IN' ? (
              <span>🔒 Currency locked to USD (International) based on your billing profile country ({currentUser.country})</span>
            ) : (
              <>
                <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: '#22c55e', boxShadow: '0 0 10px #22c55e' }}></span>
                <span>Geo-Location status: {region === 'INDIA' ? 'Domestic Profile Loaded' : 'Abroad Profile Loaded'}</span>
              </>
            )}
          </div>
        </div>

        {/* DUAL PRICING INFO BANNER */}
        <div style={{ display: 'flex', justifyContent: 'center', marginBottom: '25px', flexWrap: 'wrap' }}>
          <div style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '12px',
            padding: '10px 24px',
            borderRadius: '30px',
            border: '1px solid rgba(255,255,255,0.1)',
            background: 'rgba(15, 22, 36, 0.6)',
            color: '#fff',
            fontSize: '0.9rem',
            fontWeight: 700
          }}>
            {/* Only the visitor's own currency: India pays in INR, everyone else in USD */}
            {region === 'INDIA' ? (
              <span style={{ color: '#ff8c53' }}>India Pricing (INR ₹)</span>
            ) : (
              <span style={{ color: '#60a5fa' }}>International Pricing (USD $)</span>
            )}
          </div>
        </div>

        {/* Dynamic Billing Slider/Toggle */}
        <div style={{ display: 'flex', justifyContent: 'center', marginBottom: '55px' }}>
          <div style={{ 
            display: 'flex', 
            background: 'rgba(15, 22, 36, 0.4)', 
            border: '1px solid rgba(255,255,255,0.08)', 
            padding: '5px', 
            borderRadius: '35px', 
            width: 'fit-content',
            boxShadow: '0 8px 30px rgba(0,0,0,0.2)'
          }}>
             <button 
               onClick={() => setBillingPeriod('MONTHLY')} 
               className={`toggle-btn ${billingPeriod === 'MONTHLY' ? 'active' : ''}`}
             >
               Monthly
             </button>
             <button 
               onClick={() => setBillingPeriod('YEARLY')} 
               className={`toggle-btn ${billingPeriod === 'YEARLY' ? 'active' : ''}`}
             >
               <span>Yearly</span> <span style={{ fontSize: '0.72rem', opacity: 0.9, background: 'rgba(0,0,0,0.15)', padding: '2px 8px', borderRadius: '10px', fontWeight: 600, whiteSpace: 'nowrap' }}>Save 15%</span>
             </button>
          </div>
        </div>

        {/* Pricing Cards Grid */}
        <div style={{ 
          display: 'grid', 
          gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 300px), 1fr))', 
          gap: '30px', 
          alignItems: 'stretch',
          marginBottom: '80px'
        }}>
          
          {/* CARD 1: FREE TRIAL */}
          <div className="sub-card" style={{ animationDelay: '0.1s' }}>
            <div className="card-shimmer-overlay"></div>
            
            <div style={{ textAlign: 'left', marginBottom: '25px', zIndex: 2 }}>
              <div style={{ fontSize: '0.8rem', fontWeight: 500, textTransform: 'uppercase', color: '#8f98a9', letterSpacing: '1.5px' }}>Starter Access</div>
              <h3 style={{ fontSize: '1.9rem', fontWeight: 700, marginTop: '5px', color: '#fff' }}>Free Path</h3>
            </div>
            
            <div className="price-text" key={`free-${billingPeriod}`} style={{ animation: 'scalePop 0.4s ease-out', zIndex: 2, fontWeight: 700 }}>
              {currency}0
            </div>
            <div className="price-sub" style={{ zIndex: 2, fontWeight: 300 }}>Free Lifetime Plan</div>

            <div style={{ borderBottom: '1px solid rgba(255,255,255,0.06)', margin: '0 0 25px 0', zIndex: 2 }}></div>

            <div style={{ flex: 1, marginBottom: '35px', zIndex: 2 }}>
              <div className="feature-item" style={{ fontWeight: 300 }}>
                <span className="feature-icon">✓</span>
                <span>Select introductory video lectures</span>
              </div>
              <div className="feature-item" style={{ fontWeight: 300 }}>
                <span className="feature-icon">✓</span>
                <span>Basic Sanskrit vocabulary games</span>
              </div>
              <div className="feature-item" style={{ fontWeight: 300 }}>
                <span className="feature-icon">✓</span>
                <span>Public podcast streams</span>
              </div>
              <div className="feature-item" style={{ opacity: 0.4, fontWeight: 300 }}>
                <span style={{ color: '#ef4444', marginRight: '6px' }}>✗</span>
                <span>Advanced Grammarian tracks</span>
              </div>
            </div>

            <Link href="/register" style={{ 
              display: 'block', 
              padding: '16px', 
              border: '1px solid rgba(255,255,255,0.12)', 
              color: '#fff', 
              borderRadius: '12px', 
              textDecoration: 'none', 
              fontWeight: 600,
              fontSize: '1rem',
              background: 'rgba(255,255,255,0.02)',
              transition: 'all 0.3s ease',
              textAlign: 'center',
              boxShadow: '0 4px 15px rgba(0,0,0,0.1)',
              zIndex: 2,
              letterSpacing: '0.3px'
            }} onMouseEnter={(e) => { e.currentTarget.style.background = 'rgba(255,255,255,0.08)'; e.currentTarget.style.borderColor = 'rgba(255,255,255,0.25)'; }} onMouseLeave={(e) => { e.currentTarget.style.background = 'rgba(255,255,255,0.02)'; e.currentTarget.style.borderColor = 'rgba(255,255,255,0.12)'; }}>
              Get Started Free
            </Link>
          </div>

          {/* CARD 2: GOLD PLAN */}
          <div className="sub-card" style={{ animationDelay: '0.2s' }}>
            <div className="card-shimmer-overlay"></div>
            
            <div style={{ textAlign: 'left', marginBottom: '25px', zIndex: 2 }}>
              <div style={{ fontSize: '0.8rem', fontWeight: 500, textTransform: 'uppercase', color: '#f26422', letterSpacing: '1.5px' }}>Intermediate Mastery</div>
              <h3 style={{ fontSize: '1.9rem', fontWeight: 700, marginTop: '5px', color: '#f26422' }}>Gold Plan</h3>
            </div>
            
            <div style={{ zIndex: 2 }}>
              <div style={{ display: 'flex', alignItems: 'baseline', gap: '8px' }}>
                <span style={{ fontSize: '2.8rem', fontWeight: 700, color: '#fff' }}>
                  {currency}{selectedGold ? getP(selectedGold) : (region === 'INDIA' ? '39' : '3')}
                </span>
              </div>
            </div>

            <div className="price-sub" style={{ zIndex: 2, marginTop: '12px' }}>
              Billed {billingPeriod === 'YEARLY' ? 'Annually' : 'Monthly'}
            </div>

            <div style={{ borderBottom: '1px solid rgba(255,255,255,0.06)', margin: '0 0 25px 0', zIndex: 2 }}></div>

            <div style={{ flex: 1, marginBottom: '35px', zIndex: 2 }}>
              <div className="feature-item">
                <span className="feature-icon">✓</span>
                <span>Full access to curated standard video library</span>
              </div>
              <div className="feature-item">
                <span className="feature-icon">✓</span>
                <span>Comprehensive Sanskrit E-book catalogue</span>
              </div>
              <div className="feature-item">
                <span className="feature-icon">✓</span>
                <span>Guided audio lessons & interactive quizzes</span>
              </div>
              <div className="feature-item" style={{ opacity: 0.4 }}>
                <span style={{ color: '#ef4444', marginRight: '6px' }}>✗</span>
                <span>Premium Live Masterclasses & Certifications</span>
              </div>
            </div>

            {/* DUAL ACTION BUTTONS (INR / USD) */}
            {currentTier === 'GOLD' && !(currentInterval === 'MONTHLY' && billingPeriod === 'YEARLY') ? (
              <div style={{
                width: '100%',
                padding: '14px',
                borderRadius: '12px',
                fontWeight: 600,
                fontSize: '0.88rem',
                background: 'rgba(242, 100, 34, 0.15)',
                border: '1px solid rgba(242, 100, 34, 0.4)',
                color: '#ff8c53',
                textAlign: 'center',
                letterSpacing: '1px'
              }}>
                ✓ YOUR ACTIVE MEMBERSHIP
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', zIndex: 2 }}>
                {(() => {
                  const goldIn = getProrationFor(selectedGold, 'INDIA');
                  const goldUsd = getProrationFor(selectedGold, 'ABROAD');
                  return (
                    <>
                      {region === 'INDIA' && (
                      <button 
                        onClick={() => selectedGold && startUpgradeFlow(selectedGold, 'INDIA')}
                        style={{ 
                          width: '100%',
                          padding: '13px', 
                          border: '1px solid #f26422', 
                          borderRadius: '12px', 
                          fontWeight: 600,
                          fontSize: '0.9rem',
                          background: 'linear-gradient(135deg, rgba(242,100,34,0.2) 0%, rgba(242,100,34,0.05) 100%)',
                          color: '#fff',
                          cursor: 'pointer',
                          transition: 'all 0.3s ease',
                          textAlign: 'center'
                        }} 
                        onMouseEnter={(e) => { e.currentTarget.style.background = '#f26422'; }} 
                        onMouseLeave={(e) => { e.currentTarget.style.background = 'linear-gradient(135deg, rgba(242,100,34,0.2) 0%, rgba(242,100,34,0.05) 100%)'; }}
                      >
                        {goldIn?.isUpgrade
                          ? `Upgrade to Yearly (Pay ₹${goldIn.effectiveDue} Prorated)`
                          : `Pay ₹${selectedGold ? getINRPrice(selectedGold) : '39'}`}
                      </button>
                      )}

                      {region === 'ABROAD' && (
                      <button 
                        onClick={() => selectedGold && startUpgradeFlow(selectedGold, 'ABROAD')}
                        style={{ 
                          width: '100%',
                          padding: '13px', 
                          border: '1px solid #3b82f6', 
                          borderRadius: '12px', 
                          fontWeight: 600,
                          fontSize: '0.9rem',
                          background: 'linear-gradient(135deg, rgba(59,130,246,0.2) 0%, rgba(59,130,246,0.05) 100%)',
                          color: '#60a5fa',
                          cursor: 'pointer',
                          transition: 'all 0.3s ease',
                          textAlign: 'center'
                        }} 
                        onMouseEnter={(e) => { e.currentTarget.style.background = '#3b82f6'; e.currentTarget.style.color = '#fff'; }} 
                        onMouseLeave={(e) => { e.currentTarget.style.background = 'linear-gradient(135deg, rgba(59,130,246,0.2) 0%, rgba(59,130,246,0.05) 100%)'; e.currentTarget.style.color = '#60a5fa'; }}
                      >
                        {goldUsd?.isUpgrade
                          ? `Upgrade to Yearly (Pay $${goldUsd.effectiveDue} Prorated)`
                          : `Pay $${selectedGold ? getUSDPrice(selectedGold) : '3'}`}
                      </button>
                      )}
                    </>
                  );
                })()}
              </div>
            )}
          </div>

          {/* CARD 3: PLATINUM PLAN */}
          <div className="sub-card recommended" style={{ animationDelay: '0.3s' }}>
            <div className="card-shimmer-overlay"></div>
            
            <div style={{ 
              position: 'absolute', 
              top: '-15px', 
              left: '50%', 
              transform: 'translateX(-50%)', 
              background: 'linear-gradient(135deg, #f26422 0%, #ff8c53 100%)', 
              padding: '6px 24px', 
              borderRadius: '20px', 
              fontSize: '0.75rem', 
              fontWeight: 600,
              letterSpacing: '1.5px',
              animation: 'floatBadge 4s infinite ease-in-out',
              boxShadow: '0 8px 20px rgba(242,100,34,0.45)',
              zIndex: 10
            }}>
              RECOMMENDED
            </div>
            
            <div style={{ textAlign: 'left', marginBottom: '25px', zIndex: 2 }}>
              <div style={{ fontSize: '0.8rem', fontWeight: 500, textTransform: 'uppercase', color: '#ff8c53', letterSpacing: '1.5px' }}>Unlimited Authority</div>
              <h3 style={{ fontSize: '1.9rem', fontWeight: 700, marginTop: '5px', color: '#ff8c53' }}>Platinum Plan</h3>
            </div>
            
            <div style={{ zIndex: 2 }}>
              <div style={{ display: 'flex', alignItems: 'baseline', gap: '8px' }}>
                <span style={{ fontSize: '2.8rem', fontWeight: 700, color: '#fff' }}>
                  {currency}{selectedPlatinum ? getP(selectedPlatinum) : (region === 'INDIA' ? '49' : '5')}
                </span>
              </div>
            </div>

            <div className="price-sub" style={{ zIndex: 2, marginTop: '12px' }}>
              Billed {billingPeriod === 'YEARLY' ? 'Annually' : 'Monthly'}
            </div>

            <div style={{ borderBottom: '1px solid rgba(255,255,255,0.06)', margin: '0 0 25px 0', zIndex: 2 }}></div>

            <div style={{ flex: 1, marginBottom: '35px', zIndex: 2 }}>
              <div className="feature-item">
                <span className="feature-icon">✓</span>
                <strong>All-access catalogue (Every Video, Audio, Book)</strong>
              </div>
              <div className="feature-item">
                <span className="feature-icon">✓</span>
                <span>Interactive Sandhi & Grammar Game-Engines</span>
              </div>
              <div className="feature-item">
                <span className="feature-icon">✓</span>
                <span>Authentic Course Completion Certificates</span>
              </div>
              <div className="feature-item">
                <span className="feature-icon">✓</span>
                <span>Priority 1-on-1 Sanskrit Tutor consultation</span>
              </div>
            </div>

            {/* DUAL ACTION BUTTONS (INR / USD) */}
            {currentTier === 'PLATINUM' && !(currentInterval === 'MONTHLY' && billingPeriod === 'YEARLY') ? (
              <div style={{
                width: '100%',
                padding: '14px',
                borderRadius: '12px',
                fontWeight: 600,
                fontSize: '0.88rem',
                background: 'rgba(70, 211, 105, 0.15)',
                border: '1px solid rgba(70, 211, 105, 0.4)',
                color: '#46d369',
                textAlign: 'center',
                letterSpacing: '1px'
              }}>
                ✓ HIGHEST TIER ACTIVE
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', zIndex: 2 }}>
                {(() => {
                  const platIn = getProrationFor(selectedPlatinum, 'INDIA');
                  const platUsd = getProrationFor(selectedPlatinum, 'ABROAD');
                  return (
                    <>
                      {region === 'INDIA' && (
                      <button 
                        onClick={() => selectedPlatinum && startUpgradeFlow(selectedPlatinum, 'INDIA')}
                        style={{ 
                          width: '100%',
                          padding: '13px', 
                          border: 'none', 
                          borderRadius: '12px', 
                          fontWeight: 600,
                          fontSize: '0.9rem',
                          background: 'linear-gradient(135deg, #f26422 0%, #ff8c53 100%)',
                          color: '#fff',
                          cursor: 'pointer',
                          transition: 'all 0.3s ease',
                          textAlign: 'center',
                          boxShadow: '0 4px 15px rgba(242,100,34,0.3)'
                        }} 
                        onMouseEnter={(e) => { e.currentTarget.style.transform = 'scale(1.02)'; }} 
                        onMouseLeave={(e) => { e.currentTarget.style.transform = 'scale(1)'; }}
                      >
                        {platIn?.isUpgrade
                          ? `Upgrade to Platinum (Pay ₹${platIn.effectiveDue} Prorated)`
                          : `Pay ₹${selectedPlatinum ? getINRPrice(selectedPlatinum) : '490'}`}
                      </button>
                      )}

                      {region === 'ABROAD' && (
                      <button 
                        onClick={() => selectedPlatinum && startUpgradeFlow(selectedPlatinum, 'ABROAD')}
                        style={{ 
                          width: '100%',
                          padding: '13px', 
                          border: '1px solid #3b82f6', 
                          borderRadius: '12px', 
                          fontWeight: 600,
                          fontSize: '0.9rem',
                          background: 'linear-gradient(135deg, rgba(59,130,246,0.3) 0%, rgba(59,130,246,0.1) 100%)',
                          color: '#93c5fd',
                          cursor: 'pointer',
                          transition: 'all 0.3s ease',
                          textAlign: 'center'
                        }} 
                        onMouseEnter={(e) => { e.currentTarget.style.background = '#3b82f6'; e.currentTarget.style.color = '#fff'; }} 
                        onMouseLeave={(e) => { e.currentTarget.style.background = 'linear-gradient(135deg, rgba(59,130,246,0.3) 0%, rgba(59,130,246,0.1) 100%)'; e.currentTarget.style.color = '#93c5fd'; }}
                      >
                        {platUsd?.isUpgrade
                          ? `Upgrade to Platinum (Pay $${platUsd.effectiveDue} Prorated)`
                          : `Pay $${selectedPlatinum ? getUSDPrice(selectedPlatinum) : '50'}`}
                      </button>
                      )}
                    </>
                  );
                })()}
              </div>
            )}
          </div>

        </div>

        {/* Gift / Voucher Code Redemption Box */}
        <GiftVoucherBox
          isLoggedIn={Boolean(currentUser?.id)}
          autoRenewActive={Boolean(currentUser?.razorpaySubscriptionId?.startsWith('sub_'))}
          currentPlan={currentTier}
        />

        {/* Individual Paid Products Section */}
        {paidCourses.length > 0 && (
          <div style={{ marginTop: '80px', animation: 'fadeIn 1s ease' }}>
            <div style={{ textAlign: 'center', marginBottom: '45px' }}>
              <span style={{
                background: 'rgba(242, 100, 34, 0.1)',
                color: '#f26422',
                padding: '6px 18px',
                borderRadius: '20px',
                fontSize: '0.75rem',
                fontWeight: 600,
                textTransform: 'uppercase',
                letterSpacing: '2px',
                display: 'inline-block',
                marginBottom: '15px',
                border: '1px solid rgba(242, 100, 34, 0.15)'
              }}>
                Exclusive Learning Material
              </span>
              <h2 style={{ fontSize: '2.4rem', fontWeight: 600, letterSpacing: '-1.5px', marginBottom: '10px' }}>
                Paid Products & Bundles
              </h2>
              <p style={{ color: '#8f98a9', maxWidth: '600px', margin: '0 auto', fontSize: '1.05rem', lineHeight: '1.6' }}>
                Get absolute lifetime access to these specific flagship courses. Secure purchase once, watch forever.
              </p>
            </div>

            <div style={{ 
              display: 'grid', 
              gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', 
              gap: '25px',
              marginBottom: '40px'
            }}>
              {paidCourses.map((course) => {
                const isOwned = currentUser?.purchases?.some((p: any) => p.courseId === course.id && !p.accessRevoked) || false;
                const price = course.price || 299;
                const priceStr = region === 'INDIA' ? `₹${price}` : `$${(price / 80).toFixed(0)}`;

                return (
                  <div key={course.id} className="sub-card" style={{ padding: '25px', display: 'flex', flexDirection: 'column', height: '100%' }}>
                    <div style={{ position: 'relative', width: '100%', aspectRatio: '16/9', borderRadius: '12px', overflow: 'hidden', marginBottom: '20px', border: '1px solid rgba(255,255,255,0.05)' }}>
                      <img src={course.thumbnailUrl || '/assets/Ayodhyakanda.jpg'} alt={course.title} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                      <div style={{ position: 'absolute', top: '10px', left: '10px', background: '#f26422', color: '#fff', fontSize: '0.65rem', fontWeight: 600, padding: '4px 8px', borderRadius: '4px', letterSpacing: '0.5px' }}>
                        PAID PRODUCT
                      </div>
                    </div>

                    <h3 style={{ fontSize: '1.25rem', fontWeight: 600, color: '#fff', marginBottom: '8px', wordBreak: 'break-word' }}>{course.title}</h3>
                    <p style={{ color: '#8f98a9', fontSize: '0.9rem', lineHeight: '1.5', flex: 1, marginBottom: '20px', display: '-webkit-box', WebkitLineClamp: 3, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
                      {realDescription(course.description) || 'Exclusive deep-dive course module with detailed lectures, chanting books, and completion certificates.'}
                    </p>

                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: 'auto', borderTop: '1px solid rgba(255,255,255,0.06)', paddingTop: '15px' }}>
                      <div>
                        <div style={{ fontSize: '0.75rem', color: '#8f98a9' }}>One-time Buy</div>
                        <div style={{ fontSize: '1.4rem', fontWeight: 600, color: '#fff' }}>{priceStr}</div>
                      </div>
                      
                      {isOwned ? (
                        <Link href={`/watch/${course.id}`} style={{ background: '#22c55e', color: '#fff', textDecoration: 'none', padding: '10px 20px', borderRadius: '10px', fontSize: '0.85rem', fontWeight: 'bold', boxShadow: '0 4px 12px rgba(34,197,94,0.3)' }}>
                          Stream Now
                        </Link>
                      ) : (
                        <Link href={`/checkout/${course.id}`} style={{ background: 'linear-gradient(135deg, #f26422 0%, #ff8c53 100%)', color: '#fff', textDecoration: 'none', padding: '10px 20px', borderRadius: '10px', fontSize: '0.85rem', fontWeight: 'bold', boxShadow: '0 4px 12px rgba(242,100,34,0.3)' }}>
                          Buy Lifetime
                        </Link>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Feature Comparison Matrix Table */}
        <div style={{ 
          marginTop: '90px', 
          textAlign: 'center',
          animation: 'fadeIn 1s ease'
        }}>
          <h2 style={{ fontSize: 'clamp(1.85rem, 3.2vw, 2.4rem)', fontWeight: 700, marginBottom: '12px', letterSpacing: '-0.5px' }}>Feature Comparison</h2>
          <p style={{ color: '#8f98a9', marginBottom: '36px', fontSize: '1rem', fontWeight: 300 }}>Compare plan benefits clearly to pick the membership tailored for your learning pace.</p>
          
          <div style={{ 
            background: 'rgba(10, 18, 32, 0.55)', 
            backdropFilter: 'blur(20px)', 
            border: '1px solid rgba(255,255,255,0.08)', 
            borderRadius: '20px', 
            overflowX: 'auto',
            boxShadow: '0 20px 40px rgba(0,0,0,0.35)'
          }}>
            <table className="matrix-table">
              <colgroup>
                <col style={{ width: '28%' }} />
                <col style={{ width: '24%' }} />
                <col style={{ width: '24%' }} />
                <col style={{ width: '24%' }} />
              </colgroup>
              <thead>
                <tr>
                  <th>
                    <div style={{ fontSize: '0.98rem', fontWeight: 700, color: '#fff' }}>Features &amp; Access</div>
                    <div style={{ fontSize: '0.75rem', fontWeight: 400, color: '#8f98a9', marginTop: '3px' }}>Included benefits by tier</div>
                  </th>
                  <th>
                    <div style={{ fontSize: '0.98rem', fontWeight: 700, color: '#e2e8f0' }}>Free Path</div>
                    <div style={{ fontSize: '0.75rem', fontWeight: 400, color: '#8f98a9', marginTop: '3px' }}>Starter Access</div>
                  </th>
                  <th>
                    <div style={{ fontSize: '0.98rem', fontWeight: 700, color: '#f26422' }}>Gold Plan</div>
                    <div style={{ fontSize: '0.75rem', fontWeight: 400, color: '#8f98a9', marginTop: '3px' }}>Standard Mastery</div>
                  </th>
                  <th className="matrix-col-platinum">
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                      <span style={{ fontSize: '0.98rem', fontWeight: 700, color: '#ff8c53' }}>Platinum Plan</span>
                      <span style={{ background: 'rgba(242,100,34,0.22)', color: '#ffb380', fontSize: '0.65rem', fontWeight: 700, padding: '2px 8px', borderRadius: '999px', letterSpacing: '0.5px' }}>BEST VALUE</span>
                    </div>
                    <div style={{ fontSize: '0.75rem', fontWeight: 400, color: '#cbd5e1', marginTop: '3px' }}>Complete Authority</div>
                  </th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td className="matrix-feature-name">Sanskrit Video Lectures</td>
                  <td><div className="matrix-cell"><span className="matrix-icon-yes">✓</span><span>Select introductory lectures</span></div></td>
                  <td><div className="matrix-cell"><span className="matrix-icon-yes">✓</span><span>Hand-picked free courses</span></div></td>
                  <td className="matrix-col-platinum"><div className="matrix-cell"><span className="matrix-icon-yes">✓</span><span style={{ fontWeight: 600 }}>All videos &amp; masterclasses</span></div></td>
                </tr>
                <tr>
                  <td className="matrix-feature-name">E-Books &amp; Chanting Manuals</td>
                  <td><div className="matrix-cell"><span className="matrix-icon-yes">✓</span><span>Select free e-books</span></div></td>
                  <td><div className="matrix-cell"><span className="matrix-icon-yes">✓</span><span>50+ digital e-books</span></div></td>
                  <td className="matrix-col-platinum"><div className="matrix-cell"><span className="matrix-icon-yes">✓</span><span style={{ fontWeight: 600 }}>Unlimited catalogue access</span></div></td>
                </tr>
                <tr>
                  <td className="matrix-feature-name">Audiobooks &amp; Podcasts</td>
                  <td><div className="matrix-cell"><span className="matrix-icon-yes">✓</span><span>Public podcast streams</span></div></td>
                  <td><div className="matrix-cell"><span className="matrix-icon-yes">✓</span><span>Guided audio lessons</span></div></td>
                  <td className="matrix-col-platinum"><div className="matrix-cell"><span className="matrix-icon-yes">✓</span><span style={{ fontWeight: 600 }}>Full audio &amp; podcast library</span></div></td>
                </tr>
                <tr>
                  <td className="matrix-feature-name">Interactive Grammar Games</td>
                  <td><div className="matrix-cell"><span className="matrix-icon-yes">✓</span><span>Basic vocabulary games</span></div></td>
                  <td><div className="matrix-cell"><span className="matrix-icon-yes">✓</span><span>Standard practice modes</span></div></td>
                  <td className="matrix-col-platinum"><div className="matrix-cell"><span className="matrix-icon-yes">✓</span><span style={{ fontWeight: 600 }}>Sandbox &amp; arcade engines</span></div></td>
                </tr>
                <tr>
                  <td className="matrix-feature-name">Quizzes &amp; Progress Tracking</td>
                  <td><div className="matrix-cell matrix-text-muted"><span className="matrix-icon-no">✗</span><span>Not included</span></div></td>
                  <td><div className="matrix-cell"><span className="matrix-icon-yes">✓</span><span>Standard dashboard metrics</span></div></td>
                  <td className="matrix-col-platinum"><div className="matrix-cell"><span className="matrix-icon-yes">✓</span><span style={{ fontWeight: 600 }}>Full syllabus analytics</span></div></td>
                </tr>
                <tr>
                  <td className="matrix-feature-name">Completion Certificates</td>
                  <td><div className="matrix-cell"><span className="matrix-icon-yes">✓</span><span>On free courses you complete</span></div></td>
                  <td><div className="matrix-cell"><span className="matrix-icon-yes">✓</span><span>On Gold courses you complete</span></div></td>
                  <td className="matrix-col-platinum"><div className="matrix-cell"><span className="matrix-icon-yes">✓</span><span style={{ fontWeight: 600 }}>Verified certificates on every course</span></div></td>
                </tr>
                <tr>
                  <td className="matrix-feature-name">Tutor Consultation &amp; Support</td>
                  <td><div className="matrix-cell matrix-text-muted"><span className="matrix-icon-no">✗</span><span>Standard help center</span></div></td>
                  <td><div className="matrix-cell matrix-text-muted"><span className="matrix-icon-no">✗</span><span>Standard help center</span></div></td>
                  <td className="matrix-col-platinum"><div className="matrix-cell"><span className="matrix-icon-yes">✓</span><span style={{ fontWeight: 600 }}>Priority 1-on-1 tutor chat</span></div></td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        {/* ============================================ */}
        {/* INTERACTIVE PRORATION CALCULATOR MODAL      */}
        {/* ============================================ */}
        {isCalculating && targetPlan && (
          <div style={{ 
            position: 'fixed', inset: 0, 
            background: 'rgba(2, 7, 16, 0.85)', backdropFilter: 'blur(12px)', 
            display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 99999,
            padding: '12px'
          }}>
            <div style={{ 
              background: '#0a1220', 
              width: '100%', 
              maxWidth: '560px', 
              maxHeight: 'calc(100dvh - 24px)',
              overflowY: 'auto',
              overscrollBehavior: 'contain',
              borderRadius: 'clamp(16px, 3vw, 24px)', 
              border: '1px solid rgba(255,255,255,0.08)', 
              padding: 'clamp(18px, 4vw, 32px)', 
              boxShadow: '0 30px 60px rgba(0,0,0,0.6)', 
              animation: 'slideUp 0.4s cubic-bezier(0.165, 0.84, 0.44, 1)' 
            }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', marginBottom: '20px' }}>
                 <h2 style={{ fontSize: 'clamp(1.2rem, 4vw, 1.6rem)', fontWeight: 600, margin: 0, background: 'linear-gradient(135deg, #fff 0%, #a5b4fc 100%)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent' }}>Confirm Your Upgrade</h2>
                 <button type="button" aria-label="Close modal" onClick={() => setIsCalculating(false)} style={{ flexShrink: 0, width: '34px', height: '34px', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'rgba(255,255,255,0.12)', border: '1px solid rgba(255,255,255,0.2)', color: '#fff', cursor: 'pointer', fontSize: '1rem', borderRadius: '50%' }} onMouseEnter={(e)=>e.currentTarget.style.background='rgba(255,255,255,0.2)'} onMouseLeave={(e)=>e.currentTarget.style.background='rgba(255,255,255,0.12)'}>✕</button>
              </div>

              <div style={{ background: 'rgba(242,100,34,0.05)', padding: '18px', borderRadius: '16px', marginBottom: '25px', border: '1px solid rgba(242,100,34,0.15)' }}>
                 <div style={{ fontSize: '0.75rem', color: '#ff8c53', fontWeight: 600, letterSpacing: '1.5px' }}>PRORATED ACCOUNT ALIGNMENT</div>
                 <div style={{ display: 'flex', alignItems: 'center', gap: '15px', marginTop: '8px', fontSize: '1.25rem', fontWeight: 600 }}>
                    <span style={{ color: '#8f98a9' }}>{currentTier}</span> 
                    <span style={{ color: '#444' }}>→</span> 
                    <span style={{ color: '#f26422' }}>{targetPlan.name} ({targetPlan.interval})</span>
                 </div>
              </div>

              {/* Progress lifecycle simulation */}
              <div style={{ marginBottom: '30px' }}>
                 <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.85rem', color: '#8f98a9', marginBottom: '10px' }}>
                    <span>Active Plan Days Consumed:</span>
                    <strong style={{ color: '#22c55e' }}>{calc.daysUsed} Days ({calc.remainingDays} days left)</strong>
                 </div>
                 
                 <div style={{ width: '100%', height: '6px', background: 'rgba(255,255,255,0.08)', borderRadius: '10px', overflow: 'hidden' }}>
                    <div style={{ 
                       height: '100%', 
                       width: `${Math.min(100, (calc.daysUsed / Math.max(1, calc.currentDays)) * 100)}%`,
                       background: 'linear-gradient(90deg, #f26422, #ff8c53)',
                       borderRadius: '10px'
                    }}></div>
                 </div>
              </div>

              {/* Numerical breakdown */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '14px', background: 'rgba(0,0,0,0.25)', padding: '24px', borderRadius: '16px', border: '1px solid rgba(255,255,255,0.05)' }}>
                 <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <h4 style={{ fontSize: '0.75rem', color: '#8f98a9', letterSpacing: '1.5px', textTransform: 'uppercase', margin: 0 }}>Adjustment Ledger</h4>
                    {calc.isUpgrade && (
                      <span style={{ fontSize: '0.72rem', background: 'rgba(34,197,94,0.15)', color: '#22c55e', border: '1px solid rgba(34,197,94,0.3)', padding: '2px 8px', borderRadius: '6px', fontWeight: 600 }}>
                        UPGRADE DIFFERENCE ONLY
                      </span>
                    )}
                 </div>

                 {/* UPGRADE MODE SELECTOR */}
                 {calc.isUpgrade && (
                   <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', background: 'rgba(255,255,255,0.04)', padding: '4px', borderRadius: '10px' }}>
                     <button
                       type="button"
                       onClick={() => { setPricingMode('PRORATED'); setSubData(null); }}
                       style={{
                         padding: '8px 10px',
                         borderRadius: '8px',
                         border: 'none',
                         fontSize: '0.78rem',
                         fontWeight: 600,
                         cursor: 'pointer',
                         background: pricingMode === 'PRORATED' ? '#f26422' : 'transparent',
                         color: '#fff',
                         transition: 'all 0.2s',
                         textAlign: 'center'
                       }}
                     >
                       ⏱️ Daily Prorated ({currency}{calc.netDue})
                     </button>
                     <button
                       type="button"
                       onClick={() => { setPricingMode('FLAT'); setSubData(null); }}
                       style={{
                         padding: '8px 10px',
                         borderRadius: '8px',
                         border: 'none',
                         fontSize: '0.78rem',
                         fontWeight: 600,
                         cursor: 'pointer',
                         background: pricingMode === 'FLAT' ? '#f26422' : 'transparent',
                         color: '#fff',
                         transition: 'all 0.2s',
                         textAlign: 'center'
                       }}
                     >
                       ⚡ Flat Difference ({currency}{calc.flatDifference})
                     </button>
                   </div>
                 )}
                 
                 <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.9rem' }}>
                    <span style={{ color: '#8f98a9' }}>New Plan Rate</span>
                    <span>{currency}{calc.dailyNew} / day</span>
                 </div>

                 <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.9rem' }}>
                    <span style={{ color: '#8f98a9' }}>Remaining Cycle Duration</span>
                    <span>{calc.remainingDays} days</span>
                 </div>

                 <div style={{ borderBottom: '1px solid rgba(255,255,255,0.06)' }}></div>

                 <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.9rem' }}>
                    <span style={{ color: '#8f98a9' }}>New Cycle Share</span>
                    <span style={{ color: '#fff', fontWeight: 600 }}>{currency}{calc.newProRatedCost}</span>
                 </div>

                 <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.9rem' }}>
                    <span style={{ color: '#22c55e' }}>Unused Balance Credit (refunded)</span>
                    <span style={{ color: '#22c55e', fontWeight: 600 }}>- {currency}{calc.unusedCredit}</span>
                 </div>

                 <div style={{ 
                   marginTop: '10px', 
                   padding: '16px', 
                   background: 'linear-gradient(135deg, rgba(242,100,34,0.15) 0%, rgba(255,140,83,0.05) 100%)', 
                   borderRadius: '12px', 
                   border: '1px solid rgba(242,100,34,0.25)', 
                   display: 'flex', 
                   justifyContent: 'space-between', 
                   alignItems: 'center' 
                 }}>
                    <div>
                       <div style={{ fontSize: '0.8rem', color: '#8f98a9', fontWeight: 600 }}>
                         {calc.isUpgrade ? 'Due Today (Prorated Mandate Setup)' : 'Net Charge Due'}
                       </div>
                       <div style={{ fontSize: '0.7rem', color: '#6b7280' }}>
                         {calc.isUpgrade
                           ? `Auto-renews at ${currency}${getP(targetPlan)}/${targetPlan.interval.toLowerCase()} next cycle`
                           : 'Immediate first cycle'}
                       </div>
                    </div>
                    <div style={{ fontSize: '2.2rem', fontWeight: 600, color: '#fff', letterSpacing: '-1px' }}>
                      {appliedOffer && <span style={{ fontSize: '1rem', color: '#8f98a9', textDecoration: 'line-through', marginRight: '8px' }}>{currency}{calc.effectiveDue}</span>}
                      {currency}{dueToday}
                    </div>
                 </div>
              </div>

              {offerEligibleCheckout && (
                <div style={{ marginTop: '18px', background: 'rgba(0,0,0,0.25)', padding: '18px 20px', borderRadius: '16px', border: '1px solid rgba(255,255,255,0.05)' }}>
                  <label htmlFor="coupon-code" style={{ display: 'block', fontSize: '0.75rem', color: '#8f98a9', letterSpacing: '1.5px', textTransform: 'uppercase', marginBottom: '8px' }}>
                    Have a coupon code?
                  </label>
                  {appliedCode ? (
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px' }}>
                      <span style={{ fontFamily: 'monospace', color: '#22c55e', fontWeight: 700 }}>✓ {appliedCode} applied</span>
                      <button type="button" onClick={removeCoupon} style={{ background: 'none', border: '1px solid rgba(255,255,255,0.15)', color: '#ccc', borderRadius: '8px', padding: '6px 12px', cursor: 'pointer' }}>Remove</button>
                    </div>
                  ) : (
                    <form onSubmit={(e) => { e.preventDefault(); applyCoupon(); }} style={{ display: 'flex', gap: '8px' }}>
                      <input
                        id="coupon-code"
                        value={couponInput}
                        onChange={(e) => setCouponInput(e.target.value.toUpperCase().replace(/\s+/g, ''))}
                        placeholder="Enter code"
                        autoComplete="off"
                        style={{ flex: 1, minWidth: 0, padding: '10px 12px', borderRadius: '10px', border: '1px solid rgba(255,255,255,0.15)', background: 'rgba(0,0,0,0.4)', color: '#fff', fontFamily: 'monospace', textTransform: 'uppercase' }}
                      />
                      <button type="submit" disabled={offerChecking || !couponInput.trim()} style={{ padding: '10px 16px', borderRadius: '10px', border: 'none', background: 'var(--primary, #f26422)', color: '#fff', fontWeight: 700, cursor: offerChecking ? 'wait' : 'pointer', opacity: couponInput.trim() ? 1 : 0.6 }}>
                        {offerChecking ? 'Checking…' : 'Apply'}
                      </button>
                    </form>
                  )}
                  {offer?.status === 'error' && (
                    <div role="alert" style={{ marginTop: '8px', color: '#f87171', fontSize: '0.85rem' }}>{offer.message}</div>
                  )}
                  {detectedGiftCode && (
                    <div style={{ marginTop: '10px', background: 'rgba(242, 100, 34, 0.12)', border: '1px solid rgba(242, 100, 34, 0.35)', borderRadius: '10px', padding: '10px 12px', fontSize: '0.82rem', color: '#fed7aa' }}>
                      <div>
                        <strong>{detectedGiftCode}</strong> looks like a Gift Voucher key — activate it directly without paying for a new mandate.
                      </div>
                      <button
                        type="button"
                        onClick={activateDetectedGift}
                        disabled={giftRedeemState?.loading}
                        style={{ marginTop: '8px', padding: '7px 14px', borderRadius: '8px', border: 'none', background: '#f26422', color: '#fff', fontWeight: 700, cursor: 'pointer', fontSize: '0.8rem' }}
                      >
                        {giftRedeemState?.loading ? 'Activating Gift...' : 'Activate Gift Code Now'}
                      </button>
                    </div>
                  )}
                  {giftRedeemState?.error && (
                    <div role="alert" style={{ marginTop: '8px', color: '#f87171', fontSize: '0.85rem' }}>{giftRedeemState.error}</div>
                  )}
                  {giftRedeemState?.plan && (
                    <div style={{ marginTop: '10px', background: 'rgba(34, 197, 94, 0.12)', border: '1px solid rgba(70, 211, 105, 0.35)', borderRadius: '10px', padding: '10px 12px', fontSize: '0.82rem', color: '#86efac' }}>
                      <div>
                        ✓ Activated <strong>{giftRedeemState.durationLabel} {giftRedeemState.plan}</strong>
                        {formatVoucherExpiry(giftRedeemState.planExpiresAt) ? ` (Valid until ${formatVoucherExpiry(giftRedeemState.planExpiresAt)})` : ''}
                      </div>
                      {giftRedeemState.note && <div style={{ color: '#e2e8f0', marginTop: '4px' }}>{giftRedeemState.note}</div>}
                      {giftRedeemState.autoRenewActive && (
                        <div style={{ color: '#ecd29a', marginTop: '6px' }}>
                          {buildVoucherAutoRenewNotice(giftRedeemState.planExpiresAt)}
                        </div>
                      )}
                    </div>
                  )}
                  {appliedOffer && (
                    <div style={{ marginTop: '14px', display: 'flex', flexDirection: 'column', gap: '8px', fontSize: '0.9rem' }}>
                      <div style={{ color: '#c9922a', fontWeight: 600 }}>
                        🎉 ₹{(appliedOffer.listPrice - appliedOffer.discountedPrice).toFixed(2).replace(/\.00$/, '')} off your first {appliedOffer.cycles > 1 ? `${appliedOffer.cycles} ${intervalWord}s` : intervalWord}
                      </div>
                      {appliedOffer.displayText && <div style={{ color: '#8f98a9', fontSize: '0.8rem', marginTop: '-4px' }}>{appliedOffer.displayText}</div>}
                      {appliedOffer.paymentMethod !== 'ANY' && (
                        <div style={{ background: 'rgba(201, 146, 42,0.1)', border: '1px solid rgba(201, 146, 42,0.3)', borderRadius: '8px', padding: '8px 10px', color: '#ecd29a', fontSize: '0.8rem' }}>
                          Pay with <strong>{appliedOffer.paymentMethod === 'CARD' ? 'a card' : 'UPI'}</strong> to get this price. Other payment methods are not eligible for this offer.
                        </div>
                      )}
                      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                        <span style={{ color: '#8f98a9' }}>Normal price</span>
                        <span style={{ textDecoration: 'line-through', color: '#8f98a9' }}>₹{appliedOffer.listPrice.toFixed(2)}/{intervalWord}</span>
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                        <span style={{ color: '#22c55e' }}>Discount</span>
                        <span style={{ color: '#22c55e', fontWeight: 600 }}>- ₹{(appliedOffer.listPrice - appliedOffer.discountedPrice).toFixed(2)}</span>
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 700 }}>
                        <span>You pay</span>
                        <span>
                          ₹{appliedOffer.discountedPrice.toFixed(2)}
                          {appliedOffer.cycles > 1 ? ` for the first ${appliedOffer.cycles} ${intervalWord}s` : ` for the first ${intervalWord}`}
                        </span>
                      </div>
                      <div style={{ color: '#8f98a9', fontSize: '0.78rem', lineHeight: 1.5 }}>
                        Then ₹{appliedOffer.listPrice.toFixed(2)}/{intervalWord} automatically until you cancel. Your UPI/card mandate is set up for up to ₹{appliedOffer.listPrice.toFixed(2)} per {intervalWord}.
                      </div>
                    </div>
                  )}
                </div>
              )}

              {subData && subData.success ? (
                 <div style={{ marginTop: '25px' }}>
                   {/* Billing address is mandatory: the invoice's Place of Supply comes from it */}
                   <BillingAddressGate currency={region === 'INDIA' ? 'INR' : 'USD'} initialAddress={currentUser}>
                     <RazorpayCheckoutButton 
                       amount={typeof subData.amount === 'number' ? subData.amount : (parseFloat(dueToday) > 0 ? parseFloat(dueToday) : 1)}
                       currency={region === 'INDIA' ? 'INR' : 'USD'}
                       name={`Vyoma ${targetPlan.name} ${calc.isUpgrade ? 'Upgrade Mandate' : 'Plan'}`}
                       description={calc.isUpgrade
                         ? `Pay ${currency}${calc.effectiveDue} today • Auto-renews ${currency}${getP(targetPlan)}/${targetPlan.interval.toLowerCase()}`
                         : subData.offer
                           ? `₹${subData.offer.discountedPrice} for ${subData.offer.cycles} ${intervalWord}${subData.offer.cycles > 1 ? 's' : ''}, then ₹${subData.offer.listPrice}/${intervalWord}`
                           : `Auto-renewing ${targetPlan.interval} mandate`}
                       subscriptionId={subData.subscriptionId}
                       analyticsItem={{ item_id: `${targetPlan.name}_${targetPlan.interval}`, item_name: `${targetPlan.name} ${targetPlan.interval}`, item_category: 'subscription', item_variant: calc.isUpgrade ? 'upgrade' : 'new' }}
                       publicKey={subData.publicKey as string}
                       prefill={{
                         name: currentUser?.name || '',
                         email: currentUser?.email || '',
                         contact: currentUser?.phone || ''
                       }}
                       onSuccess={handleSuccess}
                       onError={(err: any) => console.error("Payment failed", err)}
                       buttonText={calc.isUpgrade 
                         ? `💳 PAY ${currency}${calc.effectiveDue} & ACTIVATE AUTO-MANDATE` 
                         : `CONFIRM MANDATE & ACTIVATE (${currency}${typeof subData.amount === 'number' ? subData.amount.toFixed(2) : dueToday})`}
                     />
                   </BillingAddressGate>
                 </div>
              ) : (
                 <button onClick={handleAuthorize} disabled={isInitializing} style={{ width: '100%', marginTop: '25px', padding: '16px', background: isInitializing ? '#374151' : 'linear-gradient(135deg, #f26422 0%, #ff8c53 100%)', color: '#fff', border: 'none', borderRadius: '12px', fontWeight: 600, fontSize: '1.05rem', cursor: isInitializing ? 'wait' : 'pointer', boxShadow: '0 8px 25px rgba(242,100,34,0.2)', transition: 'all 0.3s' }}>
                   {isInitializing 
                     ? 'INITIATING AUTO-MANDATE...' 
                     : calc.isUpgrade 
                       ? `AUTHORIZE UPGRADE MANDATE (${currency}${calc.effectiveDue} TODAY)` 
                       : `AUTHORIZE DIRECT DEBIT (${currency}${dueToday})`}
                 </button>
              )}
            </div>
          </div>
        )}

      </main>
    </div>
  );
}
