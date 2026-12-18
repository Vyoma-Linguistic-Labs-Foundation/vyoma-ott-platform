"use client";

import { useState, useTransition, useEffect } from 'react';
import { saveEmailTemplateAction, sendTestEmailAction } from './actions';
import { ui, pill, message } from '../components/adminUi';
import { actionErrorText } from '@/lib/stale-build';

interface UserItem {
  id: string;
  name: string | null;
  email: string;
}

interface SavedTemplate {
  key: string;
  subject: string;
  body: string;
}

interface EmailTemplateManagerProps {
  users: UserItem[];
  savedTemplates: SavedTemplate[];
  defaultSubjects: Record<string, string>;
  defaultBodies: Record<string, string>;
  /** How promotional emails go out right now */
  promoVia: 'mailmodo' | 'gmail';
}

type Kind = 'account' | 'promo';

/** What each template is, who gets it and which {{placeholders}} it can use. */
const TEMPLATES: { key: string; name: string; when: string; kind: Kind; placeholders: string[] }[] = [
  { key: 'WELCOME', name: 'Welcome', when: 'Right after someone signs up.', kind: 'account', placeholders: ['name', 'platform_url'] },
  { key: 'LEAD_WELCOME', name: 'Email sign-up confirmation', when: 'Right after a visitor subscribes with the email form (Admin → Growth & Leads).', kind: 'account', placeholders: ['name', 'platform_url', 'unsubscribe_url'] },
  { key: 'RENEWAL', name: 'Renewal reminder', when: 'When a paid plan is about to end.', kind: 'account', placeholders: ['name', 'platform_url'] },
  { key: 'WINBACK', name: 'Win-back', when: 'To users who have not visited for 7 days.', kind: 'promo', placeholders: ['name', 'first_name', 'platform_url', 'subscribe_url'] },
  { key: 'UPGRADE', name: 'Upgrade', when: 'To free users, inviting them to a paid plan.', kind: 'promo', placeholders: ['name', 'first_name', 'platform_url', 'subscribe_url'] },
];

