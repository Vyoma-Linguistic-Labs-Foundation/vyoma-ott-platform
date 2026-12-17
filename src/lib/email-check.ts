/**
 * Email checks that need no network: format, common domain typos and throwaway (disposable)
 * inboxes. Safe in the browser and on the server. The "can this domain receive mail" check is
 * server-only and lives in email-domain.ts.
 */

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/** Frequent misspellings of the big providers, mapped to the intended domain. */
const DOMAIN_TYPOS: Record<string, string> = {
  'gmial.com': 'gmail.com', 'gmai.com': 'gmail.com', 'gamil.com': 'gmail.com', 'gmal.com': 'gmail.com',
  'gmail.co': 'gmail.com', 'gmail.cm': 'gmail.com', 'gmail.con': 'gmail.com', 'gmaill.com': 'gmail.com',
  'gnail.com': 'gmail.com', 'gmail.in': 'gmail.com', 'gmali.com': 'gmail.com', 'gmil.com': 'gmail.com',
  'yahoo.co': 'yahoo.com', 'yaho.com': 'yahoo.com', 'yahooo.com': 'yahoo.com', 'yahoo.con': 'yahoo.com',
  'yahoo.co.uk.com': 'yahoo.co.uk', 'yhoo.com': 'yahoo.com',
  'hotmai.com': 'hotmail.com', 'hotmal.com': 'hotmail.com', 'hotmail.co': 'hotmail.com', 'hotmial.com': 'hotmail.com',
  'outlok.com': 'outlook.com', 'outloo.com': 'outlook.com', 'outlook.co': 'outlook.com', 'outlook.con': 'outlook.com',
  'iclod.com': 'icloud.com', 'icloud.co': 'icloud.com', 'icoud.com': 'icloud.com',
  'rediffmai.com': 'rediffmail.com', 'redifmail.com': 'rediffmail.com',
};

/** Well-known throwaway inbox providers. */
const DISPOSABLE_DOMAINS = new Set([
  'mailinator.com', 'guerrillamail.com', 'guerrillamail.net', 'sharklasers.com', 'grr.la',
  '10minutemail.com', '10minutemail.net', 'tempmail.com', 'temp-mail.org', 'temp-mail.io',
  'tempmailo.com', 'tempail.com', 'throwawaymail.com', 'yopmail.com', 'yopmail.net',
  'getnada.com', 'nada.email', 'dispostable.com', 'maildrop.cc', 'mailnesia.com',
  'trashmail.com', 'trashmail.de', 'fakeinbox.com', 'mintemail.com', 'mohmal.com',
  'emailondeck.com', 'spamgourmet.com', 'mailcatch.com', 'moakt.com', 'tmpmail.org',
  'burnermail.io', 'inboxkitten.com', 'mail.tm', 'mailpoof.com', 'discard.email',
]);

export interface EmailCheck {
  ok: boolean;
  error?: string;
  /** Corrected address when the domain looks like a typo, e.g. ravi@gmail.com for ravi@gmial.com */
  suggestion?: string;
}

export function emailDomain(email: string): string {
  return (email.split('@')[1] || '').trim().toLowerCase();
}

export function checkEmailBasics(raw: string): EmailCheck {
  const email = (raw || '').trim();
  if (!EMAIL_RE.test(email)) return { ok: false, error: 'Please enter a valid email address (e.g. name@gmail.com).' };
  const domain = emailDomain(email);
  const fix = DOMAIN_TYPOS[domain];
  if (fix) {
    const suggestion = `${email.split('@')[0]}@${fix}`;
    return { ok: false, error: `Did you mean ${suggestion}?`, suggestion };
  }
  if (DISPOSABLE_DOMAINS.has(domain)) {
    return { ok: false, error: 'Temporary email addresses can’t be used. Please use your regular email.' };
  }
  return { ok: true };
}
