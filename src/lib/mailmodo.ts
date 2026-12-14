import prisma from './prisma';
import { getSystemSettingsMap, invalidateSettingsCache } from './settings';

/**
 * Mailmodo: promotional email only (admin blasts, win-back and upgrade nudges, journeys built in
 * the Mailmodo dashboard). Transactional mail (welcome, password reset, receipts, renewal notices)
 * stays on Google SMTP in ./mail.ts.
 *
 * OTT is the source of truth for contacts and for the promotional opt-out (User.marketingEmails):
 * - every user is a contact in one Mailmodo list, kept current in real time (sign-up, profile,
 *   plan changes) and by a nightly catch-up sync (/api/cron/mailmodo-sync)
 * - opting out unsubscribes the contact from the "Promotional" email type only, so Mailmodo
 *   enforces it on every promotional campaign and journey
 *
 * Configuration lives in SystemSetting (Admin → Email Settings). MAILMODO_API_KEY in the server
 * environment, when set, wins over the saved key. Every call is a no-op while Mailmodo is not
 * enabled, so the app behaves exactly as before until an admin turns it on.
 */

const BASE_URL = process.env.MAILMODO_BASE_URL || 'https://api.mailmodo.com/api/v1';
const BATCH_SIZE = 100; // Mailmodo's limit for /addToList/batch

type Primitive = string | number | boolean;

export interface MailmodoConfig {
  enabled: boolean;
  apiKey: string;
  apiKeyFromEnv: boolean;
  listName: string;
  listId: string;
  /** One triggered Promotional "shell" campaign: subject {{subject}}, one HTML block {{body_html}}. */
  campaignId: string;
}

export async function getMailmodoConfig(): Promise<MailmodoConfig> {
  const s = await getSystemSettingsMap();
  const envKey = process.env.MAILMODO_API_KEY || '';
  const apiKey = envKey || s.get('MAILMODO_API_KEY') || '';
  return {
    enabled: s.get('MAILMODO_ENABLED') === 'true' && Boolean(apiKey),
    apiKey,
    apiKeyFromEnv: Boolean(envKey),
    listName: s.get('MAILMODO_LIST_NAME') || 'ott-users',
    listId: s.get('MAILMODO_LIST_ID') || '',
    campaignId: s.get('MAILMODO_CAMPAIGN_ID') || '',
  };
}

export class MailmodoError extends Error {
  constructor(message: string, public status?: number, public body?: unknown) {
    super(message);
  }
}

function log(level: 'info' | 'error', msg: string, extra: Record<string, unknown> = {}) {
  // JSON lines: "level":"error" feeds the AppErrors CloudWatch metric/alarm
  const line = JSON.stringify({ level, event: 'mailmodo', msg, ...extra });
  if (level === 'error') console.error(line); else console.log(line);
}

/** One Mailmodo API call with a timeout. Retries 429 and 5xx (0.5s, 1s, 2s); never retries other 4xx. */
async function mmRequest<T = any>(
  apiKey: string,
  method: 'GET' | 'POST',
  path: string,
  body?: unknown,
  { retries = 3, timeoutMs = 10_000 } = {},
): Promise<T> {
  let lastErr: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const res = await fetch(`${BASE_URL}${path}`, {
        method,
        headers: { 'Content-Type': 'application/json', Accept: 'application/json', mmApiKey: apiKey },
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: AbortSignal.timeout(timeoutMs),
        cache: 'no-store',
      });
      const json: any = await res.json().catch(() => ({}));
      if (res.ok && json?.success !== false) return json as T;
      const err = new MailmodoError(`Mailmodo ${method} ${path} → ${res.status}`, res.status, json);
      if (res.status < 500 && res.status !== 429) throw err;
      lastErr = err;
    } catch (e) {
      if (e instanceof MailmodoError && e.status && e.status < 500 && e.status !== 429) throw e;
      lastErr = e;
    }
    if (attempt < retries) await new Promise(r => setTimeout(r, 500 * 2 ** attempt));
  }
  throw lastErr;
}

