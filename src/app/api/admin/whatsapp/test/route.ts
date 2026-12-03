import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { getWhatsAppSettings, sendWhatsAppTemplate, formatExpiryDate } from '@/lib/whatsapp';

/**
 * Admin-only: sends one test message to a given number using the saved template,
 * with sample values, so the setup can be checked without making a real purchase.
 * Body: { to: string, type: 'orderConfirmation' | 'renewalReminder' }
 */
export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user || (user.role !== 'ADMIN' && user.role !== 'SUPER_ADMIN')) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const body = await req.json();
    const type = body.type === 'renewalReminder' ? 'renewalReminder' : 'orderConfirmation';
    const settings = await getWhatsAppSettings();

    if (!settings.enabled) {
      return NextResponse.json({ error: 'WhatsApp is turned off. Enable it and save first.' }, { status: 400 });
    }

    const template = settings.templates[type];
    const sampleDate = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000);
    const bodyParams =
      type === 'renewalReminder'
        ? [user.name || 'Test User', formatExpiryDate(sampleDate)]
        : [user.name || 'Test User', 'Sample Course (test message)'];

    // With the "View invoice" button on, the test links to the admin's own membership invoice page.
    const urlButtonParam =
      type === 'orderConfirmation' && settings.orderInvoiceButton ? `sub-${user.id}` : undefined;

    const result = await sendWhatsAppTemplate({
      kind: 'TEST',
      to: typeof body.to === 'string' ? body.to : '',
      template,
      bodyParams,
      urlButtonParam,
      userId: user.id,
      settings,
    });

    if (result.sent) return NextResponse.json({ success: true });
    return NextResponse.json({ error: result.error || `Not sent: ${result.skipped}` }, { status: 400 });
  } catch (error: any) {
    return NextResponse.json({ error: error.message || 'Test message failed' }, { status: 500 });
  }
}
