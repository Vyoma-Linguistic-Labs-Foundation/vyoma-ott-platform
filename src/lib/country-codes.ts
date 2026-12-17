/**
 * Country calling codes for the registration mobile field. India first (most learners), then
 * the countries Vyoma learners most often come from, then the rest alphabetically.
 * No server-only imports: used by the register form and tests.
 */
export interface CountryDialCode {
  iso: string;
  name: string;
  dial: string; // with leading "+"
}

export const DEFAULT_DIAL_CODE = '+91';

export const COUNTRY_DIAL_CODES: CountryDialCode[] = [
  { iso: 'IN', name: 'India', dial: '+91' },
  { iso: 'US', name: 'United States', dial: '+1' },
  { iso: 'GB', name: 'United Kingdom', dial: '+44' },
  { iso: 'CA', name: 'Canada', dial: '+1' },
  { iso: 'AU', name: 'Australia', dial: '+61' },
  { iso: 'AE', name: 'United Arab Emirates', dial: '+971' },
  { iso: 'SG', name: 'Singapore', dial: '+65' },
  { iso: 'DE', name: 'Germany', dial: '+49' },
  { iso: 'NZ', name: 'New Zealand', dial: '+64' },
  { iso: 'AT', name: 'Austria', dial: '+43' },
  { iso: 'BH', name: 'Bahrain', dial: '+973' },
  { iso: 'BD', name: 'Bangladesh', dial: '+880' },
  { iso: 'BE', name: 'Belgium', dial: '+32' },
  { iso: 'BT', name: 'Bhutan', dial: '+975' },
  { iso: 'BR', name: 'Brazil', dial: '+55' },
  { iso: 'CN', name: 'China', dial: '+86' },
  { iso: 'DK', name: 'Denmark', dial: '+45' },
  { iso: 'FJ', name: 'Fiji', dial: '+679' },
  { iso: 'FI', name: 'Finland', dial: '+358' },
  { iso: 'FR', name: 'France', dial: '+33' },
  { iso: 'HK', name: 'Hong Kong', dial: '+852' },
  { iso: 'ID', name: 'Indonesia', dial: '+62' },
  { iso: 'IE', name: 'Ireland', dial: '+353' },
  { iso: 'IL', name: 'Israel', dial: '+972' },
  { iso: 'IT', name: 'Italy', dial: '+39' },
  { iso: 'JP', name: 'Japan', dial: '+81' },
  { iso: 'KE', name: 'Kenya', dial: '+254' },
  { iso: 'KW', name: 'Kuwait', dial: '+965' },
  { iso: 'MY', name: 'Malaysia', dial: '+60' },
  { iso: 'MV', name: 'Maldives', dial: '+960' },
  { iso: 'MU', name: 'Mauritius', dial: '+230' },
  { iso: 'MX', name: 'Mexico', dial: '+52' },
  { iso: 'NP', name: 'Nepal', dial: '+977' },
  { iso: 'NL', name: 'Netherlands', dial: '+31' },
  { iso: 'NO', name: 'Norway', dial: '+47' },
  { iso: 'OM', name: 'Oman', dial: '+968' },
  { iso: 'PH', name: 'Philippines', dial: '+63' },
  { iso: 'PL', name: 'Poland', dial: '+48' },
  { iso: 'PT', name: 'Portugal', dial: '+351' },
  { iso: 'QA', name: 'Qatar', dial: '+974' },
  { iso: 'RU', name: 'Russia', dial: '+7' },
  { iso: 'SA', name: 'Saudi Arabia', dial: '+966' },
  { iso: 'ZA', name: 'South Africa', dial: '+27' },
  { iso: 'KR', name: 'South Korea', dial: '+82' },
  { iso: 'ES', name: 'Spain', dial: '+34' },
  { iso: 'LK', name: 'Sri Lanka', dial: '+94' },
  { iso: 'SR', name: 'Suriname', dial: '+597' },
  { iso: 'SE', name: 'Sweden', dial: '+46' },
  { iso: 'CH', name: 'Switzerland', dial: '+41' },
  { iso: 'TH', name: 'Thailand', dial: '+66' },
  { iso: 'TT', name: 'Trinidad and Tobago', dial: '+1' },
];

/**
 * Builds the number saved on the account from the chosen code and what was typed.
 * A number typed with its own "+code" is kept as typed; a leading trunk "0" is dropped.
 */
export function composePhoneNumber(dial: string, local: string): string {
  const typed = (local || '').trim();
  if (!typed) return '';
  if (typed.startsWith('+')) return typed;
  const digits = typed.replace(/[^\d]/g, '').replace(/^0+/, '');
  return digits ? `${dial}${digits}` : '';
}

/**
 * Splits a saved number into the picker's country and the local part, e.g. "+919845012345" →
 * { iso: 'IN', local: '9845012345' }. Numbers from countries not in the list keep their "+code"
 * in the local part (composePhoneNumber keeps a typed "+" as is), so nothing is lost.
 */
export function splitPhoneNumber(stored: string | null | undefined): { iso: string; local: string } {
  const raw = (stored || '').trim();
  if (!raw) return { iso: 'IN', local: '' };
  const digits = raw.replace(/[^\d]/g, '');
  if (!raw.startsWith('+')) {
    // Saved without a country code: Indian numbers (10 digits, 0 + 10, or 91 + 10)
    if (digits.length === 12 && digits.startsWith('91')) return { iso: 'IN', local: digits.slice(2) };
    if (digits.length === 11 && digits.startsWith('0')) return { iso: 'IN', local: digits.slice(1) };
    return { iso: 'IN', local: digits };
  }
  // Longest matching calling code wins (+971 before +9…); +1 resolves to the first +1 country (US)
  const match = [...COUNTRY_DIAL_CODES]
    .sort((a, b) => b.dial.length - a.dial.length)
    .find(c => digits.startsWith(c.dial.slice(1)));
  if (!match) return { iso: 'IN', local: raw };
  return { iso: match.iso, local: digits.slice(match.dial.length - 1) };
}
