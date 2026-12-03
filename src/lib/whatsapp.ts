import { after } from 'next/server';
import prisma from '@/lib/prisma';
import { validatePhone } from '@/lib/phoneValidation';

/**
 * WhatsApp Cloud API (Meta) integration.
 *
 * Scope: only two transactional ("utility") messages are sent:
 *   1. Order confirmation  - after a verified payment (course, subscription, auto-renewal, gift)
 *   2. Renewal reminder    - a few days before a plan without auto-renew expires (daily cron)
 *
 * Every send attempt is logged as a TelemetryEvent (eventType WHATSAPP_MESSAGE) so admins can see
 * what went out and why something failed. The same log is used to avoid sending the same message twice.
 *
 * Sending never throws: a WhatsApp failure must never break a payment or a cron run.
 */

const DEFAULT_API_VERSION = 'v25.0';
const DEFAULT_LANGUAGE = 'en';
const REQUEST_TIMEOUT_MS = 8000;

export const WHATSAPP_LOG_EVENT = 'WHATSAPP_MESSAGE';

export const WHATSAPP_SETTING_KEYS = {
  enabled: 'WHATSAPP_ENABLED',
  phoneId: 'WHATSAPP_PHONE_ID',
  accessToken: 'WHATSAPP_ACCESS_TOKEN',
  language: 'WHATSAPP_TEMPLATE_LANGUAGE',
  orderConfirmation: 'WHATSAPP_TEMPLATE_ORDER_CONFIRMATION',
  renewalReminder: 'WHATSAPP_TEMPLATE_RENEWAL_REMINDER',
  orderInvoiceButton: 'WHATSAPP_ORDER_INVOICE_BUTTON',
} as const;

export type WhatsAppMessageKind = 'ORDER_CONFIRMATION' | 'RENEWAL_REMINDER' | 'TEST';

export interface WhatsAppSettings {
  enabled: boolean;
  phoneId: string;
  accessToken: string;
  /** Where the access token comes from: server env var (preferred), admin settings, or not set. */
  accessTokenSource: 'env' | 'database' | 'none';
  apiVersion: string;
  language: string;
  templates: {
    orderConfirmation: string;
    renewalReminder: string;
  };
  /**
   * True when the approved order confirmation template has a "View invoice" URL button whose
   * URL ends in {{1}} (e.g. https://digitalsanskrit.com/invoices/{{1}}). The invoice id is then
   * sent as the button's value. Must match the template, or Meta rejects the message.
   */
  orderInvoiceButton: boolean;
}

/**
 * Loads settings from the SystemSetting table. WHATSAPP_ACCESS_TOKEN / WHATSAPP_PHONE_ID env vars,
 * when set, take priority over the database values (keeps the token out of the database).
 */
export async function getWhatsAppSettings(): Promise<WhatsAppSettings> {
  const rows = await prisma.systemSetting.findMany({
    where: { key: { in: Object.values(WHATSAPP_SETTING_KEYS) } },
  });
  const db = new Map<string, string>(rows.map((r: { key: string; value: string }) => [r.key, r.value]));

  const envToken = process.env.WHATSAPP_ACCESS_TOKEN?.trim() || '';
  const dbToken = db.get(WHATSAPP_SETTING_KEYS.accessToken)?.trim() || '';

  return {
    enabled: db.get(WHATSAPP_SETTING_KEYS.enabled) === 'true',
    phoneId: process.env.WHATSAPP_PHONE_ID?.trim() || db.get(WHATSAPP_SETTING_KEYS.phoneId)?.trim() || '',
    accessToken: envToken || dbToken,
    accessTokenSource: envToken ? 'env' : dbToken ? 'database' : 'none',
    apiVersion: process.env.WHATSAPP_API_VERSION?.trim() || DEFAULT_API_VERSION,
    language: db.get(WHATSAPP_SETTING_KEYS.language)?.trim() || DEFAULT_LANGUAGE,
    templates: {
      orderConfirmation: db.get(WHATSAPP_SETTING_KEYS.orderConfirmation)?.trim() || '',
      renewalReminder: db.get(WHATSAPP_SETTING_KEYS.renewalReminder)?.trim() || '',
    },
    orderInvoiceButton: db.get(WHATSAPP_SETTING_KEYS.orderInvoiceButton) === 'true',
  };
}

/**
 * Converts a stored profile phone number into the format the Cloud API expects:
 * country code + number, digits only (e.g. 919876543210). Returns null if the number is unusable.
 *
 * Profile numbers may be saved without a country code (e.g. 9876543210 or 09876543210); those are
 * treated as Indian numbers, matching the rules in phoneValidation.ts.
 */
