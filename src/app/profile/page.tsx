import prisma from '@/lib/prisma';
import NavBar from '@/app/components/NavBar';
import AvatarUploader from '@/app/components/AvatarUploader';
import ReferralLinkBox from '@/app/components/ReferralLinkBox';
import ProfileNotifications from './ProfileNotifications';
import { getSystemSettingsMap } from '@/lib/settings';
import { revalidatePath } from 'next/cache';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getCurrentUser } from '@/lib/auth';
import AutoRenewControl from './AutoRenewControl';
import { validatePhone } from '@/lib/phoneValidation';
import SkillConstellation from './SkillConstellation';
import SanskritStreakWidget from '@/app/components/SanskritStreakWidget';
import { getUserGamificationStats } from '@/app/actions/gamification';
import OfflineDownloadsManager from './OfflineDownloadsManager';
import ProfileQuickNav from './ProfileQuickNav';
import ProfileLogoutButton from './ProfileLogoutButton';
import ProfileDossierForm from './ProfileDossierForm';
import ProfileEmailPreferences from './ProfileEmailPreferences';
import { syncContact } from '@/lib/mailmodo';
import { formatWatchDuration } from '@/lib/timestamps';
import { getPlanCycleSummary } from '@/lib/access';

// Rendered per request (as before): the root layout no longer forces dynamic rendering, and this
// page reads the database, which is not available at build time. Opt in to caching deliberately.
export const dynamic = 'force-dynamic';