export default function EmailTemplateManager({
  users,
  savedTemplates,
  defaultSubjects,
  defaultBodies,
  promoVia,
}: EmailTemplateManagerProps) {
  const [selectedTemplate, setSelectedTemplate] = useState<string>('WELCOME');
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [testUserId, setTestUserId] = useState('');
  const [testEmail, setTestEmail] = useState('');
  const [isPending, startTransition] = useTransition();
  const [saveStatus, setSaveStatus] = useState<{ ok: boolean; text: string } | null>(null);
  const [testStatus, setTestStatus] = useState<{ ok: boolean; text: string } | null>(null);
  const [editorTab, setEditorTab] = useState<'code' | 'visual'>('visual');

  const meta = TEMPLATES.find(t => t.key === selectedTemplate)!;
  const via = meta.kind === 'account' ? 'Gmail' : promoVia === 'mailmodo' ? 'Mailmodo' : 'Gmail (Mailmodo is off)';
  const isCustomised = savedTemplates.some(t => t.key === selectedTemplate);

  // Load the selected template (saved version, or the built-in default)
  useEffect(() => {
    const saved = savedTemplates.find(t => t.key === selectedTemplate);
    setSubject(saved ? saved.subject : defaultSubjects[selectedTemplate] || '');
    setBody(saved ? saved.body : defaultBodies[selectedTemplate] || '');
    setSaveStatus(null);
    setTestStatus(null);
  }, [selectedTemplate, savedTemplates, defaultSubjects, defaultBodies]);

  const handleUserChange = (uid: string) => {
    setTestUserId(uid);
    const user = users.find(u => u.id === uid);
    if (user) setTestEmail(user.email);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaveStatus(null);
    startTransition(async () => {
      try {
        await saveEmailTemplateAction(selectedTemplate, subject, body);
        setSaveStatus({ ok: true, text: 'Saved. The next emails use this wording.' });
      } catch (err: any) {
        setSaveStatus({ ok: false, text: 'Could not save: ' + (actionErrorText(err) || 'unknown error') });
      }
    });
  };

  const handleSendTest = async () => {
    if (!testEmail) {
      setTestStatus({ ok: false, text: 'Enter the email address to send the test to.' });
      return;
    }
    setTestStatus(null);
    startTransition(async () => {
      try {
        const sentVia = await sendTestEmailAction(testEmail, selectedTemplate, testUserId);
        setTestStatus({ ok: true, text: `Test sent to ${testEmail} through ${sentVia === 'mailmodo' ? 'Mailmodo' : 'Gmail'}. It uses the last SAVED wording.` });
      } catch (err: any) {
        setTestStatus({ ok: false, text: 'Could not send the test: ' + err.message });
      }
    });
  };

  // Preview with sample values
  const renderedHtmlPreview = () => {
    const platformUrl = typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3000';
    const sample: Record<string, string> = { name: 'Seeker', first_name: 'Seeker', platform_url: platformUrl, subscribe_url: `${platformUrl}/subscribe` };
    const content = body.replace(/{{(\w+)}}/g, (m, k) => sample[k] ?? m);

    return `
      <!DOCTYPE html>
      <html>
      <head>
        <meta name="viewport" content="width=device-width, initial-scale=1.0"/>
        <style>
          body { background-color: #f4f4f4; font-family: -apple-system, BlinkMacSystemFont, Arial, sans-serif; color: #222; margin: 0; padding: 20px; }
          .wrap { max-width: 600px; margin: 0 auto; background: #fff; padding: 32px; border-radius: 12px; }
          h1 { font-size: 22px; margin-bottom: 15px; }
          p { font-size: 16px; line-height: 1.6; }
          .btn { display: inline-block; padding: 14px 28px; background: #f26422; color: #fff; text-decoration: none; border-radius: 8px; font-weight: bold; margin-top: 16px; }
        </style>
      </head>
      <body><div class="wrap">${content}</div></body>
      </html>
    `;
  };

  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '20px', alignItems: 'flex-start' }}>

      {/* EDITOR */}
      <form onSubmit={handleSave} style={{ ...ui.card, flex: '2 1 480px', display: 'flex', flexDirection: 'column', gap: '18px', minWidth: 0 }}>
        <label style={ui.label}>
          Which email
          <select value={selectedTemplate} onChange={(e) => setSelectedTemplate(e.target.value)} style={{ ...ui.input, cursor: 'pointer' }}>
            {TEMPLATES.map(t => (
              <option key={t.key} value={t.key}>{t.name} ({t.kind === 'account' ? 'account email' : 'promotional'})</option>
            ))}
          </select>
        </label>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center', fontSize: '0.8rem', color: '#999' }}>
          <span>{meta.when}</span>
          <span style={pill(meta.kind === 'account' ? 'off' : 'ok')}>Sent through {via}</span>
          {meta.kind === 'promo' && <span style={pill('off')}>Only to users who allow offers</span>}
          <span style={pill('off')}>{isCustomised ? 'Edited wording' : 'Default wording'}</span>
        </div>

        <label style={ui.label}>
          Subject
          <input required type="text" value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="Subject line" style={ui.input} />
        </label>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
            <div style={{ display: 'flex', gap: '8px' }}>
              {(['visual', 'code'] as const).map(tab => (
                <button key={tab} type="button" onClick={() => setEditorTab(tab)}
                  style={{ ...ui.secondaryBtn, padding: '7px 14px', fontSize: '0.78rem', ...(editorTab === tab ? { background: 'var(--primary, #f26422)', borderColor: 'transparent', color: '#fff' } : {}) }}>
                  {tab === 'visual' ? 'Preview' : 'Edit HTML'}
                </button>
              ))}
            </div>
            <span style={ui.hint}>
              You can use: {meta.placeholders.map(p => `{{${p}}}`).join(', ')}
            </span>
          </div>

          {editorTab === 'code' ? (
            <textarea required rows={12} value={body} onChange={(e) => setBody(e.target.value)} placeholder="Email text as HTML"
              style={{ ...ui.input, fontFamily: 'Consolas, Monaco, monospace', fontSize: '0.85rem', lineHeight: 1.4 }} />
          ) : (
            <iframe title="Email preview" srcDoc={renderedHtmlPreview()} style={{ width: '100%', height: '360px', border: '1px solid #1c1c24', borderRadius: '8px', background: '#f4f4f4' }} />
          )}
          <span style={ui.hint}>The preview shows sample values. The logo and footer are added when the email is sent.</span>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          <button type="submit" disabled={isPending} style={{ ...ui.primaryBtn, alignSelf: 'flex-start', opacity: isPending ? 0.7 : 1 }}>
            {isPending ? 'Saving…' : 'Save wording'}
          </button>
          {saveStatus && <div role="status" style={message(saveStatus.ok)}>{saveStatus.text}</div>}
        </div>
      </form>

      {/* TEST */}
      <div style={{ ...ui.card, flex: '1 1 280px', display: 'flex', flexDirection: 'column', gap: '14px', minWidth: 0 }}>
        <h3 style={{ margin: 0, fontSize: '1rem', fontWeight: 800, color: '#fff' }}>Send a test</h3>
        <p style={{ ...ui.hint, fontSize: '0.8rem', margin: 0 }}>
          Sends the selected email ({meta.name}) to one address, the same way real users get it. Save your changes first.
        </p>

        <label style={ui.label}>
          Use the name of
          <select value={testUserId} onChange={(e) => handleUserChange(e.target.value)} style={{ ...ui.input, cursor: 'pointer' }}>
            <option value="">A sample user (&ldquo;Seeker&rdquo;)</option>
            {users.map(u => (
              <option key={u.id} value={u.id}>{u.name || 'Unnamed user'} ({u.email})</option>
            ))}
          </select>
        </label>

        <label style={ui.label}>
          Send to
          <input type="email" placeholder="you@example.com" value={testEmail} onChange={(e) => setTestEmail(e.target.value)} style={ui.input} />
        </label>

        <button type="button" onClick={handleSendTest} disabled={isPending} style={{ ...ui.secondaryBtn, opacity: isPending ? 0.7 : 1 }}>
          {isPending ? 'Sending…' : 'Send test email'}
        </button>

        {testStatus && <div role="status" style={{ ...message(testStatus.ok), fontSize: '0.8rem' }}>{testStatus.text}</div>}
      </div>
    </div>
  );
}