export function toWhatsAppNumber(raw: string | null | undefined): string | null {
  const check = validatePhone(raw);
  if (!check.isValid || !check.normalized) return null;

  const normalized = check.normalized;
  if (normalized.startsWith('+')) return normalized.slice(1);

  const digits = normalized;
  if (digits.length === 10) return '91' + digits;
  if (digits.length === 11 && digits.startsWith('0')) return '91' + digits.slice(1);
  if (digits.length === 12 && digits.startsWith('91')) return digits;
  // Any other number without '+' is ambiguous (unknown country code): do not guess.
  return null;
}

function maskNumber(n: string): string {
  return n.length > 4 ? `${'*'.repeat(n.length - 4)}${n.slice(-4)}` : n;
}

interface SendTemplateOptions {
  kind: WhatsAppMessageKind;
  /** Raw phone number as stored on the user. */
  to: string | null | undefined;
  /** Approved template name. */
  template: string;
  /** Values for the template body placeholders {{1}}, {{2}}, ... in order. */
  bodyParams: string[];
  /** Value for {{1}} in the template's first button, when it is a dynamic URL button. */
  urlButtonParam?: string;
  userId?: string | null;
  /**
   * Unique key for this message (e.g. ORDER_CONFIRMATION:pay_123). If a message with this key was
   * already sent successfully, it is not sent again.
   */
  dedupKey?: string;
  /** Pre-loaded settings (avoids re-reading them for every message in a batch). */
  settings?: WhatsAppSettings;
}

export interface SendResult {
  sent: boolean;
  skipped?: string;
  error?: string;
}

async function logAttempt(opts: SendTemplateOptions, data: Record<string, unknown>) {
  await prisma.telemetryEvent
    .create({
      data: {
        eventType: WHATSAPP_LOG_EVENT,
        sourceId: opts.dedupKey || `${opts.kind}:${Date.now()}`,
        userId: opts.userId || null,
        metadata: JSON.stringify({
          kind: opts.kind,
          template: opts.template,
          timestamp: new Date().toISOString(),
          ...data,
        }),
      },
    })
    .catch((e: unknown) => console.error('[WhatsApp] Failed to write message log:', e));
}

/** Records a message that was not sent (shown as "Skipped" in admin), so missing messages can be traced. */
async function skip(opts: SendTemplateOptions, reason: string): Promise<SendResult> {
  await logAttempt(opts, { status: 'SKIPPED', error: reason });
  return { sent: false, skipped: reason };
}

async function alreadySent(dedupKey: string): Promise<boolean> {
  const previous = await prisma.telemetryEvent.findFirst({
    where: {
      eventType: WHATSAPP_LOG_EVENT,
      sourceId: dedupKey,
      metadata: { contains: '"status":"SENT"' },
    },
    select: { id: true },
  });
  return !!previous;
}

/** Sends one approved template message. Never throws. */
export async function sendWhatsAppTemplate(opts: SendTemplateOptions): Promise<SendResult> {
  try {
    const settings = opts.settings ?? (await getWhatsAppSettings());

    if (!settings.enabled) return { sent: false, skipped: 'disabled' };
    if (!opts.template) return skip(opts, 'template not configured');
    if (!settings.phoneId || !settings.accessToken) {
      console.error('[WhatsApp] Phone Number ID or access token missing; message not sent.');
      return skip(opts, 'Phone Number ID or access token missing');
    }

    const to = toWhatsAppNumber(opts.to);
    if (!to) return skip(opts, 'phone number on profile is missing or invalid');

    if (opts.dedupKey && (await alreadySent(opts.dedupKey))) {
      return { sent: false, skipped: 'already sent' };
    }

    const body = {
      messaging_product: 'whatsapp',
      to,
      type: 'template',
      template: {
        name: opts.template,
        language: { code: settings.language },
        components: [
          ...(opts.bodyParams.length > 0
            ? [{ type: 'body', parameters: opts.bodyParams.map(text => ({ type: 'text', text: text || '-' })) }]
            : []),
          ...(opts.urlButtonParam
            ? [{ type: 'button', sub_type: 'url', index: '0', parameters: [{ type: 'text', text: opts.urlButtonParam }] }]
            : []),
        ],
      },
    };

    const response = await fetch(`https://graph.facebook.com/${settings.apiVersion}/${settings.phoneId}/messages`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${settings.accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });

    const data: any = await response.json().catch(() => ({}));

    if (!response.ok) {
      const error = data?.error?.message || `HTTP ${response.status}`;
      console.error(`[WhatsApp] ${opts.kind} to ${maskNumber(to)} failed:`, error);
      await logAttempt(opts, { status: 'FAILED', to: maskNumber(to), error, errorCode: data?.error?.code ?? null });
      return { sent: false, error };
    }

    await logAttempt(opts, { status: 'SENT', to: maskNumber(to), messageId: data?.messages?.[0]?.id ?? null });
    return { sent: true };
  } catch (e: any) {
    const error = e?.name === 'TimeoutError' ? 'Request to WhatsApp timed out' : e?.message || String(e);
    console.error(`[WhatsApp] ${opts.kind} error:`, error);
    await logAttempt(opts, { status: 'FAILED', error });
    return { sent: false, error };
  }
}

