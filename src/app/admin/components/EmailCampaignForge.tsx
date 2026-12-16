"use client";

import { useState } from 'react';
import { ui, pill, message } from './adminUi';
import { showVyomaConfirm } from '@/lib/app-dialog';
import EmojiIcon from '@/app/components/EmojiIcon';

// Define pre-populated templates for high-fidelity campaigns
const CAMPAIGN_TEMPLATES = {
  FESTIVAL_VASANTO: {
    subject: "Vasantotsava Blessings: Resurge Your Sanskrit Path (Special 40% Off)",
    bannerUrl: "/assets/Balakanda.jpg",
    body: `<p>Vasantotsava (the festival of spring) represents the resurgence of learning, growth, and divine wisdom.</p>
<p>To celebrate this auspicious cycle, we have provisioned a customized Vasantotsava tier upgrade. Expand your horizons with deep audio chants, grammar simplifications, and epic puranic storytelling streams.</p>
<p><strong>Spring Privilege:</strong> Upgrade to our Gold or Platinum Annual tier today to secure your deep 40% spring discount!</p>`,
    ctaText: "🔑 Secure 40% Vasantotsava Upgrade",
    ctaUrl: "/subscribe"
  },
  NEW_STREAM_LAUNCH: {
    subject: "🚀 Hot Release: Extensive 'Grammar Simplified' Curricular Stream is Now Live!",
    bannerUrl: "/assets/Balakanda.jpg",
    body: `<p>We are delighted to release our newest curated stream: <strong>Grammar Simplified</strong>.</p>
<p>Designed specifically for deep seekers, this course guides learners through Panini's structural keys, fundamental sandhi rules, and rich verb conjugates via high-definition video walkthroughs and interactive quizzes.</p>
<p>Activate your course hub today to experience Sanskrit learning like never before!</p>`,
    ctaText: "📺 Start Chanting & Learning",
    ctaUrl: "/"
  },
  WEEKEND_SPRINT: {
    subject: "⚡ Seeker's Challenge: Unlock Your Free Learning Sprint This Weekend!",
    bannerUrl: "/assets/Balakanda.jpg",
    body: `<p>Make this weekend count. We are hosting a 48-hour global seeker challenge across all Sanskrit chanting and audio streams.</p>
<p>Spend 60 minutes streaming your selected chanting playlist or completing grammar exercises to unlock exclusive vouchers, rewards, and free study detours.</p>
<p>Enter the portal now to register your weekend target!</p>`,
    ctaText: "🏆 Enter Weekend Challenge",
    ctaUrl: "/profile"
  },
  CUSTOM_NEWSLETTER: {
    subject: "✍️ Vyoma Sanskrit Chronicles - May 2026 Digest",
    bannerUrl: "",
    body: `<p>Greetings Seeker,</p>\n<p>Enter your custom promotional narrative here. Use standard HTML paragraph tags for structure.</p>`,
    ctaText: "Explore More",
    ctaUrl: "/"
  }
};

type TemplateKey = keyof typeof CAMPAIGN_TEMPLATES;

