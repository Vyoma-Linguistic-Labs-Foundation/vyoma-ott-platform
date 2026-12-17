import { promises as dns } from 'dns';
import { checkEmailBasics, emailDomain, type EmailCheck } from './email-check';

const cache = new Map<string, { ok: boolean; at: number }>();
const CACHE_MS = 6 * 60 * 60 * 1000;

/** True when the domain publishes mail servers (MX records). */
async function domainAcceptsMail(domain: string): Promise<boolean> {
  const hit = cache.get(domain);
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.ok;
  let ok: boolean;
  try {
    const mx = await dns.resolveMx(domain);
    ok = mx.some(r => r.exchange && r.exchange !== '.');
  } catch (e: any) {
    if (e?.code === 'ENOTFOUND' || e?.code === 'ENODATA' || e?.code === 'NXDOMAIN') {
      // No mail servers published. (The old "send to the website's address" fallback is not used:
      // domains like that almost never accept mail, e.g. vyomasanskrit.in.)
      ok = false;
    } else {
      // DNS itself failed (timeout, no network): don't block sign-up on our own outage
      return true;
    }
  }
  cache.set(domain, { ok, at: Date.now() });
  return ok;
}

/**
 * Full email check for sign-up and gift recipients: format, typos, throwaway inboxes, and that the
 * domain can actually receive email. Runs on our server; nothing is sent to third parties.
 */
export async function checkEmailDeliverable(raw: string): Promise<EmailCheck> {
  const basic = checkEmailBasics(raw);
  if (!basic.ok) return basic;
  const domain = emailDomain(raw);
  const timeout = new Promise<boolean>(resolve => setTimeout(() => resolve(true), 3000));
  const ok = await Promise.race([domainAcceptsMail(domain), timeout]);
  if (!ok) return { ok: false, error: `“${domain}” can’t receive email. Please check the address.` };
  return { ok: true };
}