/* ---------- Contacts ---------- */

const contactSelect = {
  id: true, email: true, name: true, plan: true, planInterval: true, planExpiresAt: true,
  city: true, state: true, country: true, createdAt: true, lastActiveDate: true,
  totalWatchSeconds: true, marketingEmails: true, updatedAt: true,
  _count: { select: { certificates: true } },
} as const;

type ContactUser = {
  email: string; name: string | null; plan: string; planInterval: string | null;
  planExpiresAt: Date | null; city: string | null; state: string | null; country: string;
  createdAt: Date; lastActiveDate: Date | null; totalWatchSeconds: number;
  _count: { certificates: number };
};

/**
 * Mailmodo refuses malformed addresses and reserved test domains (RFC 2606 / 6761), e.g. the
 * @vyoma.test QA accounts on dev. Skipping them keeps the sync count equal to the contacts that
 * actually exist in Mailmodo and avoids error logs for single-contact calls.
 */
const RESERVED_DOMAIN = /\.(test|example|invalid|localhost|local)$/i;
export function isSendableEmail(email: string) {
  const e = email.trim().toLowerCase();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) && !RESERVED_DOMAIN.test(e);
}

const day = (d: Date | null) => (d ? d.toISOString().slice(0, 10) : '');

/** Profile attributes stored on the Mailmodo contact, for segments and personalisation. No secrets, no phone. */
function contactData(u: ContactUser): Record<string, Primitive> {
  const name = (u.name || '').trim();
  const paid = u.plan !== 'FREE';
  const expired = paid && u.planExpiresAt !== null && u.planExpiresAt.getTime() < Date.now();
  return {
    name,
    first_name: name.split(/\s+/)[0] || '',
    plan: u.plan,
    plan_interval: u.planInterval || '',
    plan_status: !paid ? 'free' : expired ? 'expired' : 'active',
    plan_expires_at: day(u.planExpiresAt),
    city: u.city || '',
    state: u.state || '',
    country: u.country || '',
    signup_date: day(u.createdAt),
    last_active_date: day(u.lastActiveDate),
    watch_minutes: Math.round((u.totalWatchSeconds || 0) / 60),
    certificates: u._count.certificates,
  };
}

async function rememberListId(listId: unknown) {
  if (typeof listId !== 'string' || !listId) return;
  const current = await prisma.systemSetting.findUnique({ where: { key: 'MAILMODO_LIST_ID' } });
  if (current?.value === listId) return;
  await prisma.systemSetting.upsert({
    where: { key: 'MAILMODO_LIST_ID' },
    update: { value: listId },
    create: { key: 'MAILMODO_LIST_ID', value: listId },
  });
  invalidateSettingsCache();
}

/** Opts the contact in or out of Mailmodo's "Promotional" email type. */
async function applyPromotionalPreference(apiKey: string, email: string, subscribed: boolean) {
  try {
    await mmRequest(apiKey, 'POST', '/contacts/updateSubscription', {
      email,
      reSubscribeTo: subscribed ? ['Promotional'] : [],
      unsubscribeFrom: subscribed ? [] : ['Promotional'],
    });
  } catch (e) {
    // A contact who used Mailmodo's "unsubscribe from all" link can only be brought back with
    // /contacts/resubscribe. Only do that when the user has turned promotions back on in OTT.
    if (subscribed && e instanceof MailmodoError && e.status === 400) {
      await mmRequest(apiKey, 'POST', '/contacts/resubscribe', { email });
      return;
    }
    throw e;
  }
}

/**
 * Pushes one user to Mailmodo now. Fire-and-forget from user flows: never throws, never blocks.
 * Uses the single-contact API so "contact added to list" journeys fire for new users.
 */
