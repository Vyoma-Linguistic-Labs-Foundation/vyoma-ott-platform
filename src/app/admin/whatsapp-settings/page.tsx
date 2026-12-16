"use client";

import { useState, useEffect, useCallback } from 'react';
import EmojiIcon from '@/app/components/EmojiIcon';

interface RecentMessage {
  id: string;
  createdAt: string;
  kind?: string;
  status?: string;
  to?: string;
  template?: string;
  error?: string;
}

const cardStyle: React.CSSProperties = {
  background: 'rgba(255,255,255,0.02)',
  padding: '25px',
  borderRadius: '12px',
  border: '1px solid rgba(255,255,255,0.05)',
};
const inputStyle: React.CSSProperties = {
  width: '100%',
  padding: '12px',
  background: 'rgba(0,0,0,0.5)',
  border: '1px solid rgba(255,255,255,0.1)',
  color: '#fff',
  borderRadius: '8px',
  outline: 'none',
};
const labelStyle: React.CSSProperties = { display: 'block', marginBottom: '8px', color: '#ccc', fontSize: '0.9rem' };
const hintStyle: React.CSSProperties = { margin: '6px 0 0 0', color: '#777', fontSize: '0.8rem', lineHeight: 1.5 };

export default function WhatsAppSettingsPage() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [messageOk, setMessageOk] = useState(false);

  const [enabled, setEnabled] = useState(false);
  const [phoneId, setPhoneId] = useState('');
  const [phoneIdFromEnv, setPhoneIdFromEnv] = useState(false);
  const [accessToken, setAccessToken] = useState('');
  const [accessTokenSet, setAccessTokenSet] = useState(false);
  const [accessTokenSource, setAccessTokenSource] = useState<'env' | 'database' | 'none'>('none');
  const [language, setLanguage] = useState('en');
  const [orderTemplate, setOrderTemplate] = useState('');
  const [renewalTemplate, setRenewalTemplate] = useState('');
  const [orderInvoiceButton, setOrderInvoiceButton] = useState(false);
  const [recent, setRecent] = useState<RecentMessage[]>([]);

  const [testTo, setTestTo] = useState('');
  const [testType, setTestType] = useState<'orderConfirmation' | 'renewalReminder'>('orderConfirmation');
  const [testing, setTesting] = useState(false);
  const [testMessage, setTestMessage] = useState('');
  const [testOk, setTestOk] = useState(false);

  const load = useCallback(async () => {
    const res = await fetch('/api/admin/whatsapp');
    const data = await res.json();
    if (!data.error) {
      setEnabled(!!data.enabled);
      setPhoneId(data.phoneId || '');
      setPhoneIdFromEnv(!!data.phoneIdFromEnv);
      setAccessTokenSet(!!data.accessTokenSet);
      setAccessTokenSource(data.accessTokenSource || 'none');
      setLanguage(data.language || 'en');
      setOrderTemplate(data.templates?.orderConfirmation || '');
      setRenewalTemplate(data.templates?.renewalReminder || '');
      setOrderInvoiceButton(!!data.orderInvoiceButton);
      setRecent(data.recentMessages || []);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setMessage('');
    try {
      const res = await fetch('/api/admin/whatsapp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          enabled,
          phoneId,
          accessToken, // empty = keep the saved token
          language,
          templates: { orderConfirmation: orderTemplate, renewalReminder: renewalTemplate },
          orderInvoiceButton,
        }),
      });
      if (res.ok) {
        setMessageOk(true); setMessage('Settings saved successfully!');
        setAccessToken('');
        await load();
      } else {
        setMessageOk(false); setMessage('Failed to save settings.');
      }
    } catch {
      setMessageOk(false); setMessage('An error occurred.');
    }
    setSaving(false);
  };

  const handleTest = async () => {
    setTesting(true);
    setTestMessage('');
    try {
      const res = await fetch('/api/admin/whatsapp/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ to: testTo, type: testType }),
      });
      const data = await res.json();
      setTestOk(res.ok); setTestMessage(res.ok ? 'Test message sent. Check the phone.' : (data.error || 'Failed to send.'));
      await load();
    } catch {
      setTestOk(false); setTestMessage('An error occurred.');
    }
    setTesting(false);
  };

  if (loading) return <div style={{ color: '#fff', padding: '50px' }}>Loading settings...</div>;

  return (
    <div style={{ color: '#fff', maxWidth: '800px' }}>
      <h1 style={{ fontSize: '2rem', marginBottom: '20px', display: 'flex', alignItems: 'center', gap: '10px' }}>
        <span style={{ color: '#25D366' }}><EmojiIcon char="💬" /></span> WhatsApp Cloud API Settings
      </h1>

      <p style={{ color: '#aaa', marginBottom: '30px', lineHeight: '1.6' }}>
        Sends two WhatsApp messages using templates approved in Meta WhatsApp Manager: an <b>order confirmation</b> after
        every successful payment, and a <b>renewal reminder</b> 3 days before a plan (without auto-renew) expires.
        Messages go only to users who have a valid phone number on their profile.
      </p>

      {message && (
        <div style={{ padding: '15px', background: messageOk ? 'rgba(46, 213, 115, 0.1)' : 'rgba(255, 71, 87, 0.1)', border: messageOk ? '1px solid rgba(46, 213, 115, 0.3)' : '1px solid rgba(255, 71, 87, 0.3)', borderRadius: '8px', marginBottom: '20px', color: messageOk ? '#2ed573' : '#ff4757' }}>
          <EmojiIcon char={messageOk ? '✅' : '❌'} style={{ marginRight: 6 }} />{message}
        </div>
      )}

      <form onSubmit={handleSave} style={{ display: 'flex', flexDirection: 'column', gap: '25px' }}>
        {/* GLOBAL TOGGLE */}
        <div style={{ ...cardStyle, padding: '20px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div>
            <h3 style={{ margin: '0 0 5px 0', fontSize: '1.2rem' }}>Enable WhatsApp Messages</h3>
            <p style={{ margin: 0, color: '#888', fontSize: '0.9rem' }}>Turn all outgoing WhatsApp messages on or off.</p>
          </div>
          <label style={{ position: 'relative', display: 'inline-block', width: '60px', height: '34px' }}>
            <input type="checkbox" checked={enabled} onChange={e => setEnabled(e.target.checked)} style={{ opacity: 0, width: 0, height: 0 }} />
            <span style={{ position: 'absolute', cursor: 'pointer', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: enabled ? '#25D366' : '#333', transition: '.4s', borderRadius: '34px' }}>
              <span style={{ position: 'absolute', height: '26px', width: '26px', left: enabled ? '30px' : '4px', bottom: '4px', backgroundColor: 'white', transition: '.4s', borderRadius: '50%' }} />
            </span>
          </label>
        </div>

        {/* CORE CREDENTIALS */}
        <div style={cardStyle}>
          <h3 style={{ margin: '0 0 20px 0', color: '#f26422' }}>API Credentials</h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '15px' }}>
            <div>
              <label style={labelStyle}>Phone Number ID</label>
              <input type="text" value={phoneId} onChange={e => setPhoneId(e.target.value)} placeholder="e.g. 10459382948" style={inputStyle} disabled={phoneIdFromEnv} />
              {phoneIdFromEnv && <p style={hintStyle}>Set on the server (WHATSAPP_PHONE_ID); the server value is used.</p>}
            </div>

            <div>
              <label style={labelStyle}>System User Access Token (Permanent)</label>
              {accessTokenSource === 'env' ? (
                <p style={{ ...hintStyle, marginTop: 0, color: '#2ed573' }}><EmojiIcon char="✓" /> Set on the server (WHATSAPP_ACCESS_TOKEN). Nothing to enter here.</p>
              ) : (
                <>
                  <input
                    type="password"
                    value={accessToken}
                    onChange={e => setAccessToken(e.target.value)}
                    placeholder={accessTokenSet ? '•••••••• saved — enter a new token only to replace it' : 'EAAI...'}
                    autoComplete="off"
                    style={inputStyle}
                  />
                  <p style={hintStyle}>
                    {accessTokenSet ? 'A token is saved. ' : ''}For better security, set WHATSAPP_ACCESS_TOKEN on the server instead.
                  </p>
                </>
              )}
            </div>
          </div>
        </div>

        {/* TEMPLATES */}
        <div style={cardStyle}>
          <h3 style={{ margin: '0 0 10px 0', color: '#f26422' }}>Message Templates</h3>
          <p style={{ color: '#888', fontSize: '0.9rem', margin: '0 0 20px 0', lineHeight: 1.6 }}>
            Enter each template&apos;s exact name as approved in WhatsApp Manager (category: Utility). Leave a template empty to stop that message.
          </p>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
            <div>
              <label style={labelStyle}>Order Confirmation Template</label>
              <input type="text" value={orderTemplate} onChange={e => setOrderTemplate(e.target.value)} placeholder="e.g. ott_order_confirmation" style={inputStyle} />
              <p style={hintStyle}>Body variables: {'{{1}}'} customer name, {'{{2}}'} what was bought (course title, plan or gift).</p>
              <label style={{ display: 'flex', alignItems: 'flex-start', gap: '10px', marginTop: '12px', cursor: 'pointer', color: '#ccc', fontSize: '0.9rem' }}>
                <input type="checkbox" checked={orderInvoiceButton} onChange={e => setOrderInvoiceButton(e.target.checked)} style={{ marginTop: '3px' }} />
                <span>
                  This template has a <b>View invoice</b> button
                  <span style={{ display: 'block', color: '#777', fontSize: '0.8rem', marginTop: '4px', lineHeight: 1.5 }}>
                    Turn on only when the approved template&apos;s first button is a dynamic URL ending in {'{{1}}'}, e.g.
                    https://digitalsanskrit.com/invoices/{'{{1}}'}. The order&apos;s invoice id is filled in automatically.
                  </span>
                </span>
              </label>
            </div>
            <div>
              <label style={labelStyle}>Renewal Reminder Template</label>
              <input type="text" value={renewalTemplate} onChange={e => setRenewalTemplate(e.target.value)} placeholder="e.g. ott_renewal_reminder" style={inputStyle} />
              <p style={hintStyle}>Body variables: {'{{1}}'} customer name, {'{{2}}'} plan expiry date (e.g. 5 Dec 2026).</p>
            </div>
            <div>
              <label style={labelStyle}>Template Language Code</label>
              <input type="text" value={language} onChange={e => setLanguage(e.target.value)} placeholder="en" style={{ ...inputStyle, maxWidth: '200px' }} />
              <p style={hintStyle}>Must match the language the templates were approved in (e.g. en, en_US).</p>
            </div>
          </div>
        </div>

        <button
          type="submit"
          disabled={saving}
          style={{ padding: '15px 30px', background: 'var(--primary)', color: '#fff', border: 'none', borderRadius: '30px', fontSize: '1.1rem', fontWeight: 800, cursor: saving ? 'not-allowed' : 'pointer', opacity: saving ? 0.7 : 1, alignSelf: 'flex-start', boxShadow: '0 10px 30px rgba(242,100,34,0.3)' }}
        >
          {saving ? 'Saving...' : 'Save Configuration'}
        </button>
      </form>

      {/* TEST MESSAGE */}
      <div style={{ ...cardStyle, marginTop: '30px' }}>
        <h3 style={{ margin: '0 0 10px 0', color: '#f26422' }}>Send a Test Message</h3>
        <p style={{ color: '#888', fontSize: '0.9rem', margin: '0 0 15px 0' }}>Uses the saved settings and sample values. Save any changes first.</p>
        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
          <input type="tel" value={testTo} onChange={e => setTestTo(e.target.value)} placeholder="+91 98765 43210" style={{ ...inputStyle, flex: '1 1 200px' }} />
          <select value={testType} onChange={e => setTestType(e.target.value as 'orderConfirmation' | 'renewalReminder')} style={{ ...inputStyle, flex: '0 1 220px' }}>
            <option value="orderConfirmation">Order confirmation</option>
            <option value="renewalReminder">Renewal reminder</option>
          </select>
          <button type="button" onClick={handleTest} disabled={testing || !testTo.trim()} style={{ padding: '12px 22px', background: '#25D366', color: '#000', border: 'none', borderRadius: '8px', fontWeight: 800, cursor: testing || !testTo.trim() ? 'not-allowed' : 'pointer', opacity: testing || !testTo.trim() ? 0.6 : 1 }}>
            {testing ? 'Sending...' : 'Send Test'}
          </button>
        </div>
        {testMessage && <p style={{ margin: '12px 0 0 0', color: testOk ? '#2ed573' : '#ff4757' }}><EmojiIcon char={testOk ? '✅' : '❌'} style={{ marginRight: 6 }} />{testMessage}</p>}
      </div>

      {/* RECENT MESSAGES */}
      <div style={{ ...cardStyle, marginTop: '30px' }}>
        <h3 style={{ margin: '0 0 15px 0', color: '#f26422' }}>Recent Messages</h3>
        {recent.length === 0 ? (
          <p style={{ color: '#888', margin: 0 }}>No messages sent yet.</p>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.85rem' }}>
              <thead>
                <tr style={{ color: '#888', textAlign: 'left' }}>
                  <th style={{ padding: '8px' }}>Time</th>
                  <th style={{ padding: '8px' }}>Type</th>
                  <th style={{ padding: '8px' }}>To</th>
                  <th style={{ padding: '8px' }}>Status</th>
                </tr>
              </thead>
              <tbody>
                {recent.map(m => (
                  <tr key={m.id} style={{ borderTop: '1px solid rgba(255,255,255,0.05)' }}>
                    <td style={{ padding: '8px', whiteSpace: 'nowrap' }}>{new Date(m.createdAt).toLocaleString('en-IN')}</td>
                    <td style={{ padding: '8px' }}>{m.kind?.replace(/_/g, ' ').toLowerCase()}</td>
                    <td style={{ padding: '8px' }}>{m.to || '-'}</td>
                    <td style={{ padding: '8px', color: m.status === 'SENT' ? '#2ed573' : m.status === 'SKIPPED' ? '#ffa502' : '#ff4757' }}>
                      {m.status === 'SENT'
                        ? 'Sent'
                        : `${m.status === 'SKIPPED' ? 'Skipped' : 'Failed'}${m.error ? `: ${m.error}` : ''}`}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
