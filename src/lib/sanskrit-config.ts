export interface SanskritSettingsConfig {
  hubEnabled: boolean;
  subhashitaEnabled: boolean;
  grammarEnabled: boolean;
  memorizerEnabled: boolean;
  coachEnabled: boolean;
  coachThreshold: number;
  sanskritGeminiKey: string;
}

/**
 * Resolves Speech Recitation Coach active state from either SANSKRIT_COACH_ENABLED
 * or the legacy Layout Settings key FEATURE_AI_PRONUNCIATION (false by default when unset).
 */
export function resolveCoachEnabled(config: Record<string, string | undefined>): boolean {
  if (config['SANSKRIT_COACH_ENABLED'] !== undefined) {
    return config['SANSKRIT_COACH_ENABLED'] === 'true';
  }
  return config['FEATURE_AI_PRONUNCIATION'] === 'true';
}

/**
 * Parses SystemSetting rows into typed Sanskrit Practice Hub settings.
 */
export function parseSanskritSettingsConfig(
  config: Record<string, string | undefined>,
  isSuperAdmin: boolean
): SanskritSettingsConfig {
  return {
    hubEnabled: config['SANSKRIT_HUB_ENABLED'] !== 'false',
    subhashitaEnabled: config['SANSKRIT_SUBHASHITA_ENABLED'] !== 'false',
    grammarEnabled: config['SANSKRIT_GRAMMAR_ENABLED'] !== 'false',
    memorizerEnabled: config['SANSKRIT_MEMORIZER_ENABLED'] !== 'false',
    coachEnabled: resolveCoachEnabled(config),
    coachThreshold: parseInt(config['SANSKRIT_COACH_THRESHOLD'] || '75', 10) || 75,
    sanskritGeminiKey: isSuperAdmin ? (config['SANSKRIT_GEMINI_KEY'] || '') : '',
  };
}

/**
 * Watch-page check for Speech Recitation Coach: respects global Sanskrit Hub switch
 * as well as the synchronized SANSKRIT_COACH_ENABLED / FEATURE_AI_PRONUNCIATION toggle.
 */
export function isSpeechCoachActiveForWatchPage(config: Record<string, string | undefined>): boolean {
  if (config['SANSKRIT_HUB_ENABLED'] === 'false') {
    return false;
  }
  return resolveCoachEnabled(config);
}
