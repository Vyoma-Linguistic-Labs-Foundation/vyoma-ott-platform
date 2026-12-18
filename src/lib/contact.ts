/**
 * The one public support contact. Admin → AI / Contact settings (CONTACT_EMAIL_ADDRESS,
 * CONTACT_PHONE_NUMBER) can override it at runtime; these are the defaults everywhere else.
 */
export const SUPPORT_EMAIL = 'support@vyomalabs.in';
export const SUPPORT_PHONE = '+919480865623';

/** Earlier support numbers: if one is still saved in Admin settings, show the current number instead. */
const RETIRED_SUPPORT_PHONES = new Set(['+918023141354']);

/** Sample numbers that sometimes get saved in settings (e.g. +91 98765 43210); never show them to learners. */
export function isPlaceholderPhone(value: string | null | undefined): boolean {
  const digits = (value || '').replace(/\D/g, '');
  const national = digits.length > 10 ? digits.slice(-10) : digits;
  return national === '9876543210' || national === '1234567890' || national === '0123456789' || /^(\d)\1+$/.test(national);
}

/** The configured support number, or the canonical one when the setting is empty or a sample number. */
export function resolveSupportPhone(configured: string | null | undefined): string {
  const value = (configured || '').trim();
  const clean = value.replace(/[^+\d]/g, '');
  return clean && !isPlaceholderPhone(clean) && !RETIRED_SUPPORT_PHONES.has(clean) ? clean : SUPPORT_PHONE;
}

/** Indian numbers as "+91 98450 12345" (landline or mobile can't be told apart reliably). Others are left as-is. */
export function formatPhoneForDisplay(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) {
    const n = digits.slice(2);
    return `+91 ${n.slice(0, 5)} ${n.slice(5)}`;
  }
  return phone.startsWith('+') ? phone : `+${digits}`;
}
