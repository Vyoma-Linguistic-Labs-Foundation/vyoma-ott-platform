import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isSpeechCoachActiveForWatchPage,
  parseSanskritSettingsConfig,
  resolveCoachEnabled,
} from '../src/lib/sanskrit-config.ts';

test('resolveCoachEnabled falls back to FEATURE_AI_PRONUNCIATION when SANSKRIT_COACH_ENABLED is unset', () => {
  assert.equal(resolveCoachEnabled({}), false);
  assert.equal(resolveCoachEnabled({ FEATURE_AI_PRONUNCIATION: 'false' }), false);
  assert.equal(resolveCoachEnabled({ FEATURE_AI_PRONUNCIATION: 'true' }), true);
  assert.equal(
    resolveCoachEnabled({ FEATURE_AI_PRONUNCIATION: 'false', SANSKRIT_COACH_ENABLED: 'true' }),
    true
  );
  assert.equal(
    resolveCoachEnabled({ FEATURE_AI_PRONUNCIATION: 'true', SANSKRIT_COACH_ENABLED: 'false' }),
    false
  );
});

test('parseSanskritSettingsConfig & isSpeechCoachActiveForWatchPage respect global hub switch', () => {
  const parsed = parseSanskritSettingsConfig({ FEATURE_AI_PRONUNCIATION: 'false' }, false);
  assert.equal(parsed.hubEnabled, true);
  assert.equal(parsed.subhashitaEnabled, true);
  assert.equal(parsed.grammarEnabled, true);
  assert.equal(parsed.memorizerEnabled, true);
  assert.equal(parsed.coachEnabled, false);
  assert.equal(parsed.coachThreshold, 75);

  assert.equal(
    isSpeechCoachActiveForWatchPage({ SANSKRIT_HUB_ENABLED: 'false', SANSKRIT_COACH_ENABLED: 'true' }),
    false
  );
  assert.equal(
    isSpeechCoachActiveForWatchPage({ SANSKRIT_HUB_ENABLED: 'true', SANSKRIT_COACH_ENABLED: 'true' }),
    true
  );
});
