"use server";

import prisma from '@/lib/prisma';
import { getCurrentUser, getSessionIdentity } from '@/lib/auth';
import crypto from 'crypto';

// Use Indian Standard Time (Asia/Kolkata) as base timezone for daily streak calculations to prevent UTC day-shift bugs
const getISTDate = (d: Date) => d.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });

export async function getUserGamificationStats() {
  try {
    const user = await getSessionIdentity();
    
    // Default guest stats if not logged in
    if (!user) {
      return {
        streakDays: 0,
        xpPoints: 0,
        scholarRank: "Sanskrit Seeker",
        badgeIcon: "🌱",
        hasStudiedToday: false,
        lastActiveDate: null
      };
    }

    // Read real user gamification fields only
    const userRecord = await prisma.user.findUnique({
      where: { id: user.id },
      select: { streakDays: true, xpPoints: true, lastActiveDate: true },
    });

    if (!userRecord) {
      return {
        streakDays: 0,
        xpPoints: 0,
        scholarRank: "Sanskrit Seeker",
        badgeIcon: "🌱",
        hasStudiedToday: false,
        lastActiveDate: null
      };
    }

    const now = new Date();
    const todayStr = getISTDate(now);
    const yesterday = new Date(now.getTime() - 24 * 60 * 60 * 1000);
    const yesterdayStr = getISTDate(yesterday);

    let streakDays = userRecord.streakDays ?? 0;
    const xpPoints = userRecord.xpPoints ?? 0;
    const lastActive = userRecord.lastActiveDate;

    let hasStudiedToday = false;

    if (lastActive) {
      const lastActiveStr = getISTDate(new Date(lastActive));
      if (lastActiveStr === todayStr) {
        hasStudiedToday = true;
      } else if (lastActiveStr !== yesterdayStr) {
        // Missed one or more days without studying -> reset streak counter
        if (streakDays > 0) {
          streakDays = 0;
          await prisma.user.update({
            where: { id: user.id },
            data: { streakDays: 0 }
          }).catch(() => {});
        }
      }
    } else {
      streakDays = 0;
    }

    return {
      streakDays,
      xpPoints,
      scholarRank: getScholarRank(xpPoints),
      badgeIcon: getBadgeIcon(xpPoints),
      hasStudiedToday,
      lastActiveDate: lastActive ? lastActive.toISOString() : null
    };
  } catch (e) {
    console.error("Error fetching user gamification stats:", e);
    return {
      streakDays: 0,
      xpPoints: 0,
      scholarRank: "Sanskrit Seeker",
      badgeIcon: "🌱",
      hasStudiedToday: false,
      lastActiveDate: null
    };
  }
}

/**
 * Daily Study Material Access Action:
 * Users must log in daily and access any study material to earn strictly 1 XP per day.
 * Consecutive daily access increments streak. Missing a day resets streak.
 */
export async function recordDailyMaterialAccess(materialId?: string, materialType?: string) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return { success: false, reason: "NOT_LOGGED_IN", message: "Log in to track study streak & earn XP." };
    }

    const now = new Date();
    const todayStr = getISTDate(now);
    const yesterday = new Date(now.getTime() - 24 * 60 * 60 * 1000);
    const yesterdayStr = getISTDate(yesterday);

    const userRecord = await prisma.user.findUnique({
      where: { id: user.id }
    });

    if (!userRecord) {
      return { success: false, reason: "USER_NOT_FOUND" };
    }

    const lastActive = userRecord.lastActiveDate;
    const lastActiveStr = lastActive ? getISTDate(new Date(lastActive)) : null;

    // Strict 1 XP per day: if already earned today, do not award more XP
    if (lastActiveStr === todayStr) {
      return {
        success: true,
        alreadyClaimedToday: true,
        xpPoints: userRecord.xpPoints ?? 0,
        streakDays: userRecord.streakDays ?? 1,
        message: "Today's 1 XP already earned! Come back tomorrow to continue your streak."
      };
    }

    // Check if consecutive day
    let newStreak = 1;
    if (lastActiveStr === yesterdayStr) {
      newStreak = (userRecord.streakDays ?? 0) + 1;
    }

    // Fetch configurable daily study & 7-day milestone coin rewards
    let dailyStudyCoins = 0;
    let streak7BonusCoins = 0;
    try {
      const coinSettings = await prisma.systemSetting.findMany({
        where: { key: { in: ['COINS_DAILY_STUDY_REWARD', 'COINS_7DAY_STREAK_REWARD'] } },
      });
      for (const s of coinSettings) {
        if (s.key === 'COINS_DAILY_STUDY_REWARD') dailyStudyCoins = Math.max(0, parseInt(s.value, 10) || 0);
        if (s.key === 'COINS_7DAY_STREAK_REWARD') streak7BonusCoins = Math.max(0, parseInt(s.value, 10) || 0);
      }
    } catch {}

    const streakMilestoneBonus = newStreak > 0 && newStreak % 7 === 0 ? streak7BonusCoins : 0;
    const totalDailyCoins = dailyStudyCoins + streakMilestoneBonus;

    // Atomically award 1 XP, optional daily/streak coins, and update streak
    const updatedUser = await prisma.user.update({
      where: { id: user.id },
      data: {
        xpPoints: { increment: 1 },
        streakDays: newStreak,
        lastActiveDate: now,
        ...(totalDailyCoins > 0 ? { coins: { increment: totalDailyCoins } } : {}),
      }
    });

    // Log telemetry event
    await prisma.telemetryEvent.create({
      data: {
        eventType: 'DAILY_STUDY_XP',
        userId: user.id,
        sourceId: materialId || 'MATERIAL_STUDY',
        metadata: JSON.stringify({
          amount: 1,
          coinsAwarded: totalDailyCoins,
          materialId,
          materialType: materialType || 'LESSON',
          date: todayStr,
          streakDays: newStreak,
          timestamp: now.toISOString()
        })
      }
    }).catch(() => {});

    return {
      success: true,
      alreadyClaimedToday: false,
      awardedXp: 1,
      awardedCoins: totalDailyCoins,
      xpPoints: updatedUser.xpPoints,
      streakDays: updatedUser.streakDays,
      message: `🎉 +1 Scholar XP${totalDailyCoins > 0 ? ` & +${totalDailyCoins} Coins` : ''} Earned! Day ${newStreak} streak active.`
    };
  } catch (err: any) {
    console.error("Error recording daily material access:", err);
    return { success: false, error: err.message };
  }
}

