import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { getCurrentUser } from '@/lib/auth';
import { getWhatsAppSettings, WHATSAPP_SETTING_KEYS, WHATSAPP_LOG_EVENT } from '@/lib/whatsapp';

async function requireAdminUser() {
  const user = await getCurrentUser();
  return user && (user.role === 'ADMIN' || user.role === 'SUPER_ADMIN') ? user : null;
}

/** Returns the settings for the admin screen. The access token itself is never sent to the browser. */
export async function GET() {
  if (!(await requireAdminUser())) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const settings = await getWhatsAppSettings();

    const recent = await prisma.telemetryEvent.findMany({
      where: { eventType: WHATSAPP_LOG_EVENT },
      orderBy: { createdAt: 'desc' },
      take: 20,
    });

    return NextResponse.json({
      enabled: settings.enabled,
      phoneId: settings.phoneId,
      phoneIdFromEnv: !!process.env.WHATSAPP_PHONE_ID?.trim(),
      accessTokenSet: settings.accessTokenSource !== 'none',
      accessTokenSource: settings.accessTokenSource,
      apiVersion: settings.apiVersion,
      language: settings.language,
      templates: settings.templates,
      orderInvoiceButton: settings.orderInvoiceButton,
      recentMessages: recent.map((r: { id: string; createdAt: Date; metadata: string | null }) => {
        let meta: any = {};
        try { meta = JSON.parse(r.metadata || '{}'); } catch {}
        return {
          id: r.id,
          createdAt: r.createdAt,
          kind: meta.kind,
          status: meta.status,
          to: meta.to,
          template: meta.template,
          error: meta.error,
        };
      }),
    });
  } catch (error) {
    console.error('Load WhatsApp Settings Error:', error);
    return NextResponse.json({ error: 'Failed to fetch settings' }, { status: 500 });
  }
}

/**
 * Saves the settings. `accessToken` is only changed when a new non-empty value is sent,
 * or cleared when `clearAccessToken` is true.
 */
export async function POST(req: Request) {
  if (!(await requireAdminUser())) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const body = await req.json();
    const clean = (v: unknown) => (typeof v === 'string' ? v.trim() : '');

    const updates: { key: string; value: string }[] = [
      { key: WHATSAPP_SETTING_KEYS.enabled, value: body.enabled ? 'true' : 'false' },
      { key: WHATSAPP_SETTING_KEYS.phoneId, value: clean(body.phoneId) },
      { key: WHATSAPP_SETTING_KEYS.language, value: clean(body.language) || 'en' },
      { key: WHATSAPP_SETTING_KEYS.orderConfirmation, value: clean(body.templates?.orderConfirmation) },
      { key: WHATSAPP_SETTING_KEYS.renewalReminder, value: clean(body.templates?.renewalReminder) },
      { key: WHATSAPP_SETTING_KEYS.orderInvoiceButton, value: body.orderInvoiceButton ? 'true' : 'false' },
    ];

    const newToken = clean(body.accessToken);
    if (newToken) {
      updates.push({ key: WHATSAPP_SETTING_KEYS.accessToken, value: newToken });
    } else if (body.clearAccessToken === true) {
      updates.push({ key: WHATSAPP_SETTING_KEYS.accessToken, value: '' });
    }

    await prisma.$transaction(
      updates.map(({ key, value }) =>
        prisma.systemSetting.upsert({
          where: { key },
          update: { value },
          create: { key, value },
        })
      )
    );

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Save WhatsApp Settings Error:', error);
    return NextResponse.json({ error: 'Failed to save settings' }, { status: 500 });
  }
}
