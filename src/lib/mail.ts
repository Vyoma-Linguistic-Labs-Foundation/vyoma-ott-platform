import nodemailer from 'nodemailer';
import prisma from './prisma';

async function getDynamicTransporter() {
  const settingsRaw = await prisma.systemSetting.findMany({
    where: {
      key: {
        startsWith: 'SMTP_'
      }
    }
  });
  const settings: Record<string, string> = {};
  if (Array.isArray(settingsRaw)) {
    settingsRaw.forEach((s: any) => { settings[s.key] = s.value; });
  }

  const host = settings['SMTP_HOST'] || process.env.SMTP_HOST || 'smtp.gmail.com';
  const port = parseInt(settings['SMTP_PORT'] || process.env.SMTP_PORT || '587');
  const user = settings['SMTP_USER'] || process.env.SMTP_USER || process.env.GMAIL_USER || '';
  const pass = settings['SMTP_PASS'] || process.env.SMTP_PASS || process.env.GMAIL_PASS || '';

  if (!user || !pass) {
    console.log("[Mail System] SMTP not fully initialized. Skipping dispatch.");
    return null;
  }

  return nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    auth: { user, pass },
  });
}

export async function verifySmtpConnection() {
  try {
    const transporter = await getDynamicTransporter();
    if (!transporter) return { success: false, reason: 'Credentials not configured' };
    await transporter.verify();
    return { success: true };
  } catch (error: any) {
    return { success: false, reason: error.message };
  }
}