export function syncContact(userId: string, opts: { preferenceChanged?: boolean } = {}) {
  void (async () => {
    const cfg = await getMailmodoConfig();
    if (!cfg.enabled) return;
    const u = await prisma.user.findUnique({ where: { id: userId }, select: contactSelect });
    if (!u || !isSendableEmail(u.email)) return;
    const res: any = await mmRequest(cfg.apiKey, 'POST', '/addToList', {
      email: u.email.toLowerCase(),
      listName: cfg.listName,
      data: contactData(u),
      created_at: u.createdAt.toISOString(),
      timezone: 'Asia/Kolkata',
    });
    await rememberListId(res?.listId);
    if (opts.preferenceChanged || !u.marketingEmails) {
      await applyPromotionalPreference(cfg.apiKey, u.email.toLowerCase(), u.marketingEmails);
    }
  })().catch(e => log('error', 'contact sync failed', { userId, error: e?.message, body: e?.body }));
}

/**
 * Pushes an email-form lead (a visitor without an account) to the same Mailmodo list, tagged
 * contact_type = "lead" so segments can tell them apart. Leads that later register are synced as
 * users instead. Fire-and-forget: never throws.
 */
export function syncLeadContact(lead: { email: string; name: string | null; source: string; status: string; createdAt: Date }) {
  void (async () => {
    const cfg = await getMailmodoConfig();
    if (!cfg.enabled || !isSendableEmail(lead.email)) return;
    const email = lead.email.toLowerCase();
    const name = (lead.name || '').trim();
    const res: any = await mmRequest(cfg.apiKey, 'POST', '/addToList', {
      email,
      listName: cfg.listName,
      data: { name, first_name: name.split(/\s+/)[0] || '', contact_type: 'lead', lead_source: lead.source, signup_date: day(lead.createdAt) },
      created_at: lead.createdAt.toISOString(),
      timezone: 'Asia/Kolkata',
    });
    await rememberListId(res?.listId);
    await applyPromotionalPreference(cfg.apiKey, email, lead.status === 'SUBSCRIBED');
  })().catch(e => log('error', 'lead sync failed', { error: e?.message, body: e?.body }));
}

/** Records a custom event for journeys (e.g. "signed_up but no subscription_purchased in 3 days"). Never throws. */
export function trackEvent(email: string, eventName: string, props: Record<string, Primitive> = {}) {
  void (async () => {
    const cfg = await getMailmodoConfig();
    if (!cfg.enabled || !isSendableEmail(email)) return;
    await mmRequest(cfg.apiKey, 'POST', '/addEvent', {
      email: email.toLowerCase(),
      event_name: eventName,
      event_properties: props,
    });
  })().catch(e => log('error', 'event failed', { eventName, error: e?.message, body: e?.body }));
}

/**
 * Catch-up sync of every user changed since the last run (or everyone, with full=true), in
 * batches of 100, one call at a time as Mailmodo requires. The cursor advances after each batch,
 * so a failed run resumes where it stopped.
 */
let syncRunning = false; // Mailmodo accepts one batch call at a time; also stops the admin button and the job overlapping in one task

export async function runContactSync({ full = false } = {}) {
  if (syncRunning) return { success: false, error: 'A sync is already running.' };
  syncRunning = true;
  try {
    return await syncChangedContacts(full);
  } finally {
    syncRunning = false;
  }
}