interface MessageUser {
  id: string;
  name?: string | null;
  phone?: string | null;
}

/**
 * Order confirmation. Template body placeholders:
 *   {{1}} customer name, {{2}} what was bought (course title / plan name / gift)
 * Optional "View invoice" URL button: https://<site>/invoices/{{1}}, filled with invoiceId.
 *
 * @param orderRef   Razorpay payment / order / subscription id; used so the same order never gets two messages.
 * @param invoiceId  Id used by the /invoices/[id] page: purchase id, "sub-<eventId>" or "gift-<eventId>".
 */
export async function sendOrderConfirmation(
  user: MessageUser,
  itemName: string,
  orderRef: string,
  invoiceId?: string | null
): Promise<SendResult> {
  try {
    const settings = await getWhatsAppSettings();
    const opts: SendTemplateOptions = {
      kind: 'ORDER_CONFIRMATION',
      to: user.phone,
      template: settings.templates.orderConfirmation,
      bodyParams: [user.name?.trim() || 'Learner', itemName],
      urlButtonParam: settings.orderInvoiceButton ? invoiceId || undefined : undefined,
      userId: user.id,
      dedupKey: `ORDER_CONFIRMATION:${orderRef}`,
      settings,
    };
    if (!settings.enabled) return { sent: false, skipped: 'disabled' };
    if (settings.orderInvoiceButton && !invoiceId) {
      // The approved template requires the button value; sending without it would be rejected by Meta.
      console.error(`[WhatsApp] Order confirmation for ${orderRef} skipped: invoice id missing.`);
      return skip(opts, 'invoice id missing');
    }
    return await sendWhatsAppTemplate(opts);
  } catch (e: any) {
    console.error('[WhatsApp] Order confirmation error:', e?.message || e);
    return { sent: false, error: e?.message || String(e) };
  }
}

/**
 * Order confirmation for payment flows, sent after the response: a slow or failing WhatsApp call
 * never delays or breaks the payment request (e.g. Razorpay webhook retries).
 *
 * Uses Next.js after(), which keeps the function running until the send finishes. A plain
 * unawaited promise is not enough on serverless hosts such as Vercel: the function is frozen
 * as soon as the response is sent, and the WhatsApp request is lost.
 */
export function queueOrderConfirmation(
  user: MessageUser,
  itemName: string,
  orderRef: string,
  invoiceId?: string | null
): void {
  const send = () =>
    sendOrderConfirmation(user, itemName, orderRef, invoiceId).catch((e: unknown) =>
      console.error('[WhatsApp] Order confirmation error:', e)
    );
  try {
    after(send);
  } catch {
    // Outside a request (e.g. a script): send directly instead.
    void send();
  }
}

/** Formats an expiry date for the renewal message, e.g. "5 Dec 2026" (India time). */
export function formatExpiryDate(date: Date): string {
  return new Intl.DateTimeFormat('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'Asia/Kolkata',
  }).format(date);
}

/**
 * Renewal reminder. Template body placeholders:
 *   {{1}} customer name, {{2}} plan expiry date
 *
 * Sent at most once per user per expiry date.
 */
export async function sendRenewalReminder(
  user: MessageUser,
  expiresAt: Date,
  settings?: WhatsAppSettings
): Promise<SendResult> {
  try {
    if (!user.phone) return { sent: false, skipped: 'no phone number' };
    const s = settings ?? (await getWhatsAppSettings());
    return await sendWhatsAppTemplate({
      kind: 'RENEWAL_REMINDER',
      to: user.phone,
      template: s.templates.renewalReminder,
      bodyParams: [user.name?.trim() || 'Learner', formatExpiryDate(expiresAt)],
      userId: user.id,
      dedupKey: `RENEWAL_REMINDER:${user.id}:${expiresAt.toISOString().slice(0, 10)}`,
      settings: s,
    });
  } catch (e: any) {
    console.error('[WhatsApp] Renewal reminder error:', e?.message || e);
    return { sent: false, error: e?.message || String(e) };
  }
}

/** Human-readable plan name for messages, e.g. planLabel('GOLD', 'YEARLY') -> "Gold Yearly plan". */
export function planLabel(plan: string, interval?: string | null): string {
  const title = (s: string) => s.charAt(0).toUpperCase() + s.slice(1).toLowerCase();
  return [title(plan), interval ? title(interval) : null, 'plan'].filter(Boolean).join(' ');
}
