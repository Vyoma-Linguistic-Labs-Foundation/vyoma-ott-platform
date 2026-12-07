import crypto from 'crypto';
import { getSystemSettingsMap } from './settings';

/**
 * Browser push notifications through OneSignal.
 *
 * Keys live in SystemSetting (Admin → Campaigns): ONESIGNAL_APP_ID and ONESIGNAL_API_KEY (the
 * REST API key, never sent to the browser). Until both are saved, every send is a no-op.
 *
 * Each logged-in browser is linked to its OTT user with OneSignal.login(user.id) (see
 * OneSignalRegistry), so a user is targeted by external_id = User.id on all their devices.
 * Every subscription carries the tag promotions = "on" | "off" (User.pushOffers); promotional
 * sends only go to "on". Account notices (renewal, certificate) ignore it.
 */

const API_URL = process.env.ONESIGNAL_API_URL || 'https://api.onesignal.com/notifications?c=push';

type PushMessage = { title: string; body: string; url?: string };
export type PushResult = { success: boolean; id?: string; recipients?: number; error?: string };

function log(level: 'info' | 'error', msg: string, extra: Record<string, unknown> = {}) {
  // JSON lines: "level":"error" feeds the AppErrors CloudWatch metric/alarm
  const line = JSON.stringify({ level, event: 'push', msg, ...extra });
  if (level === 'error') console.error(line); else console.log(line);
}

export async function getOneSignalConfig() {
  const s = await getSystemSettingsMap();
  const appId = (s.get('ONESIGNAL_APP_ID') || '').trim();
  const apiKey = (s.get('ONESIGNAL_API_KEY') || '').trim();
  return { appId, apiKey, enabled: Boolean(appId && apiKey) };
}

/** Notification links must be absolute https URLs; relative paths are resolved against the site. */
function absoluteUrl(url?: string) {
  if (!url) return undefined;
  if (/^https?:\/\//i.test(url)) return url;
  const base = (process.env.NEXT_PUBLIC_BASE_URL || '').replace(/\/$/, '');
  return base ? `${base}${url.startsWith('/') ? '' : '/'}${url}` : undefined;
}

/** OneSignal wants a UUID; derive a stable one so a retried job never sends the same notice twice. */
function idempotencyUuid(key: string) {
  const h = crypto.createHash('sha256').update(key).digest('hex');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-5${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`;
}

async function createNotification(body: Record<string, unknown>): Promise<PushResult> {
  const cfg = await getOneSignalConfig();
  if (!cfg.enabled) return { success: false, error: 'OneSignal is not configured.' };

  const payload = JSON.stringify({ app_id: cfg.appId, target_channel: 'push', ...body });
  // Current keys use "Key"; keys created before OneSignal's 2024 key change use "Basic"
  for (const scheme of ['Key', 'Basic']) {
    try {
      const res = await fetch(API_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json', Authorization: `${scheme} ${cfg.apiKey}` },
        body: payload,
        signal: AbortSignal.timeout(10_000),
        cache: 'no-store',
      });
      const json: any = await res.json().catch(() => ({}));
      if ((res.status === 401 || res.status === 403) && scheme === 'Key') continue;
      if (!res.ok) {
        log('error', 'send failed', { status: res.status, errors: json?.errors });
        return { success: false, error: `OneSignal ${res.status}: ${JSON.stringify(json?.errors || json).slice(0, 200)}` };
      }
      // 200 without an id = nobody to deliver to (e.g. the user never enabled notifications)
      if (!json?.id) return { success: true, recipients: 0 };
      return { success: true, id: json.id, recipients: json.recipients };
    } catch (e: any) {
      log('error', 'send failed', { error: e?.message });
      return { success: false, error: e?.message || String(e) };
    }
  }
  return { success: false, error: 'OneSignal rejected the REST API key.' };
}

/**
 * Push to one OTT user on every device where they enabled notifications. Never throws.
 * kind 'promo' is skipped for users who turned off push offers.
 */
export async function sendPushToUser(
  user: { id: string; pushOffers?: boolean },
  msg: PushMessage,
  kind: 'account' | 'promo' = 'account',
  idempotencyKey?: string,
): Promise<PushResult> {
  if (kind === 'promo' && user.pushOffers === false) return { success: true, recipients: 0 };
  return createNotification({
    include_aliases: { external_id: [user.id] },
    headings: { en: msg.title },
    contents: { en: msg.body },
    web_url: absoluteUrl(msg.url),
    ...(idempotencyKey ? { idempotency_key: idempotencyUuid(idempotencyKey) } : {}),
  });
}

/** Promotional push to every subscribed browser that has offers on (the admin blast, new courses). */
export async function sendPushBlast(msg: PushMessage): Promise<PushResult> {
  return createNotification({
    filters: [{ field: 'tag', key: 'promotions', relation: '=', value: 'on' }],
    headings: { en: msg.title },
    contents: { en: msg.body },
    web_url: absoluteUrl(msg.url),
  });
}
