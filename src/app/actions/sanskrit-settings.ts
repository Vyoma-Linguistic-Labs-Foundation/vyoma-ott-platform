'use server';

import prisma from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { revalidatePath } from "next/cache";
import { parseSanskritSettingsConfig } from "@/lib/sanskrit-config";
import { clearNavigationMenuCache } from "@/lib/navigation-cache";

/**
 * Get configurations for the Sanskrit Practice Hub features.
 */
export async function getSanskritSettings() {
  const user = await getCurrentUser();
  const isSuperAdmin = user?.role === 'SUPER_ADMIN';

  // Anyone can retrieve settings for frontend toggles, but secret keys are restricted to SUPER_ADMIN
  const keysToFetch = [
    'SANSKRIT_HUB_ENABLED',
    'SANSKRIT_SUBHASHITA_ENABLED',
    'SANSKRIT_GRAMMAR_ENABLED',
    'SANSKRIT_MEMORIZER_ENABLED',
    'SANSKRIT_COACH_ENABLED',
    'FEATURE_AI_PRONUNCIATION',
    'SANSKRIT_COACH_THRESHOLD'
  ];

  if (isSuperAdmin) {
    keysToFetch.push('SANSKRIT_GEMINI_KEY');
  }

  const settingsList = await prisma.systemSetting.findMany({
    where: {
      key: {
        in: keysToFetch
      }
    }
  });

  const config = settingsList.reduce((acc, curr) => {
    acc[curr.key] = curr.value;
    return acc;
  }, {} as Record<string, string>);

  return parseSanskritSettingsConfig(config, isSuperAdmin);
}

/**
 * Update Sanskrit Practice Hub settings (SUPER_ADMIN restricted)
 */
export async function updateSanskritSettings(settings: {
  hubEnabled: boolean;
  subhashitaEnabled: boolean;
  grammarEnabled: boolean;
  memorizerEnabled: boolean;
  coachEnabled: boolean;
  coachThreshold: number;
  sanskritGeminiKey: string;
}) {
  const user = await getCurrentUser();
  if (!user || user.role !== 'SUPER_ADMIN') {
    throw new Error('Forbidden: Super Admin access required.');
  }

  const coachVal = settings.coachEnabled ? 'true' : 'false';
  const dataToUpsert = [
    { key: 'SANSKRIT_HUB_ENABLED', value: settings.hubEnabled ? 'true' : 'false' },
    { key: 'SANSKRIT_SUBHASHITA_ENABLED', value: settings.subhashitaEnabled ? 'true' : 'false' },
    { key: 'SANSKRIT_GRAMMAR_ENABLED', value: settings.grammarEnabled ? 'true' : 'false' },
    { key: 'SANSKRIT_MEMORIZER_ENABLED', value: settings.memorizerEnabled ? 'true' : 'false' },
    { key: 'SANSKRIT_COACH_ENABLED', value: coachVal },
    { key: 'FEATURE_AI_PRONUNCIATION', value: coachVal },
    { key: 'SANSKRIT_COACH_THRESHOLD', value: String(settings.coachThreshold) },
    { key: 'SANSKRIT_GEMINI_KEY', value: settings.sanskritGeminiKey.trim() },
  ];

  for (const item of dataToUpsert) {
    await prisma.systemSetting.upsert({
      where: { key: item.key },
      update: { value: item.value, updatedAt: new Date() },
      create: { key: item.key, value: item.value, updatedAt: new Date() }
    });
  }

  clearNavigationMenuCache();
  revalidatePath('/');
  revalidatePath('/admin/sanskrit-settings');
  revalidatePath('/admin/layout-settings');
  revalidatePath('/watch/[id]', 'page');
  revalidatePath('/tools/grammar-analyzer');
  revalidatePath('/tools/shloka-memorizer');


  return { success: true };
}

/**
 * Award coin rewards to the user for Sanskrit Practice Hub engagement targets
 * Includes daily invocation limits to prevent unlimited automated coin farming (Bug #8)
 */
export async function awardSanskritCoins(feature: 'memorizer' | 'coach') {
  const user = await getCurrentUser();
  if (!user) {
    return { success: false, error: 'Unauthorized' };
  }

  let settingKey = '';
  let defaultCoins = 0;
  if (feature === 'memorizer') {
    settingKey = 'COINS_MEMORIZER_REWARD';
    defaultCoins = 15;
  } else if (feature === 'coach') {
    settingKey = 'COINS_COACH_REWARD';
    defaultCoins = 20;
  } else {
    return { success: false, error: 'Invalid feature' };
  }

  try {
    // Check daily limit for this feature (max 3 claims per feature per calendar day)
    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);

    const todayClaims = await prisma.telemetryEvent.count({
      where: {
        userId: user.id,
        eventType: `COIN_AWARD_${feature.toUpperCase()}`,
        createdAt: { gte: startOfDay }
      }
    });

    if (todayClaims >= 3) {
      return { 
        success: false, 
        error: `Daily practice coin reward limit reached for ${feature}. Practice again tomorrow to earn more coins!` 
      };
    }

    const setting = await prisma.systemSetting.findUnique({
      where: { key: settingKey }
    });
    const coinsToAward = setting ? (parseInt(setting.value, 10) || 0) : defaultCoins;

    if (coinsToAward > 0) {
      await prisma.user.update({
        where: { id: user.id },
        data: {
          coins: { increment: coinsToAward }
        }
      });

      // Log claim to enforce daily rate cap
      await prisma.telemetryEvent.create({
        data: {
          eventType: `COIN_AWARD_${feature.toUpperCase()}`,
          userId: user.id,
          sourceId: feature,
          metadata: JSON.stringify({ coinsAwarded: coinsToAward, timestamp: new Date().toISOString() })
        }
      }).catch(() => {});

      return { success: true, coinsAwarded: coinsToAward };
    }
    return { success: true, coinsAwarded: 0 };
  } catch (err: any) {
    console.error(`Failed to award coins for ${feature}:`, err);
    return { success: false, error: err.message || 'Database error' };
  }
}