/**
 * Validated XP grant (capped to strict daily limits)
 */
export async function awardUserXp(xpAmount: number, reason?: string) {
  try {
    const user = await getCurrentUser();
    if (!user) return { success: false, error: "User not logged in." };

    // Strict daily study XP rule: 1 XP per day
    return await recordDailyMaterialAccess(reason || 'PRACTICE_HUB', 'PRACTICE');
  } catch (err: any) {
    console.error("Error awarding XP:", err);
    return { success: false, error: err.message };
  }
}

const REQUIRED_XP_PER_VOUCHER = 500;

export async function redeemXpForGiftVoucher(xpAmount?: number) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return { success: false, error: "Please log in to redeem XP points." };
    }

    // Fixed server-side redemption cost: 500 XP for 15-day Platinum voucher
    const cost = REQUIRED_XP_PER_VOUCHER;

    const userRecord = await prisma.user.findUnique({
      where: { id: user.id }
    });

    if (!userRecord) {
      return { success: false, error: "User profile not found." };
    }

    const currentXp = userRecord.xpPoints ?? 0;
    if (currentXp < cost) {
      return {
        success: false,
        error: `Insufficient XP points. You have ${currentXp} XP, but ${cost} XP is required for a 15-day Platinum voucher.`
      };
    }

    // Cryptographically secure gift code generation (Bug #62 fix)
    const randomCode = "VYOMA-XP-" + crypto.randomBytes(4).toString('hex').toUpperCase();

    // Deduct XP atomically ensuring user still has >= cost
    const updateResult = await prisma.user.updateMany({
      where: { id: user.id, xpPoints: { gte: cost } },
      data: { xpPoints: { decrement: cost } }
    });

    if (updateResult.count === 0) {
      return { success: false, error: "Insufficient XP balance or concurrent redemption detected." };
    }

    // months: 0 indicates special 15-day duration
    await prisma.subscriptionVoucher.create({
      data: {
        code: randomCode,
        plan: "PLATINUM",
        months: 0,
        days: 15,
        sponsoredBy: `Daily Sanskrit Gamification XP Reward (15 Days Free Platinum)`,
        isUsed: false
      }
    });

    return {
      success: true,
      code: randomCode,
      message: `Successfully redeemed ${cost} XP! Your 15-Day Free Platinum voucher code is: ${randomCode}`
    };
  } catch (e: any) {
    console.error("Redeem XP error:", e);
    return { success: false, error: e.message || "Redemption failed." };
  }
}

function getScholarRank(xp: number): string {
  if (xp >= 500) return "Veda Vyasa Scholar";
  if (xp >= 250) return "Sanskrit Virtuoso";
  if (xp >= 100) return "Kavya Rasika";
  return "Sanskrit Seeker";
}

function getBadgeIcon(xp: number): string {
  if (xp >= 500) return "👑";
  if (xp >= 250) return "🥇";
  if (xp >= 100) return "🔥";
  return "🌱";
}
