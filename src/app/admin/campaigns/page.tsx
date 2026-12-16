import prisma from '@/lib/prisma';
import { revalidatePath } from 'next/cache';
import { sendPromotionalBlast } from '@/lib/promotions';
import EmailCampaignForge from '../components/EmailCampaignForge';
import { requireStaff } from '@/lib/auth';
import { sendPushBlast } from '@/lib/push';
import { invalidateSettingsCache } from '@/lib/settings';
import { redirect } from 'next/navigation';
import { getMailmodoConfig } from '@/lib/mailmodo';
import { ui, pill, message } from '../components/adminUi';
import EmojiIcon from '@/app/components/EmojiIcon';

async function getSetting(key: string) {
  try {
    const res = await prisma.systemSetting.findUnique({ where: { key } });
    return res?.value || "";
  } catch (e) { return ""; }
}

export default async function CampaignsPage({ searchParams }: { searchParams: Promise<{ push?: string }> }) {
  const pushStatus = (await searchParams).push || '';
  const appId = await getSetting('ONESIGNAL_APP_ID');
  // The saved REST API key never goes to the browser; the form only shows whether one is set.
  const apiKeySet = Boolean(await getSetting('ONESIGNAL_API_KEY'));
  // Promotional mail goes to opted-in users and to subscribed email-form leads without an account
  const [optedInUsers, subscribedLeads] = await Promise.all([
    prisma.user.count({ where: { marketingEmails: true } }),
    prisma.lead.count({ where: { status: 'SUBSCRIBED', userId: null } }),
  ]);
  const totalUsersCount = optedInUsers + subscribedLeads;
  const emailVia = (await getMailmodoConfig()).enabled ? 'mailmodo' : 'gmail';
  const pushReady = Boolean(appId && apiKeySet);

  // Server Action: Loop over users and dispatch email blast
  async function dispatchEmailCampaign(fd: FormData) {
    "use server";
    await requireStaff('content');
    const subject = fd.get('subject') as string;
    const bannerUrl = fd.get('bannerUrl') as string;
    const body = fd.get('body') as string;
    const ctaText = fd.get('ctaText') as string;
    const ctaUrl = fd.get('ctaUrl') as string;

    // Opted-in users only; through Mailmodo once it is enabled, otherwise SMTP
    return sendPromotionalBlast({ subject, bannerUrl, body, ctaText, ctaUrl });
  }

  async function saveConfig(fd: FormData) {
    "use server";
    await requireStaff('admin');
    const aid = fd.get('appId') as string;
    const akey = fd.get('apiKey') as string;
    
    const now = new Date();
    await prisma.systemSetting.upsert({
      where: { key: 'ONESIGNAL_APP_ID' },
      update: { value: aid, updatedAt: now },
      create: { key: 'ONESIGNAL_APP_ID', value: aid, updatedAt: now }
    });
    // Blank key field = keep the saved one
    if (akey) {
      await prisma.systemSetting.upsert({
        where: { key: 'ONESIGNAL_API_KEY' },
        update: { value: akey, updatedAt: now },
        create: { key: 'ONESIGNAL_API_KEY', value: akey, updatedAt: now }
      });
    }
    
    invalidateSettingsCache();
    revalidatePath('/admin/campaigns');
  }

  async function dispatchBlast(fd: FormData) {
    "use server";
    await requireStaff('content');
    const title = String(fd.get('title') || '').trim();
    const message = String(fd.get('message') || '').trim();
    const url = String(fd.get('url') || '').trim();

    // Goes to every subscribed browser with offers on (tag promotions = on)
    const result = await sendPushBlast({ title, body: message, url: url || undefined });
    const status = result.success ? `sent-${result.recipients ?? 0}` : 'failed';
    redirect(`/admin/campaigns?push=${status}`);
  }

  return (
    <div style={{ ...ui.page, paddingBottom: '50px' }}>
      <div style={{ marginBottom: '24px' }}>
        <h1 style={ui.h1}><EmojiIcon char="📣" /> Campaigns</h1>
        <p style={ui.intro}>
          Send one message to all users at once, as an email or a browser notification. Only users who allow offers receive them.
          The automatic emails (welcome, win-back, renewal, upgrade) are edited under Email.
        </p>
        <div style={{ display: 'flex', gap: '10px', marginTop: '14px', flexWrap: 'wrap' }}>
          <a href="#email" style={{ ...ui.secondaryBtn, textDecoration: 'none', padding: '8px 16px' }}><EmojiIcon char="✉" /> Email</a>
          <a href="#push" style={{ ...ui.secondaryBtn, textDecoration: 'none', padding: '8px 16px' }}><EmojiIcon char="🔔" /> Browser notification</a>
        </div>
      </div>

      {/* EMAIL */}
      <div id="email" style={{ scrollMarginTop: '20px' }}>
        <EmailCampaignForge totalUsersCount={totalUsersCount} via={emailVia} dispatchEmailCampaign={dispatchEmailCampaign} />
      </div>

      {/* PUSH */}
      <div id="push" style={{ ...ui.card, marginTop: '30px', scrollMarginTop: '20px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '12px', flexWrap: 'wrap' }}>
          <div>
            <h2 style={ui.h2}><EmojiIcon char="🔔" /> Browser notification to all users</h2>
            <p style={{ ...ui.sectionIntro, marginBottom: 0 }}>
              Appears on the computer or phone of everyone who turned on notifications and allows offers. Sent through OneSignal.
              For scheduled or targeted notifications, use the OneSignal dashboard.
            </p>
          </div>
          <span style={pill(pushReady ? 'ok' : 'warn')}>{pushReady ? 'READY' : 'NOT SET UP'}</span>
        </div>

        {pushStatus && (
          <div role="status" style={{ ...message(pushStatus.startsWith('sent')), marginTop: '18px' }}>
            {pushStatus.startsWith('sent')
              ? `Notification sent to ${pushStatus.slice(5)} browsers.`
              : 'The notification was not sent. Check the OneSignal settings below.'}
          </div>
        )}

        {pushReady ? (
          <form action={dispatchBlast} style={{ display: 'flex', flexDirection: 'column', gap: '16px', marginTop: '20px' }}>
            <label style={ui.label}>
              Title
              <input required type="text" name="title" maxLength={60} placeholder="e.g. New course: Bhagavad Gita chapter 2" style={ui.input} />
            </label>
            <label style={ui.label}>
              Message
              <textarea required name="message" rows={3} maxLength={160} placeholder="One or two short sentences" style={{ ...ui.input, resize: 'vertical' }} />
            </label>
            <label style={ui.label}>
              Opens this page when clicked (optional)
              <input type="text" name="url" placeholder="/explore or https://…" style={ui.input} />
              <span style={ui.hint}>Leave empty to open the home page.</span>
            </label>
            <div>
              <button type="submit" style={ui.primaryBtn}>Send notification</button>
            </div>
          </form>
        ) : (
          <p style={{ ...message(false), marginTop: '18px' }}>
            Add the OneSignal App ID and REST API key under &ldquo;Notification settings&rdquo; below to send notifications.
          </p>
        )}
      </div>

      {/* SETTINGS */}
      <details open={!pushReady} style={{ ...ui.details, marginTop: '30px' }}>
        <summary style={ui.summary}>
          <span>Notification settings (OneSignal)</span>
          <span style={pill(pushReady ? 'ok' : 'warn')}>{pushReady ? 'CONNECTED' : 'NOT CONNECTED'}</span>
        </summary>
        <div style={ui.detailsBody}>
          <form action={saveConfig} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '16px' }}>
            <label style={ui.label}>
              App ID
              <input type="text" name="appId" defaultValue={appId} placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx" style={ui.input} />
              <span style={ui.hint}>OneSignal → Settings → Keys &amp; IDs. Use a separate OneSignal app for dev and for the live site.</span>
            </label>
            <label style={ui.label}>
              REST API key
              <input type="password" name="apiKey" autoComplete="new-password" placeholder={apiKeySet ? 'Saved. Leave blank to keep it' : 'Not set'} style={ui.input} />
            </label>
            <div style={{ gridColumn: '1 / -1' }}>
              <button type="submit" style={ui.secondaryBtn}>Save notification settings</button>
            </div>
          </form>
        </div>
      </details>
    </div>
  );
}
