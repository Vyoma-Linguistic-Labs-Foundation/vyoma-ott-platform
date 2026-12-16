import prisma from '@/lib/prisma';
import { revalidatePath } from 'next/cache';
import Link from 'next/link';
import { ui, pill } from '../components/adminUi';
import { getDefaultSubject, getDefaultBody, verifySmtpConnection } from '@/lib/mail';
import EmailTemplateManager from './EmailTemplateManager';
import TriggerLifecycleButton from './TriggerLifecycleButton';
import MailmodoSettings from './MailmodoSettings';
import { getMailmodoConfig } from '@/lib/mailmodo';
import { requireStaff } from '@/lib/auth';
import EmojiIcon from '@/app/components/EmojiIcon';

async function getSetting(key: string) {
  try {
    // Standard decoupled direct fallback
    const result = await prisma.systemSetting.findUnique({ where: { key } });
    return result?.value || '';
  } catch(e) { return ''; }
}

export default async function EmailSettingsPage() {
  const connectionStatus = await verifySmtpConnection();

  const smtpHost = await getSetting('SMTP_HOST') || 'smtp.gmail.com';
  const smtpPort = await getSetting('SMTP_PORT') || '587';
  const smtpUser = await getSetting('SMTP_USER') || '';
  // The saved app password never goes to the browser; the form only shows whether one is set.
  const smtpPassSet = Boolean(await getSetting('SMTP_PASS'));
  const smtpFromEnv = !smtpUser && Boolean(process.env.SMTP_USER || process.env.GMAIL_USER);

  // Fetch staff and recent sample users to configure mock transmission presets without scanning thousands of rows
  const users = await prisma.user.findMany({
    select: { id: true, name: true, email: true },
    orderBy: [{ role: 'asc' }, { createdAt: 'desc' }],
    take: 50,
  });

  // Mailmodo (promotional). The saved API key never goes to the browser; only whether one is set.
  const mm = await getMailmodoConfig();
  const mmEnabledSetting = (await getSetting('MAILMODO_ENABLED')) === 'true';
  const mmKeySaved = Boolean(await getSetting('MAILMODO_API_KEY'));
  let mmLastSync = null;
  try { mmLastSync = JSON.parse(await getSetting('MAILMODO_LAST_SYNC') || 'null'); } catch {}
  const [optedIn, optedOut] = await Promise.all([
    prisma.user.count({ where: { marketingEmails: true } }),
    prisma.user.count({ where: { marketingEmails: false } }),
  ]);

  // Daily automatic emails run only when the server lists them (stack parameter ScheduledJobs)
  const scheduledJobs = (process.env.SCHEDULED_JOBS || '').split(',').map(j => j.trim()).filter(Boolean);
  const dailyEmailsOn = scheduledJobs.includes('lifecycle-emails');

  const templateKeys = ['WELCOME', 'LEAD_WELCOME', 'WINBACK', 'RENEWAL', 'UPGRADE'];
  const savedTemplates = [];

  for (const key of templateKeys) {
    const sSetting = await prisma.systemSetting.findUnique({ where: { key: `TEMPLATE_${key}_SUBJECT` } });
    const bSetting = await prisma.systemSetting.findUnique({ where: { key: `TEMPLATE_${key}_BODY` } });

    if (sSetting || bSetting) {
      savedTemplates.push({
        key,
        subject: sSetting?.value || getDefaultSubject(key),
        body: bSetting?.value || getDefaultBody(key)
      });
    }
  }

  const defaultSubjects = {
    WELCOME: getDefaultSubject('WELCOME'),
    LEAD_WELCOME: getDefaultSubject('LEAD_WELCOME'),
    WINBACK: getDefaultSubject('WINBACK'),
    RENEWAL: getDefaultSubject('RENEWAL'),
    UPGRADE: getDefaultSubject('UPGRADE'),
  };

  const defaultBodies = {
    WELCOME: getDefaultBody('WELCOME'),
    LEAD_WELCOME: getDefaultBody('LEAD_WELCOME'),
    WINBACK: getDefaultBody('WINBACK'),
    RENEWAL: getDefaultBody('RENEWAL'),
    UPGRADE: getDefaultBody('UPGRADE'),
  };

  async function saveSettings(formData: FormData) {
    "use server";
    await requireStaff('admin');
    const host = formData.get('host') as string;
    const port = formData.get('port') as string;
    const user = formData.get('user') as string;
    const pass = formData.get('pass') as string;

    const updates = [
      { k: 'SMTP_HOST', v: host },
      { k: 'SMTP_PORT', v: port },
      { k: 'SMTP_USER', v: user },
      // Blank password field = keep the saved one
      ...(pass ? [{ k: 'SMTP_PASS', v: pass }] : []),
    ];

    for (const update of updates) {
      if (update.v !== undefined && update.v !== null) {
        await prisma.systemSetting.upsert({
          where: { key: update.k },
          update: { value: update.v },
          create: { key: update.k, value: update.v },
        });
      }
    }
    revalidatePath('/admin/email-settings');
  }

  const promoVia = mm.enabled ? 'mailmodo' : 'gmail';
  const gmailOk = connectionStatus.success;

  return (
    <div style={ui.page}>

      {/* HEADER */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '20px', marginBottom: '24px' }}>
        <div>
          <h1 style={ui.h1}><EmojiIcon char="✉" /> Email</h1>
          <p style={ui.intro}>
            <strong style={{ color: '#ddd' }}>Account emails</strong> (welcome, password reset, receipts, renewal reminders) always go through Gmail.{' '}
            <strong style={{ color: '#ddd' }}>Promotional emails</strong> (win-back, upgrade and the blasts sent from Campaigns) go through Mailmodo when it is on,
            and only to users who allow offers.
          </p>
        </div>
        <Link href="/admin" style={{ ...ui.secondaryBtn, textDecoration: 'none', whiteSpace: 'nowrap' }}>← Back</Link>
      </div>

      {/* STATUS */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '16px' }}>
        <div style={ui.card}>
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: '10px', alignItems: 'center' }}>
            <strong style={{ color: '#fff' }}>Account emails</strong>
            <span style={pill(gmailOk ? 'ok' : 'warn')}>{gmailOk ? 'WORKING' : 'NOT WORKING'}</span>
          </div>
          <p style={{ ...ui.hint, fontSize: '0.8rem', marginTop: '10px' }}>
            {gmailOk
              ? <>Sent from {smtpUser || (smtpFromEnv ? 'the Gmail account set on the server' : 'Gmail')}.</>
              : <>Gmail is not connected{connectionStatus.reason ? ` (${connectionStatus.reason})` : ''}. Fix it under Settings → Gmail below.</>}
          </p>
        </div>

        <div style={ui.card}>
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: '10px', alignItems: 'center' }}>
            <strong style={{ color: '#fff' }}>Promotional emails</strong>
            <span style={pill(mm.enabled ? 'ok' : 'off')}>{mm.enabled ? 'MAILMODO' : 'VIA GMAIL'}</span>
          </div>
          <p style={{ ...ui.hint, fontSize: '0.8rem', marginTop: '10px' }}>
            {optedIn} users allow offers, {optedOut} turned them off.
            {mm.enabled && <> Contacts last synced {mmLastSync ? new Date(mmLastSync.at).toLocaleString('en-IN') : 'never'}.</>}
            {!mm.enabled && <> Mailmodo is off, so promotions use Gmail. Set it up under Settings → Mailmodo below.</>}
          </p>
        </div>

        <div style={ui.card}>
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: '10px', alignItems: 'center' }}>
            <strong style={{ color: '#fff' }}>Daily automatic emails</strong>
            <span style={pill(dailyEmailsOn ? 'ok' : 'off')}>{dailyEmailsOn ? 'ON' : 'OFF'}</span>
          </div>
          <p style={{ ...ui.hint, fontSize: '0.8rem', marginTop: '10px' }}>
            Win-back (7 days inactive), renewal reminder (plan ending) and upgrade (free users).{' '}
            {dailyEmailsOn ? 'Sent every morning.' : 'Not scheduled on this server; you can still send them by hand.'}
          </p>
          <TriggerLifecycleButton />
        </div>
      </div>

      {/* WORDING */}
      <div style={ui.section}>
        <h2 style={ui.h2}>Email wording</h2>
        <p style={ui.sectionIntro}>Edit the subject and text of each automatic email, preview it, and send yourself a test.</p>
        <EmailTemplateManager
          users={users}
          savedTemplates={savedTemplates}
          defaultSubjects={defaultSubjects}
          defaultBodies={defaultBodies}
          promoVia={promoVia}
        />
      </div>

      {/* SETTINGS */}
      <div style={ui.section}>
        <h2 style={ui.h2}>Settings</h2>
        <p style={ui.sectionIntro}>Connections to the email services. You rarely need to change these.</p>

        <details id="gmail" open={!gmailOk} style={ui.details}>
          <summary style={ui.summary}>
            <span>Gmail (account emails)</span>
            <span style={pill(gmailOk ? 'ok' : 'warn')}>{gmailOk ? 'CONNECTED' : 'NOT CONNECTED'}</span>
          </summary>
          <div style={ui.detailsBody}>
            {smtpFromEnv && (
              <p style={{ ...ui.hint, fontSize: '0.8rem', marginTop: 0 }}>
                A Gmail account is set on the server. Anything saved here is used instead of it.
              </p>
            )}
            <form action={saveSettings} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '16px' }}>
              <label style={ui.label}>
                Server (host)
                <input required type="text" name="host" defaultValue={smtpHost} placeholder="smtp.gmail.com" style={ui.input} />
              </label>
              <label style={ui.label}>
                Port
                <input required type="text" name="port" defaultValue={smtpPort} placeholder="587" style={ui.input} />
              </label>
              <label style={ui.label}>
                Gmail address
                <input required type="email" name="user" defaultValue={smtpUser} placeholder="name@gmail.com" style={ui.input} />
              </label>
              <label style={ui.label}>
                App password
                <input type="password" name="pass" autoComplete="new-password" placeholder={smtpPassSet ? 'Saved. Leave blank to keep it' : 'Not set'} style={ui.input} />
                <span style={ui.hint}>A 16-character Google App Password, not the normal Gmail password.</span>
              </label>
              <div style={{ gridColumn: '1 / -1' }}>
                <button type="submit" style={ui.primaryBtn}>Save Gmail settings</button>
              </div>
            </form>
          </div>
        </details>

        <details id="mailmodo" open={!mm.enabled} style={ui.details}>
          <summary style={ui.summary}>
            <span>Mailmodo (promotional emails)</span>
            <span style={pill(mm.enabled ? 'ok' : 'off')}>{mm.enabled ? 'ON' : 'OFF'}</span>
          </summary>
          <div style={ui.detailsBody}>
            <MailmodoSettings
              enabled={mmEnabledSetting}
              apiKeySaved={mmKeySaved}
              apiKeyFromEnv={mm.apiKeyFromEnv}
              listName={mm.listName}
              listId={mm.listId}
              campaignId={mm.campaignId}
              lastSync={mmLastSync}
            />
          </div>
        </details>
      </div>
    </div>
  );
}