export default function EmailCampaignForge({
  totalUsersCount,
  via,
  dispatchEmailCampaign
}: {
  totalUsersCount: number;
  via: 'mailmodo' | 'gmail';
  dispatchEmailCampaign: (fd: FormData) => Promise<{ success: boolean; dispatched: number; via?: 'mailmodo' | 'smtp'; error?: string }>
}) {
  const [selectedTheme, setSelectedTheme] = useState<TemplateKey>("FESTIVAL_VASANTO");
  const [subject, setSubject] = useState(CAMPAIGN_TEMPLATES.FESTIVAL_VASANTO.subject);
  const [bannerUrl, setBannerUrl] = useState(CAMPAIGN_TEMPLATES.FESTIVAL_VASANTO.bannerUrl);
  const [body, setBody] = useState(CAMPAIGN_TEMPLATES.FESTIVAL_VASANTO.body);
  const [ctaText, setCtaText] = useState(CAMPAIGN_TEMPLATES.FESTIVAL_VASANTO.ctaText);
  const [ctaUrl, setCtaUrl] = useState(CAMPAIGN_TEMPLATES.FESTIVAL_VASANTO.ctaUrl);

  const [isPending, setIsPending] = useState(false);
  const [statusMessage, setStatusMessage] = useState("");
  const [statusType, setStatusType] = useState<"success" | "error" | "">("");

  const handleTemplateChange = (key: TemplateKey) => {
    setSelectedTheme(key);
    const tpl = CAMPAIGN_TEMPLATES[key];
    setSubject(tpl.subject);
    setBannerUrl(tpl.bannerUrl);
    setBody(tpl.body);
    setCtaText(tpl.ctaText);
    setCtaUrl(tpl.ctaUrl);
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    const confirmed = await showVyomaConfirm({
      title: 'Send Email Campaign',
      message: `Send "${subject}" to ${totalUsersCount} people now? This cannot be undone.`,
      variant: 'warning',
      confirmLabel: 'Send Now',
    });
    if (!confirmed) return;
    setIsPending(true);
    setStatusMessage("Sending… please keep this page open.");
    setStatusType("");

    const fd = new FormData(form);
    try {
      const res = await dispatchEmailCampaign(fd);
      if (res.success) {
        setStatusMessage(res.via === 'mailmodo'
          ? `Handed to Mailmodo for ${res.dispatched} users. Delivery and opens are shown in the Mailmodo campaign.`
          : `Sent to ${res.dispatched} users.`);
        setStatusType("success");
      } else {
        setStatusMessage(`Not sent: ${res.error || 'the email service returned an error'}`);
        setStatusType("error");
      }
    } catch (err: any) {
      setStatusMessage(`Not sent: ${err.message || 'could not reach the email service'}`);
      setStatusType("error");
    } finally {
      setIsPending(false);
    }
  };

  return (
    <div style={ui.card}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '12px', flexWrap: 'wrap', marginBottom: '20px' }}>
        <div>
          <h2 style={ui.h2}><EmojiIcon char="✉" /> Email to all users</h2>
          <p style={{ ...ui.sectionIntro, marginBottom: 0 }}>
            Goes to the {totalUsersCount} people who allow offers (users and email sign-ups), through {via === 'mailmodo' ? 'Mailmodo' : 'Gmail (Mailmodo is off)'}.
            The logo, greeting and unsubscribe footer are added for you.
          </p>
        </div>
        <span style={pill('ok')}><EmojiIcon char="👥" /> {totalUsersCount} recipients</span>
      </div>

      {statusMessage && (
        <div role="status" style={{ ...(statusType ? message(statusType === 'success') : { padding: '10px 14px', borderRadius: '8px', fontSize: '0.85rem', color: '#aaa', background: 'rgba(255,255,255,0.04)', border: '1px solid #333' }), marginBottom: '18px' }}>
          {statusMessage}
        </div>
      )}

      <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
        <label style={ui.label}>
          Start from an example (optional)
          <select value={selectedTheme} onChange={(e) => handleTemplateChange(e.target.value as TemplateKey)} style={{ ...ui.input, cursor: 'pointer' }}>
            <option value="FESTIVAL_VASANTO">Festival offer</option>
            <option value="NEW_STREAM_LAUNCH">New course launch</option>
            <option value="WEEKEND_SPRINT">Weekend challenge</option>
            <option value="CUSTOM_NEWSLETTER">Blank newsletter</option>
          </select>
          <span style={ui.hint}>Fills in the fields below; change anything before sending.</span>
        </label>

        <label style={ui.label}>
          Subject
          <input required type="text" name="subject" value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="What people see in their inbox" style={ui.input} />
        </label>

        <label style={ui.label}>
          Banner image (optional)
          <input type="url" name="bannerUrl" value={bannerUrl} onChange={(e) => setBannerUrl(e.target.value)} placeholder="https://… full link to an image" style={ui.input} />
        </label>

        <label style={ui.label}>
          Message
          <textarea required name="body" rows={7} value={body} onChange={(e) => setBody(e.target.value)} placeholder="<p>Your message…</p>"
            style={{ ...ui.input, resize: 'vertical' }} />
          <span style={ui.hint}>HTML is allowed: wrap paragraphs in &lt;p&gt;…&lt;/p&gt;, bold with &lt;strong&gt;…&lt;/strong&gt;.</span>
        </label>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '16px' }}>
          <label style={ui.label}>
            Button text (optional)
            <input type="text" name="ctaText" value={ctaText} onChange={(e) => setCtaText(e.target.value)} placeholder="e.g. See plans" style={ui.input} />
          </label>
          <label style={ui.label}>
            Button link
            <input type="text" name="ctaUrl" value={ctaUrl} onChange={(e) => setCtaUrl(e.target.value)} placeholder="e.g. /subscribe" style={ui.input} />
          </label>
        </div>

        <div>
          <button type="submit" disabled={isPending || totalUsersCount === 0} style={{ ...ui.primaryBtn, opacity: isPending ? 0.7 : 1, cursor: isPending ? 'wait' : 'pointer' }}>
            {isPending ? 'Sending…' : `Send email to ${totalUsersCount} people`}
          </button>
        </div>
      </form>
    </div>
  );
}