async function syncChangedContacts(full: boolean) {
  const cfg = await getMailmodoConfig();
  if (!cfg.enabled) return { success: false, error: 'Mailmodo is not enabled.' };

  const cursorRow = full ? null : await prisma.systemSetting.findUnique({ where: { key: 'MAILMODO_SYNC_CURSOR' } });
  let cursor = cursorRow?.value ? new Date(cursorRow.value) : new Date(0);
  let synced = 0;
  let skipped = 0;
  let optOuts = 0;
  const failures: string[] = [];

  for (;;) {
    const users = await prisma.user.findMany({
      where: { updatedAt: { gt: cursor } },
      orderBy: { updatedAt: 'asc' },
      take: BATCH_SIZE,
      select: contactSelect,
    });
    if (!users.length) break;

    const sendable = users.filter(u => isSendableEmail(u.email));
    skipped += users.length - sendable.length;
    if (sendable.length) {
      try {
        const res: any = await mmRequest(cfg.apiKey, 'POST', '/addToList/batch', {
          listName: cfg.listName,
          values: sendable.map(u => ({ email: u.email.toLowerCase(), data: contactData(u) })),
        });
        await rememberListId(res?.listId);
      } catch (e: any) {
        log('error', 'batch sync failed', { synced, error: e?.message, body: e?.body });
        return { success: false, synced, skipped, optOuts, error: e?.message || String(e) };
      }
    }

    // Re-apply opt-outs so Mailmodo never holds a stale "subscribed" for someone who opted out
    for (const u of sendable.filter(x => !x.marketingEmails)) {
      try {
        await applyPromotionalPreference(cfg.apiKey, u.email.toLowerCase(), false);
        optOuts++;
      } catch (e: any) {
        failures.push(u.id);
        log('error', 'opt-out sync failed', { userId: u.id, error: e?.message });
      }
    }

    synced += sendable.length;
    cursor = users[users.length - 1].updatedAt;
    await prisma.systemSetting.upsert({
      where: { key: 'MAILMODO_SYNC_CURSOR' },
      update: { value: cursor.toISOString() },
      create: { key: 'MAILMODO_SYNC_CURSOR', value: cursor.toISOString() },
    });
    if (users.length < BATCH_SIZE) break;
  }

  const finishedAt = new Date().toISOString();
  await prisma.systemSetting.upsert({
    where: { key: 'MAILMODO_LAST_SYNC' },
    update: { value: JSON.stringify({ at: finishedAt, synced, skipped, optOuts, full }) },
    create: { key: 'MAILMODO_LAST_SYNC', value: JSON.stringify({ at: finishedAt, synced, skipped, optOuts, full }) },
  });
  invalidateSettingsCache();
  log('info', 'contact sync done', { synced, skipped, optOuts, failures: failures.length, full });
  return { success: failures.length === 0, synced, skipped, optOuts, failedOptOuts: failures.length };
}

/* ---------- Sending ---------- */

/**
 * Every promotional email goes through one "shell" campaign: the content is written in OTT
 * (Admin → Email Settings templates, or the admin blast form) and passed as subject + body_html.
 */
function shellCampaignId(cfg: MailmodoConfig) {
  if (!cfg.campaignId) throw new MailmodoError('No Mailmodo campaign ID saved (Admin → Email Settings → Mailmodo)');
  return encodeURIComponent(cfg.campaignId);
}

/** Sends one promotional email to one contact. Throws on failure. */
export async function triggerPromoCampaign(cfg: MailmodoConfig, email: string, subject: string, bodyHtml: string) {
  return mmRequest(cfg.apiKey, 'POST', `/triggerCampaign/${shellCampaignId(cfg)}`, {
    email: email.toLowerCase(),
    campaign_data: { subject, body_html: bodyHtml },
  });
}

/** Broadcasts one promotional email to the whole synced list. Mailmodo skips promotional opt-outs. */
export async function broadcastPromoCampaign(cfg: MailmodoConfig, subject: string, bodyHtml: string) {
  const id = shellCampaignId(cfg);
  if (!cfg.listId) throw new MailmodoError('The Mailmodo list is not known yet. Run "Sync all contacts" first.');
  return mmRequest(cfg.apiKey, 'POST', `/bulktriggerCampaign/${id}`, {
    listId: cfg.listId,
    subject,
    idempotencyKey: new Date().toISOString(),
    campaign_data: { subject, body_html: bodyHtml },
  }, { retries: 0 }); // a retried broadcast could mail the list twice
}

/** Checks that the API key is accepted. Reads only. */
export async function checkMailmodoKey(apiKey: string) {
  try {
    await mmRequest(apiKey, 'GET', '/getAllContactLists', undefined, { retries: 0 });
    return { success: true };
  } catch (e: any) {
    if (e instanceof MailmodoError && (e.status === 401 || e.status === 403)) {
      return { success: false, reason: 'Mailmodo rejected the API key.' };
    }
    if (e instanceof MailmodoError && e.status && e.status < 500) return { success: true };
    return { success: false, reason: e?.message || String(e) };
  }
}
