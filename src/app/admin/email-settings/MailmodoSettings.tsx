"use client";

import { useState, useTransition } from 'react';
import { saveMailmodoSettingsAction, checkMailmodoAction, syncMailmodoNowAction } from './actions';

interface Props {
  enabled: boolean;
  apiKeySaved: boolean;
  apiKeyFromEnv: boolean;
  listName: string;
  listId: string;
  campaigns: { BLAST: string; WINBACK: string; UPGRADE: string };
  lastSync: { at: string; synced: number; optOuts: number; full: boolean } | null;
  optedIn: number;
  optedOut: number;
}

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
        setMsg({ text: e?.message || 'Failed', ok: false });
      }
    });
  };

  return (
    <div style={{ background: '#0a0a0c', border: '1px solid #1c1c24', padding: '30px', borderRadius: '20px', marginTop: '30px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '20px', flexWrap: 'wrap' }}>
        <div>
          <h3 style={{ margin: 0, fontWeight: 800, color: '#fff', fontSize: '1.1rem' }}>📣 Mailmodo: Promotional Email</h3>
          <p style={{ color: '#777', fontSize: '0.8rem', margin: '6px 0 0 0', maxWidth: '640px', lineHeight: 1.5 }}>
            When enabled, the email blast and the win-back / upgrade nudges go through Mailmodo, and every user is synced as a contact
            for segments and journeys. Account emails (welcome, password reset, receipts, renewal notices) always use the SMTP gateway above.
            While disabled, promotions keep using SMTP.
          </p>
        </div>
        <div style={{ fontSize: '0.8rem', color: '#aaa', textAlign: 'right', lineHeight: 1.7 }}>
          <div><strong style={{ color: p.enabled ? '#46d369' : '#ff6b6b' }}>{p.enabled ? 'ENABLED' : 'DISABLED'}</strong></div>
          <div>{p.optedIn} opted in · {p.optedOut} opted out</div>
          <div>
            Last sync:{' '}
            {p.lastSync ? `${new Date(p.lastSync.at).toLocaleString('en-IN')} (${p.lastSync.synced} contacts${p.lastSync.full ? ', full' : ''})` : 'never'}
          </div>
        </div>
      </div>

      <form
        action={fd => run(() => saveMailmodoSettingsAction(fd), 'Saved.')}
        style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '18px', marginTop: '22px' }}
      >
        <label style={{ ...labelStyle, flexDirection: 'row', alignItems: 'center', gap: '10px', gridColumn: '1 / -1' }}>
          <input type="checkbox" name="enabled" defaultChecked={p.enabled} style={{ width: '18px', height: '18px' }} />
          <span style={{ color: '#fff', fontSize: '0.85rem' }}>Send promotional email through Mailmodo</span>
        </label>

        <label style={labelStyle}>
          API KEY (SENSITIVE)
          <input
            type="password" name="MAILMODO_API_KEY" autoComplete="new-password" disabled={p.apiKeyFromEnv}
            placeholder={p.apiKeyFromEnv ? 'Set in the server environment' : p.apiKeySaved ? 'Saved. Leave blank to keep it' : 'Not set'}
            style={inputStyle}
          />
        </label>
        <label style={labelStyle}>
          CONTACT LIST NAME
          <input type="text" name="MAILMODO_LIST_NAME" defaultValue={p.listName} placeholder="ott-users" style={inputStyle} />
          <span style={hintStyle}>{p.listId ? `List linked (${p.listId.slice(0, 8)}…)` : 'Linked automatically on the first sync'}. Use a separate list for dev.</span>
        </label>
        <label style={labelStyle}>
          EMAIL BLAST CAMPAIGN ID
          <input type="text" name="MAILMODO_CAMPAIGN_BLAST" defaultValue={p.campaigns.BLAST} placeholder="Triggered campaign ID" style={inputStyle} />
          <span style={hintStyle}>Variables: subject, banner_url, body_html, cta_text, cta_url</span>
        </label>
        <label style={labelStyle}>
          WIN-BACK CAMPAIGN ID
          <input type="text" name="MAILMODO_CAMPAIGN_WINBACK" defaultValue={p.campaigns.WINBACK} placeholder="Triggered campaign ID" style={inputStyle} />
          <span style={hintStyle}>Variables: name, first_name, platform_url, subscribe_url</span>
        </label>
        <label style={labelStyle}>
          UPGRADE CAMPAIGN ID
          <input type="text" name="MAILMODO_CAMPAIGN_UPGRADE" defaultValue={p.campaigns.UPGRADE} placeholder="Triggered campaign ID" style={inputStyle} />
          <span style={hintStyle}>Variables: name, first_name, platform_url, subscribe_url</span>
        </label>

        <div style={{ gridColumn: '1 / -1', display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
          <button type="submit" disabled={isPending} style={primaryBtn}>💾 Save Mailmodo settings</button>
          <button type="button" disabled={isPending} style={secondaryBtn} onClick={() => run(checkMailmodoAction, 'Mailmodo accepted the API key.')}>Check API key</button>
          <button type="button" disabled={isPending || !p.enabled} style={secondaryBtn} onClick={() => run(() => syncMailmodoNowAction(false), 'Sync started for changed users. Reload in a minute to see the result.')}>Sync changes now</button>
          <button type="button" disabled={isPending || !p.enabled} style={secondaryBtn} onClick={() => run(() => syncMailmodoNowAction(true), 'Full sync started. Reload in a few minutes to see the result.')}>Sync all contacts</button>
        </div>
      </form>

      {msg && <p role="status" style={{ margin: '14px 0 0 0', fontSize: '0.85rem', color: msg.ok ? '#46d369' : '#ff6b6b' }}>{msg.text}</p>}
    </div>
  );
}

const labelStyle: React.CSSProperties = { display: 'flex', flexDirection: 'column', gap: '6px', fontSize: '0.75rem', color: '#888', fontWeight: 700 };
const hintStyle: React.CSSProperties = { fontSize: '0.7rem', color: '#555', fontWeight: 400 };
const inputStyle: React.CSSProperties = { width: '100%', background: '#000', border: '1px solid #1c1c24', color: '#fff', padding: '12px 15px', borderRadius: '8px', outline: 'none', fontSize: '0.9rem' };
const primaryBtn: React.CSSProperties = { padding: '12px 20px', background: 'var(--primary, #f26422)', color: '#fff', border: 'none', borderRadius: '8px', fontWeight: 800, cursor: 'pointer', fontSize: '0.85rem' };
const secondaryBtn: React.CSSProperties = { padding: '12px 20px', background: 'rgba(255,255,255,0.05)', color: '#ddd', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '8px', fontWeight: 700, cursor: 'pointer', fontSize: '0.85rem' };
