"use client";

import { useState } from 'react';
import { ui, message } from '../components/adminUi';
import { showVyomaConfirm } from '@/lib/app-dialog';

/** Runs the daily win-back / renewal / upgrade emails by hand. */
export default function TriggerLifecycleButton() {
  const [isRunning, setIsRunning] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);

  const handleTrigger = async (force: boolean) => {
    if (force) {
      const confirmed = await showVyomaConfirm({
        title: 'Send Lifecycle Emails to Everyone',
        message:
          'Send to EVERYONE who fits, ignoring dates?\n\n' +
          '• Win-back to every user inactive for 7+ days\n' +
          '• Renewal reminder to every plan expiring soon\n' +
          '• Upgrade email to every free user\n\n' +
          'Users who turned off offers still get no promotional email.',
        variant: 'warning',
        confirmLabel: 'Send Emails',
      });
      if (!confirmed) return;
    }

    setIsRunning(true);
    setResult(null);
    try {
      const res = await fetch(`/api/cron/lifecycle-emails?forceAll=${force}`);
      const data = await res.json();
      if (data.success) {
        setResult({
          ok: true,
          text: `Done. Sent ${data.winbackSent} win-back, ${data.renewalWarningSent} renewal and ${data.upgradeUpsellSent} upgrade emails.`,
        });
      } else {
        setResult({ ok: false, text: 'Could not send: ' + (data.error || 'unknown error') });
      }
    } catch (err: any) {
      setResult({ ok: false, text: 'Could not reach the server: ' + err.message });
    } finally {
      setIsRunning(false);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginTop: '14px' }}>
      <button onClick={() => handleTrigger(false)} disabled={isRunning} style={{ ...ui.secondaryBtn, padding: '10px 14px', cursor: isRunning ? 'wait' : 'pointer' }}
        title="Sends only to users who reached a trigger today (same as the automatic daily run)">
        {isRunning ? 'Sending…' : "Send today's emails now"}
      </button>
      <button onClick={() => handleTrigger(true)} disabled={isRunning} style={{ background: 'none', border: 'none', color: '#888', fontSize: '0.75rem', textDecoration: 'underline', cursor: isRunning ? 'wait' : 'pointer', padding: 0, alignSelf: 'flex-start' }}>
        Send to everyone who fits (ignores dates)…
      </button>
      {result && <div role="status" style={{ ...message(result.ok), fontSize: '0.78rem' }}>{result.text}</div>}
    </div>
  );
}
