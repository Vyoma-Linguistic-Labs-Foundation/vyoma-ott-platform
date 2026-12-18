"use client";

import { useState, useTransition } from 'react';
import { saveMailmodoSettingsAction, checkMailmodoAction, syncMailmodoNowAction } from './actions';
import { ui, message } from '../components/adminUi';
import { actionErrorText } from '@/lib/stale-build';

interface Props {
  enabled: boolean;
  apiKeySaved: boolean;
  apiKeyFromEnv: boolean;
  listName: string;
  listId: string;
  campaignId: string;
  lastSync: { at: string; synced: number; optOuts: number; full: boolean } | null;
}

/** Mailmodo connection, laid out as the steps an admin follows once per environment. */
export default function MailmodoSettings(p: Props) {
  const [msg, setMsg] = useState<{ text: string; ok: boolean } | null>(null);
  const [isPending, startTransition] = useTransition();

  const run = (fn: () => Promise<{ success: boolean; reason?: string; error?: string }>, okText: string) => {
    setMsg(null);
    startTransition(async () => {
      try {
        const res = await fn();
        setMsg(res.success ? { text: okText, ok: true } : { text: res.reason || res.error || 'Failed', ok: false });
      } catch (e: any) {
        setMsg({ text: actionErrorText(e) || 'Failed', ok: false });
      }
    });
  };

  const live = p.enabled && (p.apiKeySaved || p.apiKeyFromEnv);

  return (
    <div>
      <p style={{ ...ui.hint, fontSize: '0.8rem', marginTop: 0 }}>
        Mailmodo sends the promotional emails and keeps every user as a contact. The text of each email comes from
        &ldquo;Email wording&rdquo; above and from the blast form on Campaigns, so nothing has to be designed in Mailmodo.
        See docs/MAILMODO.md for the one-time setup in Mailmodo.
      </p>

      <form
        action={fd => run(() => saveMailmodoSettingsAction(fd), 'Saved.')}
        style={{ display: 'flex', flexDirection: 'column', gap: '18px', marginTop: '16px' }}
      >
        <Step n={1} title="API key">
          <input
            type="password" name="MAILMODO_API_KEY" autoComplete="new-password" disabled={p.apiKeyFromEnv}
            placeholder={p.apiKeyFromEnv ? 'Set on the server' : p.apiKeySaved ? 'Saved. Leave blank to keep it' : 'Paste the key from Mailmodo → Settings → API Keys'}
            style={ui.input}
          />
        </Step>

        <Step n={2} title="Campaign ID">
          <input type="text" name="MAILMODO_CAMPAIGN_ID" defaultValue={p.campaignId} placeholder="From the triggered campaign's REST API details" style={ui.input} />
          <span style={ui.hint}>
            One triggered campaign, email type Promotional, subject {'{{subject}}'} and an uploaded HTML template containing {'{{body_html}}'}.
          </span>
        </Step>

        <Step n={3} title="Contact list">
          <input type="text" name="MAILMODO_LIST_NAME" defaultValue={p.listName} placeholder="ott-users" style={ui.input} />
          <span style={ui.hint}>
            ott-users on the live site, ott-users-dev on dev. {p.listId ? 'Linked.' : 'Linked automatically on the first sync.'}
          </span>
        </Step>

        <Step n={4} title="Turn on">
          <label style={{ display: 'flex', alignItems: 'center', gap: '10px', color: '#fff', fontSize: '0.88rem', cursor: 'pointer' }}>
            <input type="checkbox" name="enabled" defaultChecked={p.enabled} style={{ width: '18px', height: '18px' }} />
            Send promotional emails through Mailmodo
          </label>
        </Step>

        <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
          <button type="submit" disabled={isPending} style={ui.primaryBtn}>Save</button>
          <button type="button" disabled={isPending} style={ui.secondaryBtn} onClick={() => run(checkMailmodoAction, 'Mailmodo accepted the API key.')}>
            Test the API key
          </button>
        </div>
      </form>

      <div style={{ marginTop: '22px', paddingTop: '18px', borderTop: '1px solid #1c1c24' }}>
        <Step n={5} title="Sync contacts">
          <span style={ui.hint}>
            New and changed users are sent to Mailmodo automatically. Use these after first setup or if contacts look out of date.{' '}
            Last sync: {p.lastSync ? `${new Date(p.lastSync.at).toLocaleString('en-IN')} (${p.lastSync.synced} users${p.lastSync.full ? ', all' : ''})` : 'never'}.
          </span>
          <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap', marginTop: '6px' }}>
            <button type="button" disabled={isPending || !live} style={ui.secondaryBtn} onClick={() => run(() => syncMailmodoNowAction(true), 'Sync of all users started. Reload in a few minutes to see the result.')}>
              Sync all users
            </button>
            <button type="button" disabled={isPending || !live} style={ui.secondaryBtn} onClick={() => run(() => syncMailmodoNowAction(false), 'Sync of changed users started. Reload in a minute to see the result.')}>
              Sync changed users only
            </button>
          </div>
          {!live && <span style={ui.hint}>Save an API key and turn Mailmodo on first.</span>}
        </Step>
      </div>

      {msg && <p role="status" style={{ ...message(msg.ok), marginTop: '14px', marginBottom: 0 }}>{msg.text}</p>}
    </div>
  );
}

function Step({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  return (
    <div style={{ display: 'grid', gridTemplateColumns: '28px 1fr', gap: '12px', alignItems: 'start' }}>
      <span style={{ width: '26px', height: '26px', borderRadius: '50%', background: 'rgba(242,100,34,0.15)', color: '#f26422', fontWeight: 900, fontSize: '0.8rem', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        {n}
      </span>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
        <span style={{ fontSize: '0.85rem', fontWeight: 800, color: '#fff' }}>{title}</span>
        {children}
      </div>
    </div>
  );
}