export default async function ProfilePage() {
  // 1. Fetch user context & in-memory settings in parallel
  const [user, settingsMap] = await Promise.all([
    getCurrentUser(),
    getSystemSettingsMap(),
  ]);
  if (!user) {
    redirect('/login');
  }

  const pushAvailable =
    Boolean(settingsMap.get('ONESIGNAL_APP_ID')) &&
    Boolean(settingsMap.get('ONESIGNAL_API_KEY'));

  const nVal = settingsMap.get('COINS_NAME_REWARD');
  const pVal = settingsMap.get('COINS_PROFILE_REWARD');
  const rVal = settingsMap.get('FEATURE_KNOWLEDGE_ROADMAP');
  const sVal = settingsMap.get('FEATURE_GAMIFICATION_STREAKS');
  const uiCoinsNameReward = nVal !== undefined ? parseInt(nVal, 10) || 0 : 1;
  const uiCoinsProfileReward = pVal !== undefined ? parseInt(pVal, 10) || 0 : 10;
  const roadmapEnabled = rVal === 'true';
  const streaksEnabled = sVal !== undefined ? sVal === 'true' : true;

  if (user.name && user.name.trim() !== '' && !user.nameRewardGiven) {
    prisma.user
      .update({
        where: { id: user.id },
        data: {
          coins: { increment: uiCoinsNameReward },
          nameRewardGiven: true,
        },
      })
      .catch(() => {});
    user.nameRewardGiven = true;
    user.coins += uiCoinsNameReward;
  }

  // 2. Subscription Lifetime Tracker
  const planSummary = getPlanCycleSummary(user);
  // Paid plans count down remaining days; free accounts display "Free Plan" instead of "N/A".
  function getDaysRemaining() {
    if (!planSummary.isPaid) return 'Free Plan';
    return planSummary.expired ? 'Expired' : `${planSummary.remainingDays} Days Remaining`;
  }
  const fmtPlanDate = (d: Date | null) =>
    d
      ? d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' })
      : '—';

  // 3. Parallelize referrals, tiers, and academic analytics queries
  const [referralsCount, earnedRewards, rawTiers, userProgress] = await Promise.all([
    prisma.referral.count({ where: { referrerId: user.id } }),
    prisma.referralReward.findMany({ where: { userId: user.id } }),
    prisma.referralTier.findMany({ orderBy: { referralsRequired: 'asc' } }),
    prisma.progress.findMany({
      where: { userId: user.id },
      select: {
        episodeId: true,
        completed: true,
        updatedAt: true,
        episode: {
          select: {
            course: {
              select: {
                id: true,
                title: true,
                thumbnailUrl: true,
                accessLevel: true,
                contentType: true,
                roadmapOrder: true,
                imageAlt: true,
              },
            },
          },
        },
      },
      orderBy: { updatedAt: 'desc' },
    }),
  ]);

  const tiers = rawTiers.length > 0
    ? rawTiers
    : ([
        { referralsRequired: 50, rewardName: 'Vyoma Diaries' },
        { referralsRequired: 100, rewardName: '200rs Voucher for product purchase in digitalsanskritguru.com' },
        { referralsRequired: 150, rewardName: 'Vyoma T-shirt as reward' },
        { referralsRequired: 200, rewardName: 'Sanskrit Copper Water Bottle' },
        { referralsRequired: 250, rewardName: 'Vyoma Premium Leather Satchel' },
        { referralsRequired: 500, rewardName: 'Lifetime Free Gold Access Voucher' },
      ] as any[]);

  // Construct hash-map grouping watched items by parent courses
  const activeMap: Record<string, {
    course: any;
    watchedCount: number;
    completedCount: number;
    lastEpId: string;
    lastWatchedAt: Date;
  }> = {};

  for (const prog of userProgress) {
    if (!prog.episode?.course) continue;
    const cId = prog.episode.course.id;
    if (!activeMap[cId]) {
      activeMap[cId] = {
        course: prog.episode.course,
        watchedCount: 0,
        completedCount: 0,
        lastEpId: prog.episodeId,
        lastWatchedAt: prog.updatedAt
      };
    }
    activeMap[cId].watchedCount++;
    if (prog.completed) {
      activeMap[cId].completedCount++;
    }
  }

  const rawActive = Object.values(activeMap);
  const activeIds = rawActive.map(ra => ra.course.id);

  // Query standard curriculum sizes to compute true completions
  const dbCourseVolume = await prisma.course.findMany({
    where: { id: { in: activeIds } },
    include: {
      _count: { select: { episodes: true } }
    }
  });

  // Enrich active syllabi with accurate visual tracks and states
  const activeSyllabi = rawActive.map(ra => {
    const meta = dbCourseVolume.find(db => db.id === ra.course.id);
    const total = meta?._count?.episodes || 1;
    const percent = Math.min(100, Math.round((ra.completedCount / total) * 100));
    return { ...ra, totalEpisodes: total, percent };
  });

  activeSyllabi.sort((a, b) => (a.course.roadmapOrder || 0) - (b.course.roadmapOrder || 0));
  // Continue Watching shelf: latest watched first (the roadmap above keeps its curriculum order)
  const recentSyllabi = [...activeSyllabi].sort((a, b) => new Date(b.lastWatchedAt).getTime() - new Date(a.lastWatchedAt).getTime());

  // Dynamic Global Counters for Analytics Strip
  const totalUnitsCompleted = userProgress.filter(p => p.completed).length;
  const completedCoursesCount = activeSyllabi.filter(c => c.percent >= 95).length;

  // 4. SERVER ACTIONS
  async function updateProfile(fd: FormData) {
    "use server";
    const name = fd.get('name') as string;
    const phone = fd.get('phone') as string;
    const address = fd.get('address') as string;
    const city = ((fd.get('city') as string) || '').trim() || null;
    const rawStateCode = ((fd.get('stateCode') as string) || '').trim();
    const zipCode = ((fd.get('zipCode') as string) || '').trim() || null;
    const rawGstin = ((fd.get('gstin') as string) || '').trim();
    const gender = fd.get('gender') as string;
    const age = parseInt(fd.get('age') as string) || null;
    const interests = fd.get('interests') as string;
    const avatarUrl = fd.get('avatarUrl') as string;

    // Validate & format phone number (10 to 15 digits, no dummy numbers like 0000000000)
    const phoneCheck = validatePhone(phone);
    if (!phoneCheck.isValid) {
      return { success: false, error: phoneCheck.error };
    }
    const validatedPhone = phoneCheck.normalized;
    const isPhoneValid = validatedPhone !== null;

    const { isValidIndianGstin, normalizeGstin, extractStateFromGstin, findGstState } = await import('@/lib/invoice');
    const cleanGstin = normalizeGstin(rawGstin);
    if (cleanGstin && !isValidIndianGstin(cleanGstin)) {
      return {
        success: false,
        error: 'Invalid GSTIN format. Must be 15 characters (e.g. 29AAECV2657F1Z4).',
      };
    }
    const matchedState =
      extractStateFromGstin(cleanGstin) ||
      findGstState(rawStateCode);

    const freshUser = await prisma.user.findUnique({ where: { id: user!.id } });
    if (!freshUser) return { success: false, error: 'User account not found. Please log in again.' };

    let coinsToAdd = 0;
    let nameRewardGiven = freshUser.nameRewardGiven;
    let profileRewardGiven = freshUser.profileRewardGiven;

    let coinsNameReward = 1;
    let coinsProfileReward = 10;
    try {
      const nSetting = await prisma.systemSetting.findUnique({ where: { key: 'COINS_NAME_REWARD' } });
      if (nSetting) coinsNameReward = parseInt(nSetting.value) || 0;

      const pSetting = await prisma.systemSetting.findUnique({ where: { key: 'COINS_PROFILE_REWARD' } });
      if (pSetting) coinsProfileReward = parseInt(pSetting.value) || 0;
    } catch (e) {}

    const effectiveName = (name && name.trim() !== '') ? name.trim() : (freshUser.name && freshUser.name.trim() !== '' ? freshUser.name.trim() : '');

    if (effectiveName !== '' && !nameRewardGiven) {
      coinsToAdd += coinsNameReward;
      nameRewardGiven = true;
    }

    const isProfileFull = !!(
      name && name.trim() !== '' &&
      isPhoneValid &&
      address && address.trim() !== '' &&
      gender && gender.trim() !== '' &&
      age !== null &&
      interests && interests.trim() !== '' &&
      avatarUrl && avatarUrl.trim() !== ''
    );

    if (isProfileFull && !profileRewardGiven) {
      coinsToAdd += coinsProfileReward;
      profileRewardGiven = true;
    }

    const resolvedCountry =
      matchedState?.code === '96'
        ? (!freshUser.country || freshUser.country === 'IN' || freshUser.country === 'INDIA' ? 'INTL' : freshUser.country)
        : matchedState && matchedState.code !== '96' && freshUser.country === 'INTL'
          ? 'IN'
          : undefined;

    await prisma.user.update({
      where: { id: user!.id },
      data: { 
        name, 
        phone: validatedPhone || (freshUser.phone ?? null),
        address,
        city,
        zipCode,
        state: matchedState ? matchedState.name : null,
        stateCode: matchedState ? matchedState.code : null,
        ...(resolvedCountry ? { country: resolvedCountry } : {}),
        gstin: cleanGstin || null,
        gender, 
        age, 
        interests, 
        avatarUrl,
        coins: { increment: coinsToAdd },
        nameRewardGiven,
        profileRewardGiven
      }
    });
    const { invalidateFinancialLedgerCache } = await import('@/lib/financial-ledger');
    invalidateFinancialLedgerCache();
    syncContact(user!.id);
    revalidatePath('/profile');
    return { success: true };
  }

  async function redeemCoins() {
    "use server";
    const freshUser = await getCurrentUser();
    if (!freshUser || freshUser.coins < 1000) return;

    const userInDb = await prisma.user.findUnique({ where: { id: freshUser.id } });
    if (!userInDb || userInDb.coins < 1000) return;

    const now = new Date();
    let baseTime = now.getTime();
    if (userInDb.planExpiresAt && new Date(userInDb.planExpiresAt).getTime() > now.getTime()) {
      baseTime = new Date(userInDb.planExpiresAt).getTime();
    }
    const newExpiry = new Date(baseTime + 365 * 24 * 60 * 60 * 1000);

    // Prevent downgrading an existing PLATINUM user to GOLD (Bug #49 fix)
    const targetPlan = userInDb.plan === 'PLATINUM' ? 'PLATINUM' : 'GOLD';

    // Atomic conditional decrement to eliminate double-redeem race condition
    await prisma.user.updateMany({
      where: { id: freshUser.id, coins: { gte: 1000 } },
      data: {
        coins: { decrement: 1000 },
        plan: targetPlan,
        planInterval: 'YEARLY',
        planStartedAt: now,
        planExpiresAt: newExpiry
      }
    });
    revalidatePath('/profile');
  }

  // Complete Multi-Modal Payment History (Subscriptions, Courses, Bundles, Gifts)
  const bundlePurchases = await prisma.bundlePurchase.findMany({
    where: { userId: user.id },
    include: { bundle: true },
    orderBy: { createdAt: 'desc' }
  }).catch(() => []);

  const subscriptionEvents = await prisma.telemetryEvent.findMany({
    where: { 
      userId: user.id,
      eventType: { in: ['PLAN_UPGRADE', 'AUTO_RENEWAL'] }
    },
    orderBy: { createdAt: 'desc' }
  }).catch(() => []);

  const giftPurchases = await prisma.telemetryEvent.findMany({
    where: {
      userId: user.id,
      eventType: 'GIFT_PURCHASED'
    },
    orderBy: { createdAt: 'desc' }
  }).catch(() => []);

  const latestGiftRedemption = await prisma.telemetryEvent.findFirst({
    where: {
      userId: user.id,
      eventType: 'GIFT_REDEEMED',
    },
    orderBy: { createdAt: 'desc' },
    select: { createdAt: true },
  }).catch(() => null);

  const latestSubTimestamp = subscriptionEvents[0]?.createdAt?.getTime() ?? 0;
  const giftExtendedAutoRenew = Boolean(
    latestGiftRedemption && latestGiftRedemption.createdAt.getTime() >= latestSubTimestamp
  );

  interface PaymentHistoryItem {
    id: string;
    invoiceUrl: string;
    title: string;
    type: 'MEMBERSHIP' | 'COURSE' | 'BUNDLE' | 'GIFT';
    amount: number;
    currency: 'INR' | 'USD';
    date: Date;
    status: string;
  }

  const { resolveInvoiceCurrency } = await import('@/lib/invoice');
  const { resolvePlanPrice } = await import('@/lib/invoice-loader');
  const allPaymentHistory: PaymentHistoryItem[] = [];

  // Add recorded subscription telemetry events
  for (const event of subscriptionEvents) {
    let meta: any = null;
    if (event.metadata) {
      try { meta = JSON.parse(event.metadata); } catch(e) {}
    }
    const planName = meta?.to || meta?.plan || 'PLATINUM';
    const interval = meta?.interval || 'YEARLY';
    const currency = resolveInvoiceCurrency({
      currency: meta?.currency,
      country: user.country,
      stateCode: meta?.stateCode || user.stateCode,
      placeOfSupply: meta?.placeOfSupply || user.state,
    });
    const amount =
      typeof meta?.amount === 'number'
        ? meta.amount
        : await resolvePlanPrice(planName, interval, currency === 'INR');

    allPaymentHistory.push({
      id: `sub-${event.id}`,
      invoiceUrl: `/invoices/sub-${event.id}`,
      title: `Vyoma ${planName} Plan (${interval === 'YEARLY' ? 'Annual Membership' : 'Monthly Access'})`,
      type: 'MEMBERSHIP',
      amount: amount,
      currency,
      date: event.createdAt,
      status: 'Paid'
    });
  }

  // If user has an active non-free plan and no telemetry events were logged yet, record the current subscription
  if (user.plan !== 'FREE' && subscriptionEvents.length === 0) {
    const fallbackCurrency = resolveInvoiceCurrency({
      country: user.country,
      stateCode: user.stateCode,
      placeOfSupply: user.state,
    });
    const defaultPrice = await resolvePlanPrice(
      user.plan,
      user.planInterval || 'YEARLY',
      fallbackCurrency === 'INR'
    );
    allPaymentHistory.push({
      id: `sub-${user.id}`,
      invoiceUrl: `/invoices/sub-${user.id}`,
      title: `Vyoma ${user.plan} Plan (${user.planInterval === 'YEARLY' ? 'Annual Membership' : 'Monthly Access'})`,
      type: 'MEMBERSHIP',
      amount: defaultPrice,
      currency: fallbackCurrency,
      date: user.planStartedAt || user.createdAt,
      status: 'Active'
    });
  }

  // Add course purchases
  for (const p of (user.purchases as any[] || [])) {
    const currency = resolveInvoiceCurrency({
      currency: p.currency,
      country: user.country,
      stateCode: p.stateCode || user.stateCode,
      placeOfSupply: p.placeOfSupply || user.state,
    });
    allPaymentHistory.push({
      id: p.id,
      invoiceUrl: `/invoices/${p.id}`,
      title: p.course?.title || 'Sanskrit OTT Course',
      type: 'COURSE',
      amount: p.amount || 0,
      currency,
      date: p.createdAt,
      status: p.accessRevoked ? 'Refunded' : 'Paid'
    });
  }

  // Add bundle purchases
  for (const bp of bundlePurchases) {
    const currency = resolveInvoiceCurrency({
      currency: bp.currency,
      country: user.country,
      stateCode: bp.stateCode || user.stateCode,
      placeOfSupply: bp.placeOfSupply || user.state,
    });
    allPaymentHistory.push({
      id: bp.id,
      invoiceUrl: `/invoices/${bp.id}`,
      title: bp.bundle?.title || 'Course Curricular Bundle',
      type: 'BUNDLE',
      amount: bp.amount || 0,
      currency,
      date: bp.createdAt,
      status: 'Paid'
    });
  }

  // Add gift voucher purchases
  for (const gp of giftPurchases) {
    let meta: any = null;
    if (gp.metadata) {
      try { meta = JSON.parse(gp.metadata); } catch(e) {}
    }
    const currency = resolveInvoiceCurrency({
      currency: meta?.currency,
      country: user.country,
      stateCode: meta?.stateCode || user.stateCode,
      placeOfSupply: meta?.placeOfSupply || user.state,
    });
    allPaymentHistory.push({
      id: `gift-${gp.id}`,
      invoiceUrl: `/invoices/gift-${gp.id}`,
      title: `Gift of Wisdom (${meta?.planName || 'Plan'} - ${meta?.recipientName || meta?.recipientEmail || 'Voucher'})`,
      type: 'GIFT',
      amount: meta?.amount ?? (currency === 'USD' ? 50 : 390),
      currency,
      date: gp.createdAt,
      status: 'Paid'
    });
  }

  // Sort descending by date
  allPaymentHistory.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

  const defaultAvatar = "https://cdn-icons-png.flaticon.com/512/149/149071.png";

  const gamificationStats = streaksEnabled ? await getUserGamificationStats() : undefined;

  return (
    <main style={{ minHeight: '100vh', background: '#050505', color: '#fff', fontFamily: 'system-ui, sans-serif' }}>
      <NavBar />
      
      <div style={{ maxWidth: '1200px', margin: '0 auto', padding: 'clamp(96px, 12vw, 160px) 20px 60px' }}>
         
         {/* 1. BIOMETRIC IDENTITY STRIP */}
         <ProfileQuickNav />
         <div id="overview" className="responsive-split" style={{ display: 'grid', gridTemplateColumns: '3fr 1.5fr', gap: '30px', marginBottom: '40px' }}>
            
            <div className="profile-identity-card" style={{ background: '#111', border: '1px solid #222', borderRadius: '20px', padding: '40px', display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '30px', minWidth: 0 }}>
               <div style={{ position: 'relative', flexShrink: 0 }}>
                  <img src={user.avatarUrl || defaultAvatar} alt="Avatar" style={{ width: '120px', height: '120px', borderRadius: '50%', objectFit: 'cover', border: '4px solid #222' }} />
                  <div style={{ position: 'absolute', bottom: 0, right: 0, background: '#46d369', width: '25px', height: '25px', borderRadius: '50%', border: '4px solid #111' }}></div>
               </div>
               <div style={{ minWidth: 0, flex: '1 1 220px' }}>
                  <h1 style={{ fontSize: 'clamp(1.6rem, 2.4vw, 2.2rem)', fontWeight: 700, margin: 0 }}>{user.name || "Learner"}</h1>
                  <p style={{ color: '#aaa', margin: '5px 0 15px 0', fontSize: '1rem', fontWeight: 300 }}>{user.email}</p>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px' }}>
                     <span style={{ background: 'var(--primary)', padding: '6px 15px', borderRadius: '20px', fontSize: '0.8rem', fontWeight: 600 }}>{user.plan} ACCESS</span>
                     <span style={{ background: '#222', padding: '6px 15px', borderRadius: '20px', fontSize: '0.8rem', color: '#aaa', fontWeight: 400 }}>{user.gender || 'Gender unspecified'}</span>
                     <span style={{ background: 'rgba(70,211,105,0.15)', color: '#46d369', border: '1px solid rgba(70,211,105,0.3)', padding: '6px 15px', borderRadius: '20px', fontSize: '0.8rem', fontWeight: 600 }}>
                       ⏱️ {formatWatchDuration(user.totalWatchSeconds)} Total Time Spent
                     </span>
                  </div>
                  {/* The profile's Logout; the NavBar shows its own only once this scrolls away */}
                  <div style={{ marginTop: '15px' }}>
                     <ProfileLogoutButton />
                  </div>
               </div>
            </div>

            {/* ⏳ DYNAMIC PLAN MANAGEMENT CONSOLE */}
            <div style={{ background: 'linear-gradient(145deg, #151515, #090909)', border: '1px solid rgba(255,255,255,0.06)', padding: '25px', borderRadius: '20px', display: 'flex', flexDirection: 'column', justifyContent: 'center', boxShadow: '0 10px 30px rgba(0,0,0,0.3)' }}>
               
               <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
                  <span style={{ color: '#777', fontSize: '0.75rem', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '1px' }}>Active Plan</span>
                  <span style={{ 
                    background: user.plan === 'PLATINUM' ? '#e50914' : user.plan === 'GOLD' ? '#f26422' : '#333',
                    color: '#fff', fontSize: '0.7rem', fontWeight: 600, padding: '3px 8px', borderRadius: '4px'
                  }}>{user.plan} PLAN</span>
               </div>

               <div style={{ fontSize: '1.4rem', fontWeight: 700, color: '#fff', margin: '5px 0 8px 0' }}>
                  {getDaysRemaining()}
               </div>

               {planSummary.isPaid && (
                 <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.06)', borderRadius: '10px', padding: '10px 12px', marginBottom: '10px', fontSize: '0.78rem' }}>
                   <div>
                     <div style={{ color: '#777', fontSize: '0.68rem', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Start Date</div>
                     <div style={{ color: '#e5e7eb', fontWeight: 600, marginTop: '2px' }}>{fmtPlanDate(planSummary.startedAt)}</div>
                   </div>
                   <div>
                     <div style={{ color: '#777', fontSize: '0.68rem', textTransform: 'uppercase', letterSpacing: '0.5px' }}>{planSummary.expired ? 'Expired On' : 'End Date'}</div>
                     <div style={{ color: planSummary.expired ? '#ff4d4f' : '#46d369', fontWeight: 600, marginTop: '2px' }}>{fmtPlanDate(planSummary.expiresAt)}</div>
                   </div>
                 </div>
               )}
               
               {planSummary.isPaid && !planSummary.expired && (
                 <AutoRenewControl
                   autoRenew={Boolean(user.razorpaySubscriptionId?.startsWith('sub_'))}
                   expiresAt={planSummary.expiresAt ? planSummary.expiresAt.toISOString() : null}
                   giftExtended={giftExtendedAutoRenew}
                 />
               )}

               <div style={{ borderTop: '1px solid rgba(255,255,255,0.05)', paddingTop: '15px', marginTop: '5px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  
                  {/* 1. UPGRADE TRIGGERS */}
                  {user.plan === 'FREE' && (
                     <a href="/subscribe" style={{ display: 'block', width: '100%', background: 'linear-gradient(135deg, #f26422 0%, #ff8c53 100%)', color: '#fff', padding: '12px', textAlign: 'center', borderRadius: '8px', fontWeight: 600, textDecoration: 'none', fontSize: '0.85rem', boxShadow: '0 5px 15px rgba(242,100,34,0.2)' }}>
                        ⚡ UPGRADE TO PREMIUM
                     </a>
                  )}

                  {user.plan === 'GOLD' && (
                     <a href="/subscribe" style={{ display: 'block', width: '100%', background: 'linear-gradient(135deg, #e50914 0%, #ff4d4f 100%)', color: '#fff', padding: '12px', textAlign: 'center', borderRadius: '8px', fontWeight: 600, textDecoration: 'none', fontSize: '0.85rem', boxShadow: '0 5px 15px rgba(229,9,20,0.2)' }}>
                        🔥 UPGRADE TO PLATINUM
                     </a>
                  )}

                  {user.plan === 'PLATINUM' && (
                     <div style={{ background: 'rgba(229,9,20,0.1)', border: '1px solid rgba(229,9,20,0.2)', color: '#ff4d4f', padding: '10px', textAlign: 'center', borderRadius: '8px', fontWeight: 600, fontSize: '0.8rem' }}>
                        🏆 PLATINUM MASTER ACCESS
                     </div>
                  )}
               </div>

               {/* 🔑 USER REDEMPTION ANCHOR */}
               <a href="/redeem" style={{ display: 'block', marginTop: '15px', textAlign: 'center', fontSize: '0.75rem', color: '#777', textDecoration: 'none', borderTop: '1px solid rgba(255,255,255,0.03)', paddingTop: '10px', fontWeight: 600 }}>
                  🔑 Have a Gift Code? Activate Here →
               </a>
          </div>
       </div>

          {/* 🎁 DAILY SANSKRIT LEARNING STREAK & SCHOLAR REWARDS WIDGET */}
        {streaksEnabled && (
          <div id="streaks" style={{ marginBottom: '40px' }}>
            <SanskritStreakWidget isEnabled={streaksEnabled} initialStats={gamificationStats} />
          </div>
        )}

        {/* 📥 YOUTUBE-STYLE OFFLINE DOWNLOADS MANAGER */}
        <div id="offline">
          <OfflineDownloadsManager />
        </div>

        {/* 🎁 VYOMA REFERRAL & REWARD CENTER */}
          <div id="referrals" style={{ 
            background: 'linear-gradient(135deg, rgba(242,100,34,0.05) 0%, rgba(15,22,36,0.6) 100%)', 
            border: '1px solid rgba(242,100,34,0.2)', 
            borderRadius: '24px', 
            padding: '30px', 
            marginBottom: '40px',
            boxShadow: '0 15px 40px rgba(0,0,0,0.5)'
          }}>
             <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '20px', marginBottom: '20px' }}>
                <div>
                   <h2 style={{ margin: 0, fontSize: '1.5rem', fontWeight: 700, color: '#c9922a', display: 'flex', alignItems: 'center', gap: '12px' }}>
                      <span>🎁</span> Vyoma Referral & Reward Center
                   </h2>
                   <p style={{ margin: '5px 0 0 0', color: '#aaa', fontSize: '0.9rem' }}>
                      Invite your friends to Vyoma! Earn <strong style={{ color: '#c9922a' }}>+10 Vyoma Coins</strong> on registration, and unlock exclusive physical and digital rewards!
                   </p>
                </div>
                
                <div style={{ background: 'rgba(201, 146, 42,0.1)', border: '1px solid rgba(201, 146, 42,0.2)', padding: '10px 20px', borderRadius: '15px', textAlign: 'center' }}>
                   <div style={{ fontSize: '0.75rem', color: '#c9922a', fontWeight: 600, textTransform: 'uppercase' }}>Successful Referrals</div>
                   <div style={{ fontSize: '1.8rem', fontWeight: 700, color: '#fff' }}>{referralsCount}</div>
                </div>
             </div>

             {/* Tiers Progress Dashboard */}
             <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '20px', marginTop: '25px' }}>
                
                {tiers.map((tier, idx) => {
                  const reward = earnedRewards.find(r => r.referralCount === tier.referralsRequired);
                  const isUnlocked = referralsCount >= tier.referralsRequired;
                  return (
                    <div key={tier.id || idx} style={{ 
                      background: isUnlocked ? 'rgba(70,211,105,0.03)' : 'rgba(255,255,255,0.01)', 
                      border: isUnlocked ? '1px solid rgba(70,211,105,0.2)' : '1px solid rgba(255,255,255,0.03)', 
                      padding: '20px', 
                      borderRadius: '16px',
                      display: 'flex',
                      flexDirection: 'column',
                      justifyContent: 'space-between'
                    }}>
                      <div>
                         <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
                            <span style={{ fontSize: '0.7rem', background: '#333', color: '#bbb', padding: '3px 8px', borderRadius: '4px', fontWeight: 'bold' }}>TIER {idx + 1} ({tier.referralsRequired} REFS)</span>
                            {isUnlocked ? (
                              <span style={{ fontSize: '0.75rem', color: reward?.status === 'DELIVERED' ? '#46d369' : '#c9922a', fontWeight: 'bold' }}>
                                 {reward?.status === 'DELIVERED' ? '✅ CLAIMED / SENT' : '🚚 DISPATCH PENDING'}
                              </span>
                            ) : (
                              <span style={{ fontSize: '0.7rem', color: '#777' }}>🔒 {tier.referralsRequired - referralsCount} more to unlock</span>
                            )}
                         </div>
                         <h4 style={{ margin: '0 0 5px 0', fontSize: '1.05rem', fontWeight: 600, color: isUnlocked ? '#fff' : '#666' }}>{tier.rewardName}</h4>
                      </div>
                      <div style={{ marginTop: '15px', width: '100%', height: '6px', background: 'rgba(255,255,255,0.05)', borderRadius: '3px', overflow: 'hidden' }}>
                         <div style={{ width: `${Math.min(100, (referralsCount / tier.referralsRequired) * 100)}%`, height: '100%', background: isUnlocked ? '#46d369' : '#f26422' }} />
                      </div>
                    </div>
                  );
                })}

             </div>

             {/* Interactive Link Copy component */}
             <ReferralLinkBox userId={user.id} />
             
             <div style={{ marginTop: '20px' }}>
                <ProfileNotifications available={pushAvailable} initialOffers={user.pushOffers !== false} />
             </div>
          </div>

          {/* 2. ADVANCED ACADEMY ANALYTICS MATRIX */}
          <div id="matrix" style={{ marginBottom: '40px' }}>
            <h2 style={{ fontSize: 'clamp(1.25rem, 1.8vw, 1.5rem)', fontWeight: 700, color: '#fff', marginBottom: '20px', display: 'flex', alignItems: 'center', gap: '10px' }}>
               📊 Your Activity
            </h2>

            {/* Metric Strip: each tile jumps to the section it summarises */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '20px', marginBottom: '30px' }}>
               {[
                  { icon: '📚', value: activeSyllabi.length, label: 'View/open', href: '#learning-tracks' },
                  { icon: '🎯', value: totalUnitsCompleted, label: 'Episodes Completed', href: '#learning-tracks' },
                  { icon: '🎓', value: user.certificates.length, label: 'Certificates Minted', href: '#certificates' },
                  { icon: '🌟', value: completedCoursesCount, label: 'Fully Completed', href: '#learning-tracks' },
               ].map(tile => (
                  <a key={tile.label} href={tile.href} className="profile-metric-link" style={metricCard}>
                     <span style={{fontSize: '1.5rem'}}>{tile.icon}</span>
                     <div>
                        <div style={metricVal}>{tile.value}</div>
                        <div style={metricLbl}>{tile.label}</div>
                     </div>
                  </a>
               ))}
            </div>

            {/* Constellation Profile (WOW Feature) - Toggleable from backend */}
            {roadmapEnabled && (
              <SkillConstellation syllabi={activeSyllabi} />
            )}

            {/* 3. CINEMATIC "CONTINUE WATCHING & STUDYING" SHELF */}
            <div id="learning-tracks" style={{ scrollMarginTop: '180px', background: '#0d0d0d', border: '1px solid #1a1a1a', borderRadius: '24px', padding: '30px' }}>
               <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '25px' }}>
                  <div>
                     <h3 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 600 }}>▶ Continue Learning</h3>
                     <p style={{ color: '#666', fontSize: '0.85rem', margin: '5px 0 0 0' }}>Pick up right where you left off to continue earning Vyoma Coins.</p>
                  </div>
               </div>

               {activeSyllabi.length === 0 ? (
                  <div style={{ textAlign: 'center', padding: '60px 20px', border: '2px dashed #222', borderRadius: '16px' }}>
                     <span style={{ fontSize: '3rem', display: 'block', marginBottom: '15px' }}>🎬</span>
                     <h4 style={{ margin: '0 0 10px 0', color: '#888' }}>Nothing in progress yet</h4>
                     <p style={{ color: '#555', fontSize: '0.9rem', marginBottom: '20px' }}>Start any course, e-book or game and it will show up here.</p>
                     <Link href="/" style={{ background: 'var(--primary)', color: '#fff', padding: '10px 25px', borderRadius: '30px', textDecoration: 'none', fontWeight: 600, fontSize: '0.9rem' }}>EXPLORE CATALOGUE</Link>
                  </div>
               ) : (
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 280px), 1fr))', gap: '25px' }}>
                     {recentSyllabi.map(item => (
                        <div key={item.course.id} style={{
                           background: '#111', border: '1px solid #222', borderRadius: '16px', overflow: 'hidden',
                           display: 'flex', flexDirection: 'column', transition: 'transform 0.2s ease'
                        }}>
                           {/* Thumbnail Strip with overlay */}
                           <div style={{ position: 'relative', paddingTop: '50%', background: '#000' }}>
                              {item.course.thumbnailUrl && (
                                 <img src={item.course.thumbnailUrl} alt={`${item.course.title} thumbnail`} style={{ position: 'absolute', top: 0, left: 0, width: '100%', height: '100%', objectFit: 'cover', opacity: 0.8 }} />
                              )}
                              <div style={{ position: 'absolute', top: '10px', right: '10px', background: item.percent === 100 ? '#46d369' : '#f26422', color: '#fff', fontSize: '0.7rem', fontWeight: 600, padding: '4px 8px', borderRadius: '4px', boxShadow: '0 2px 8px rgba(0,0,0,0.5)' }}>
                                 {item.percent}% DONE
                              </div>
                           </div>

                           {/* Course Metrics Block */}
                           <div style={{ padding: '20px', flex: 1, display: 'flex', flexDirection: 'column' }}>
                              <h4 style={{ margin: 0, fontSize: '1rem', fontWeight: 600, color: '#fff', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden', minHeight: '2.4em', lineHeight: '1.2' }}>
                                 {item.course.title}
                              </h4>
                              
                              <div style={{ marginTop: 'auto', paddingTop: '15px' }}>
                                 {/* Dynamic Glowing Progress bar */}
                                 <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.75rem', color: '#777', marginBottom: '5px', fontWeight: 600 }}>
                                    <span>{item.completedCount} / {item.totalEpisodes} Episodes Completed</span>
                                 </div>
                                 <div style={{ width: '100%', height: '6px', background: 'rgba(255,255,255,0.1)', borderRadius: '3px', overflow: 'hidden' }}>
                                    <div style={{ width: `${item.percent}%`, height: '100%', background: 'linear-gradient(to right, #f26422, #ff8c53)', boxShadow: '0 0 8px rgba(242,100,34,0.4)' }}></div>
                                 </div>

                                 {/* Responsive Action Handle */}
                                 <Link 
                                    href={`/watch/${item.course.id}`} 
                                    style={{
                                       marginTop: '20px', display: 'block', textAlign: 'center',
                                       background: item.percent === 100 ? 'rgba(255,255,255,0.1)' : 'linear-gradient(135deg, #f26422 0%, #ff8c53 100%)',
                                       color: item.percent === 100 ? '#fff' : '#fff',
                                       padding: '12px', borderRadius: '10px', fontSize: '0.85rem', fontWeight: 600,
                                       textDecoration: 'none', border: item.percent === 100 ? '1px solid rgba(255,255,255,0.1)' : 'none',
                                       boxShadow: item.percent === 100 ? 'none' : '0 10px 25px rgba(242,100,34,0.3)',
                                       transition: 'transform 0.2s'
                                    }}
                                 >
                                    {item.percent === 100 ? '🔄 REVIEW COURSE' : '▶ CONTINUE LEARNING'}
                                 </Link>
                              </div>
                           </div>
                        </div>
                     ))}
                  </div>
               )}
            </div>
         </div>

         {/* 4. SECONDARY BODY MATRIX SPLIT */}
         <div className="responsive-split" style={{ display: 'grid', gridTemplateColumns: '1.8fr 1fr', gap: '40px' }}>
            
            {/* EDITABLE BIO SETTINGS */}
             <ProfileDossierForm 
                user={user} 
                uiCoinsNameReward={uiCoinsNameReward} 
                uiCoinsProfileReward={uiCoinsProfileReward} 
                updateProfile={updateProfile} 
             />

             {/* ASSET DRAWER COLUMN */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
               
               {/* WALLET CARTRIDGE */}
               <div id="wallet" style={{ background: 'linear-gradient(135deg, #f26422 0%, #8a3b14 100%)', padding: '25px', borderRadius: '20px', boxShadow: '0 20px 50px rgba(242,100,34,0.2)' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                     <div>
                        <div style={{ color: 'rgba(255,255,255,0.8)', fontSize: '0.75rem', fontWeight: 800 }}>💰 WALLET BALANCE</div>
                        <div style={{ fontSize: '3rem', fontWeight: 900, margin: '5px 0' }}>{user.coins}</div>
                        <div style={{ fontSize: '0.7rem', background: 'rgba(0,0,0,0.2)', display: 'inline-block', padding: '3px 8px', borderRadius: '4px' }}>VYOMA COINS</div>
                     </div>
                     <div style={{ fontSize: '2.5rem' }}>💎</div>
                  </div>
                  
                  <div style={{ marginTop: '20px', background: 'rgba(0,0,0,0.3)', padding: '15px', borderRadius: '12px' }}>
                     <form action={redeemCoins}>
                        <button 
                          type="submit" 
                          disabled={user.coins < 1000}
                          style={{ width: '100%', padding: '12px', borderRadius: '8px', border: 'none', fontWeight: 900, background: '#fff', color: '#f26422', cursor: user.coins < 1000 ? 'not-allowed' : 'pointer', opacity: user.coins < 1000 ? 0.6 : 1 }}>
                           REDEEM FOR 30 DAYS GOLD
                        </button>
                     </form>
                  </div>
               </div>

               {/* EMAIL PREFERENCES */}
               <ProfileEmailPreferences initialSubscribed={user.marketingEmails} />

               {/* ACADEMY CERTIFICATES */}
               <div id="certificates" style={{ scrollMarginTop: '180px', background: '#111', border: '1px solid #222', borderRadius: '20px', padding: '25px' }}>
                  <h4 style={{ margin: '0 0 15px 0', fontSize: '1rem', fontWeight: 800 }}>🎓 Validated Certificates ({user.certificates.length})</h4>
                  {user.certificates.length === 0 ? (
                     <div style={{ color: '#555', fontSize: '0.8rem', padding: '20px', border: '1px dashed #333', borderRadius: '8px', textAlign: 'center' }}>No credentials earned.</div>
                  ) : (
                     <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                        {user.certificates.slice(0, 10).map(c => {
                           const certPath = c.code || c.id;
                           return (
                             <Link key={c.id} href={certPath ? `/certificate/${certPath}` : '/profile'} style={{ textDecoration: 'none', background: '#000', padding: '12px', borderRadius: '8px', border: '1px solid rgba(242, 100, 34, 0.3)', fontSize: '0.8rem', display: 'block' }}>
                               <div style={{ fontWeight: 'bold', color: '#fff', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                 <span>{c.course?.title || "Sanskrit Course Certificate"}</span>
                                 <span style={{ color: '#f26422', fontWeight: 800, fontSize: '0.75rem' }}>View 📜</span>
                               </div>
                               <div style={{ color: '#f26422', fontFamily: 'monospace', fontSize: '0.75rem', marginTop: '4px', fontWeight: 800 }}>SERIAL: {certPath}</div>
                             </Link>
                           );
                        })}
                     </div>
                  )}
               </div>

               {/* RECENT INVOICES */}
               <div id="invoices" style={{ background: '#111', border: '1px solid #222', borderRadius: '20px', padding: '25px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '15px' }}>
                     <h4 style={{ margin: 0, fontSize: '1rem', fontWeight: 800 }}>🧾 Billing &amp; Order History</h4>
                     {allPaymentHistory.length > 0 && (
                        <span style={{ fontSize: '0.72rem', background: 'rgba(255,255,255,0.08)', padding: '3px 8px', borderRadius: '12px', color: '#aaa', fontWeight: 700 }}>
                           {allPaymentHistory.length} {allPaymentHistory.length === 1 ? 'Order' : 'Orders'}
                        </span>
                     )}
                  </div>

                  {allPaymentHistory.length === 0 ? (
                     <div style={{ background: '#0a0a0a', border: '1px solid #222', borderRadius: '12px', padding: '20px 16px', textAlign: 'center' }}>
                        <div style={{ color: '#cbd5e1', fontSize: '0.88rem', fontWeight: 700, marginBottom: '6px' }}>
                           No orders yet
                        </div>
                        <Link
                           href="/find-my-plan"
                           style={{ color: '#f26422', fontSize: '0.8rem', fontWeight: 700, textDecoration: 'none' }}
                        >
                           View Plans &amp; Pricing →
                        </Link>
                     </div>
                  ) : (
                     <div style={{ border: '1px solid #222', borderRadius: '12px', overflow: 'hidden', background: '#0a0a0a' }}>
                        <div style={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: '8px', padding: '10px 14px', background: 'rgba(255,255,255,0.03)', borderBottom: '1px solid #1f1f1f', fontSize: '0.7rem', fontWeight: 700, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                           <span>Order Details</span>
                           <span>Amount &amp; Invoice</span>
                        </div>
                        <div style={{ display: 'flex', flexDirection: 'column' }}>
                           {allPaymentHistory.map((item, idx) => {
                              const typeColor = item.type === 'MEMBERSHIP' 
                                ? '#c9922a' 
                                : item.type === 'BUNDLE' 
                                ? '#a855f7' 
                                : item.type === 'GIFT' 
                                ? '#10b981' 
                                : '#3b82f6';
                              const formattedDate = new Date(item.date).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });

                              return (
                                 <div 
                                    key={item.id} 
                                    style={{ 
                                       padding: '12px 14px', 
                                       borderBottom: idx < allPaymentHistory.length - 1 ? '1px solid #1a1a1a' : 'none',
                                       fontSize: '0.85rem'
                                    }}
                                 >
                                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '10px', marginBottom: '6px' }}>
                                       <div style={{ fontWeight: 700, color: '#fff', lineHeight: '1.3', flex: 1 }}>
                                          {item.title}
                                       </div>
                                       <div style={{ fontWeight: 900, color: '#fff', fontSize: '0.95rem', whiteSpace: 'nowrap' }}>
                                          {item.currency === 'USD' ? '$' : '₹'}{item.amount}
                                       </div>
                                    </div>

                                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '6px', flexWrap: 'wrap', gap: '8px' }}>
                                       <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.72rem', color: '#94a3b8' }}>
                                          <span style={{ 
                                             padding: '2px 6px', 
                                             borderRadius: '4px', 
                                             fontSize: '0.68rem', 
                                             fontWeight: 800,
                                             background: `${typeColor}15`,
                                             color: typeColor,
                                             border: `1px solid ${typeColor}30`
                                          }}>
                                             {item.type}
                                          </span>
                                          <span>{formattedDate}</span>
                                          <span style={{ color: '#10b981', fontWeight: 600 }}>• {item.status}</span>
                                       </div>
                                       
                                       <Link 
                                          href={item.invoiceUrl} 
                                          target="_blank"
                                          style={{ 
                                             color: '#f26422', 
                                             textDecoration: 'none', 
                                             fontSize: '0.75rem', 
                                             fontWeight: 800,
                                             display: 'inline-flex',
                                             alignItems: 'center',
                                             gap: '4px',
                                             background: 'rgba(242,100,34,0.1)',
                                             padding: '4px 10px',
                                             borderRadius: '6px',
                                             border: '1px solid rgba(242,100,34,0.2)'
                                          }}
                                       >
                                          📄 View Invoice →
                                       </Link>
                                    </div>
                                 </div>
                              );
                           })}
                        </div>
                     </div>
                  )}
               </div>

            </div>
         </div>

      </div>
    </main>
  );
}

// Reusable aesthetic UI elements
const labelStyle: React.CSSProperties = {
  display: 'block', color: '#666', fontSize: '0.75rem', marginBottom: '8px', fontWeight: 'bold', textTransform: 'uppercase'
};

const inputStyle: React.CSSProperties = {
  width: '100%', background: '#000', border: '1px solid #222', color: '#fff', padding: '12px', borderRadius: '8px', outline: 'none'
};

const metricCard: React.CSSProperties = {
  background: '#0d0d0d',
  border: '1px solid #1a1a1a',
  padding: '20px',
  borderRadius: '16px',
  display: 'flex',
  alignItems: 'center',
  gap: '15px',
  color: 'inherit',
  textDecoration: 'none',
  cursor: 'pointer',
  transition: 'border-color 0.2s ease, transform 0.2s ease'
};

const metricVal: React.CSSProperties = {
  fontSize: '1.5rem', fontWeight: 900, color: '#fff'
};

const metricLbl: React.CSSProperties = {
  fontSize: '0.7rem', color: '#666', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.5px', marginTop: '2px'
};