function escapeHtml(str: string): string {
  return (str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function getLuxuryWrap(contentHtml: string, preheader: string) {
  const siteUrl = process.env.NEXT_PUBLIC_BASE_URL || 'https://digitalsanskrit.com';
  return `
    <!DOCTYPE html>
    <html>
    <head>
      <meta name="viewport" content="width=device-width, initial-scale=1.0"/>
      <style>
        body { background-color: #000; font-family: -apple-system, BlinkMacSystemFont, sans-serif; color: #fff; margin: 0; padding: 0; }
        .wrap { max-width: 600px; margin: 0 auto; background: #0a0a0a; border: 1px solid #222; padding: 40px; border-radius: 16px; margin-top: 40px; }
        .brand { font-size: 24px; font-weight: 900; color: #f26422; text-transform: uppercase; letter-spacing: 2px; margin-bottom: 30px; text-align: center;}
        h1 { font-size: 22px; margin-bottom: 15px; }
        p { color: #ccc; font-size: 16px; line-height: 1.6; }
        .btn { display: inline-block; padding: 15px 30px; background: #f26422; color: #fff; text-decoration: none; border-radius: 8px; font-weight: bold; margin-top: 20px; }
        .footer { margin-top: 40px; font-size: 12px; color: #666; text-align: center; border-top: 1px solid #222; padding-top: 20px; }
      </style>
    </head>
    <body>
      <div style="display:none; max-height:0; overflow:hidden;">${preheader}</div>
      <div class="wrap">
        <div class="brand">Vyoma OTT</div>
        ${contentHtml}
        <div class="footer">
          © 2026 Vyoma Linguistic Labs Foundation. All rights reserved.<br />
          <a href="${siteUrl}/profile#email-preferences" style="color: #888; text-decoration: underline; margin-top: 8px; display: inline-block;">Manage email preferences</a>
        </div>
      </div>
    </body>
    </html>
  `;
}

export function getDefaultSubject(key: string): string {
  switch (key) {
    case 'WELCOME':
      return 'Welcome to Vyoma - Your Vedic Portal is Ready!';
    case 'WINBACK':
      return 'We Miss You at Vyoma - Reconnect with Vedic Knowledge';
    case 'RENEWAL':
      return 'Action Required: Keep Your Premium Access Active';
    case 'UPGRADE':
      return 'Elevate Your Sanskrit Journey: Upgrade to Premium';
    case 'LEAD_WELCOME':
      return 'You are subscribed to Vyoma updates';
    default:
      return 'Notification from Vyoma';
  }
}

export function getDefaultBody(key: string): string {
  switch (key) {
    case 'WELCOME':
      return `<h1>Auspicious Beginnings, {{name}}!</h1>
<p>Your global key to deep Vedic insights and curated curricular streams has been provisioned successfully.</p>
<p>You now hold unfettered access to our fundamental knowledge plan. Begin iterating through your chosen taxonomy path immediately.</p>
<a href="{{platform_url}}" class="btn">Enter Platform</a>`;
    case 'WINBACK':
      return `<h1>Pranam, {{name}}!</h1>
<p>It's been a while since we saw you on the platform. The path of wisdom is a continuous journey, and we have uploaded new Sanskrit streams and interactive games since your last session.</p>
<p>Come back today to continue your study and keep earning coins towards exclusive rewards!</p>
<a href="{{platform_url}}" class="btn">Resume Learning</a>`;
    case 'RENEWAL':
      return `<h1>Pranam, {{name}}!</h1>
<p>Your premium access plan is expiring soon (or has expired). To ensure uninterrupted access to your active courses, quizzes, and digital certificates, please renew your subscription today.</p>
<p>Choose from our flexible annual or monthly Gold & Platinum plans designed for serious learners.</p>
<a href="{{platform_url}}/subscribe" class="btn">Renew Subscription Now</a>`;
    case 'UPGRADE':
      return `<h1>Unlock the Full Horizon, {{name}}!</h1>
<p>You are currently on our free plan. Did you know that Premium Gold & Platinum learners get access to unlimited audiobooks, interactive Sanskrit grammar quizzes, and digital certifications?</p>
<p>Upgrade today and take your learning to the next level.</p>
<a href="{{platform_url}}/subscribe" class="btn">View Premium Plans</a>`;
    case 'LEAD_WELCOME':
      return `<h1>Namaste {{name}}!</h1>
<p>Thank you for subscribing. We will email you about new Sanskrit courses, releases and special offers from Vyoma.</p>
<p>Meanwhile, you can start with our free content today.</p>
<a href="{{platform_url}}/whats-new" class="btn">See what's new</a>
<p style="font-size:12px;color:#888;margin-top:28px;">Not interested any more? <a href="{{unsubscribe_url}}" style="color:#888;">Unsubscribe</a></p>`;
    default:
      return `<p>Hello {{name}}, you have a new update from Vyoma!</p>`;
  }
}

/**
 * Subject and body of an admin-editable template (Admin → Email Settings → Email Templates), with
 * {{variables}} filled in. Values are HTML-escaped in the body (a user's name is user input).
 */
export async function renderEmailTemplate(templateKey: string, templateVars: Record<string, string>) {
  const [sSetting, bSetting] = await Promise.all([
    prisma.systemSetting.findUnique({ where: { key: `TEMPLATE_${templateKey}_SUBJECT` } }),
    prisma.systemSetting.findUnique({ where: { key: `TEMPLATE_${templateKey}_BODY` } }),
  ]);
  let subject = sSetting?.value || getDefaultSubject(templateKey);
  let body = bSetting?.value || getDefaultBody(templateKey);
  for (const [k, v] of Object.entries(templateVars)) {
    const regex = new RegExp(`{{${k}}}`, 'g');
    subject = subject.replace(regex, () => v);
    body = body.replace(regex, () => escapeHtml(v));
  }
  return { subject, body };
}

/** Inner HTML of an admin email blast: banner, greeting, the admin's HTML and the button. */
export function buildBlastContent(o: { greeting: string; bannerUrl?: string; bodyHtml: string; ctaText?: string; ctaUrl?: string }) {
  return `
    ${o.bannerUrl ? `<div style="text-align: center; margin-bottom: 25px;"><img src="${o.bannerUrl}" alt="Campaign Banner" style="max-width: 100%; border-radius: 8px; border: 1px solid #222;" /></div>` : ''}
    <h1>${escapeHtml(o.greeting)}</h1>
    <div style="font-size: 16px; line-height: 1.6; margin-top: 15px;">
      ${o.bodyHtml}
    </div>
    ${(o.ctaText && o.ctaUrl) ? `<div style="text-align: center; margin-top: 30px;"><a href="${o.ctaUrl}" class="btn">${o.ctaText}</a></div>` : ''}
  `;
}

export async function sendTemplatedEmail(to: string, templateKey: string, templateVars: Record<string, string>) {
  const transporter = await getDynamicTransporter();
  if (!transporter) {
    console.log(`[Mail System] SMTP not configured. Simulating email dispatch for ${templateKey} to ${to}`);
    return;
  }

  const { subject, body } = await renderEmailTemplate(templateKey, templateVars);
  const html = getLuxuryWrap(body, subject);

  await transporter.sendMail({
    from: `"Vyoma Portal" <${(transporter.options as any).auth?.user}>`,
    to,
    subject,
    html
  });
}

export async function sendWelcomeEmail(to: string, name: string) {
  const platformUrl = process.env.NEXT_PUBLIC_BASE_URL || 'http://localhost:3000';
  await sendTemplatedEmail(to, 'WELCOME', { name, platform_url: platformUrl }).catch(console.error);
}

/** Confirmation to a visitor who subscribed with the email form (not a registered user). */
export async function sendLeadWelcomeEmail(to: string, name: string, unsubscribeUrl: string) {
  const platformUrl = process.env.NEXT_PUBLIC_BASE_URL || 'http://localhost:3000';
  await sendTemplatedEmail(to, 'LEAD_WELCOME', { name, platform_url: platformUrl, unsubscribe_url: unsubscribeUrl }).catch(console.error);
}

export async function sendPasswordResetEmail(to: string, resetUrl: string) {
  try {
    const transporter = await getDynamicTransporter();
    if (!transporter) {
      console.warn(`[Mail System] Cannot send password reset to ${to}: SMTP credentials not configured in Admin Email Settings.`);
      return { success: false, reason: 'SMTP mail gateway credentials not configured in Admin Email Settings' };
    }

    const html = getLuxuryWrap(`
      <h2 style="color: #fff; font-size: 24px; margin-bottom: 20px;">Password Reset Request</h2>
      <p>We received a request to reset the password for your Vyoma Digitalsanskrit account.</p>
      <p>If you made this request, please click the button below to set a new password. This link will expire in 1 hour.</p>
      <div style="text-align: center; margin: 30px 0;">
        <a href="${resetUrl}" style="background: linear-gradient(135deg, #f26422 0%, #ff8c53 100%); color: #fff; padding: 14px 28px; text-decoration: none; border-radius: 8px; font-weight: bold; display: inline-block; box-shadow: 0 10px 25px rgba(242, 100, 34, 0.4);">Reset Password</a>
      </div>
      <p style="color: #aaa; font-size: 13px;">If you did not request this, you can safely ignore this email.</p>
    `, "Password Reset Request");

    await transporter.sendMail({
      from: `"Vyoma Security" <${(transporter.options as any).auth?.user}>`,
      to,
      subject: `🔒 Password Reset Request - Digitalsanskrit OTT`,
      html
    });

    console.log(`[Mail System] Password reset email successfully dispatched to ${to}`);
    return { success: true };
  } catch (err: any) {
    console.error(`[Mail System] Error sending password reset email to ${to}:`, err);
    return { success: false, reason: err?.message || String(err) };
  }
}

/**
 * Renewal payment trouble. `final: false` → the charge failed and Razorpay will retry (access continues
 * for a few days); `final: true` → retries are over and the paid plan has ended.
 */
export async function sendPaymentFailedNotification(to: string, opts: { final: boolean; graceDays?: number }) {
  const transporter = await getDynamicTransporter();
  if (!transporter) return;
  const platformUrl = process.env.NEXT_PUBLIC_BASE_URL || 'https://digitalsanskrit.com';
  const html = getLuxuryWrap(opts.final ? `
    <h1>We could not renew your subscription</h1>
    <p>Your renewal payment failed after several attempts, so your paid plan has ended and your account is now on the free plan. Your progress and certificates stay.</p>
    <p>Subscribe again to get full access back.</p>
    <a href="${platformUrl}/subscribe" class="btn">Subscribe again</a>
  ` : `
    <h1>Your renewal payment did not go through</h1>
    <p>We tried to renew your subscription but the payment failed. We will try again automatically.</p>
    <p>You keep full access for the next ${opts.graceDays ?? 3} days. Please make sure your card or UPI mandate is active and has enough balance.</p>
    <p>If it keeps failing, you can subscribe again from the plans page.</p>
    <a href="${platformUrl}/subscribe" class="btn">View plans</a>
  `, opts.final ? 'Your subscription renewal failed.' : 'Your renewal payment did not go through.');
  await transporter.sendMail({
    from: `"Vyoma" <${(transporter.options as any).auth?.user}>`,
    to,
    subject: opts.final ? 'Your Vyoma subscription could not be renewed' : 'Action needed: renewal payment failed',
    html,
  }).catch(console.error);
}

export async function sendPurchaseSuccess(to: string, planName: string, amount: number) {
  const transporter = await getDynamicTransporter();
  if (!transporter) return;

  const html = getLuxuryWrap(`
    <h1 style="color: #46d369;">Transactional Capture Complete</h1>
    <p>Liquidity fulfilled. Your access elevation to <strong>${planName}</strong> plan is now fully solidified.</p>
    <div style="background: #111; padding: 20px; border-radius: 8px; margin: 20px 0; border: 1px dashed #333;">
      <strong>Settlement Amount:</strong> ₹${amount} <br />
      <strong>New Privilege Plan:</strong> ${planName} Unlimited Access
    </div>
    <p>Full invoices and static consumption records are cached permanently in your 'Billing Profile' tab on our platform.</p>
  `, `Payment Success: Plan upgrade to ${planName}`);

  await transporter.sendMail({
    from: `"Vyoma Accounts" <${(transporter.options as any).auth?.user}>`,
    to,
    subject: `💰 Successful Privilege Upgrade: ${planName}`,
    html
  }).catch(console.error);

  // Send Admin Notification Copy
  const adminEmailSetting = await prisma.systemSetting.findUnique({ where: { key: 'ADMIN_EMAIL' } });
  const adminEmail = adminEmailSetting?.value || (transporter.options as any).auth?.user;
  
  if (adminEmail) {
    const adminHtml = getLuxuryWrap(`
      <h1 style="color: #46d369;">New Order Received!</h1>
      <p>A customer has just completed a purchase.</p>
      <div style="background: #111; padding: 20px; border-radius: 8px; margin: 20px 0; border: 1px dashed #333;">
        <strong>Customer Email:</strong> ${to} <br />
        <strong>Settlement Amount:</strong> ₹${amount} <br />
        <strong>Purchased Plan:</strong> ${planName}
      </div>
      <p>View the full transaction details in the Vyoma Admin Dashboard.</p>
    `, `Admin Alert: New Order for ${planName}`);

    await transporter.sendMail({
      from: `"Vyoma System" <${(transporter.options as any).auth?.user}>`,
      to: adminEmail,
      subject: `🚨 NEW ORDER: ₹${amount} for ${planName} (${to})`,
      html: adminHtml
    }).catch(console.error);
  }
}

/**
 * Auto-renew stopped. With `accessUntil` the member keeps their plan until that date (they cancelled);
 * without it the plan has already ended.
 */
export async function sendCancelNotification(to: string, accessUntil?: Date | null) {
  const transporter = await getDynamicTransporter();
  if (!transporter) return;
  const platformUrl = process.env.NEXT_PUBLIC_BASE_URL || 'https://digitalsanskrit.com';
  const until = accessUntil
    ? accessUntil.toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Kolkata' })
    : null;

  const html = getLuxuryWrap(until ? `
    <h1>Auto-renew is off</h1>
    <p>Your subscription will not renew, and you will not be charged again.</p>
    <p>You keep full access to your plan until <strong>${until}</strong>. After that your account moves to the free plan; your progress and certificates stay.</p>
    <p>Changed your mind? You can subscribe again at any time.</p>
    <a href="${platformUrl}/subscribe" class="btn">View plans</a>
  ` : `
    <h1>Your subscription has ended</h1>
    <p>Your paid plan is no longer active and your account is now on the free plan. Your progress and certificates stay.</p>
    <a href="${platformUrl}/subscribe" class="btn">Subscribe again</a>
  `, until ? `Auto-renew is off. Access until ${until}.` : 'Your subscription has ended.');

  await transporter.sendMail({
    from: `"Vyoma" <${(transporter.options as any).auth?.user}>`,
    to,
    subject: until ? `Auto-renew turned off - access until ${until}` : 'Your Vyoma subscription has ended',
    html
  }).catch(console.error);
}

export async function sendPromotionalCampaignEmail(
  to: string, 
  name: string, 
  subject: string, 
  bannerUrl: string, 
  bodyHtml: string, 
  ctaText: string, 
  ctaUrl: string
) {
  const transporter = await getDynamicTransporter();
  if (!transporter) return;

  const html = getLuxuryWrap(
    buildBlastContent({ greeting: `Salutations, ${name || 'Noble Seeker'}!`, bannerUrl, bodyHtml, ctaText, ctaUrl }),
    subject,
  );

  await transporter.sendMail({
    from: `"Vyoma Campaigns" <${(transporter.options as any).auth?.user}>`,
    to,
    subject,
    html
  }).catch(console.error);
}

export async function sendGiftVoucherEmail(
  to: string,
  recipientName: string,
  buyerName: string,
  relationship: string,
  planName: string,
  months: number,
  codes: string[],
  personalMessage: string,
  cardTheme: string = 'SWARNA'
) {
  const transporter = await getDynamicTransporter();
  if (!transporter) {
    console.log("[Mail System] SMTP not configured. Gift email simulation triggered.");
    return;
  }

  const durationStr = months >= 12 ? '1 Year' : `${months} Month${months > 1 ? 's' : ''}`;
  const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || 'https://vyoma-ott-platform.vercel.app';
  const primaryCode = codes[0] || '';
  const claimUrl = `${baseUrl}/gift/claim/${primaryCode}?theme=${encodeURIComponent(cardTheme)}`;

  const keysListHtml = codes.map((c, i) => `
    <div style="background: #111; padding: 15px; border-radius: 8px; margin: 10px 0; border: 1px solid #ffd700; font-family: monospace; font-size: 18px; color: #ffd700; text-align: center; letter-spacing: 1px;">
      <strong>${c}</strong>
    </div>
  `).join('');

  const safeRecipientName = escapeHtml(recipientName);
  const safeBuyerName = escapeHtml(buyerName);
  const safeRelationship = escapeHtml(relationship);
  const safePersonalMessage = escapeHtml(personalMessage || 'Wishing you knowledge, peace, and spiritual growth on this auspicious path.');

  const html = getLuxuryWrap(`
    <h1 style="color: #ffd700; text-align: center;">🎁 A Sacred Gift of Wisdom for You!</h1>
    <p>Pranam, <strong>${safeRecipientName}</strong>!</p>
    <p>We are delighted to share that <strong>${safeBuyerName}</strong> (${safeRelationship}) has gifted you <strong>${durationStr} of ${planName} Access</strong> on Vyoma Sanskrit OTT!</p>
    
    <div style="background: #161a22; border-left: 4px solid #ffd700; padding: 15px 20px; margin: 25px 0; border-radius: 4px;">
      <p style="font-style: italic; margin: 0; color: #e2e8f0;">
        "${safePersonalMessage}"
      </p>
    </div>

    <p>Below ${codes.length > 1 ? 'are your Activation Keys' : 'is your Activation Key'}:</p>
    ${keysListHtml}

    <p style="margin-top: 25px;">To open your digital greeting card and activate your access in 1 click, simply click the button below:</p>
    <div style="text-align: center; margin: 30px 0;">
      <a href="${claimUrl}" class="btn" style="background: linear-gradient(135deg, #ffd700, #ffa500); color: #000; border: none; font-weight: bold; border-radius: 30px; padding: 16px 36px; text-decoration: none; font-size: 16px; display: inline-block; box-shadow: 0 8px 25px rgba(255,215,0,0.3);">✨ Open Your Gift & Activate Access</a>
    </div>
  `, `Gift from ${safeBuyerName}: ${durationStr} of Vyoma Premium Access`);

  await transporter.sendMail({
    from: `"Vyoma Academy" <${(transporter.options as any).auth?.user}>`,
    to,
    subject: `🎁 Gift of Wisdom: Your Vyoma Sanskrit Activation Key!`,
    html
  }).catch(console.error);
}
