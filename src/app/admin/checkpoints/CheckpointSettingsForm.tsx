"use client";

import { useState, useTransition } from 'react';
import { saveCheckpointSettingsAction } from './actions';
import { ui, message } from '../components/adminUi';

interface Props {
  settings: { pageSeconds: number; pagePercent: number; secondsPerLevel: number; gameMinSeconds: number };
}

export default function CheckpointSettingsForm({ settings }: Props) {
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [isPending, startTransition] = useTransition();

  return (
    <form
      action={fd => {
        setMsg(null);
        startTransition(async () => {
          const res = await saveCheckpointSettingsAction(fd);
          setMsg(res.success ? { ok: true, text: 'Saved.' } : { ok: false, text: res.error || 'Could not save.' });
        });
      }}
      style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '18px' }}
    >
      <label style={ui.label}>
        Seconds on a page before it counts
        <input type="number" name="CHECKPOINT_PAGE_SECONDS" min={0} max={600} defaultValue={settings.pageSeconds} style={ui.input} />
        <span style={ui.hint}>eBooks. Both pages of a two-page spread count.</span>
      </label>
      <label style={ui.label}>
        % of pages to complete an eBook
        <input type="number" name="CHECKPOINT_PAGE_PERCENT" min={1} max={100} defaultValue={settings.pagePercent} style={ui.input} />
        <span style={ui.hint}>Checkpoints at 25%, 50%, 75% and this value.</span>
      </label>
      <label style={ui.label}>
        Seconds in the game per level
        <input type="number" name="CHECKPOINT_SECONDS_PER_LEVEL" min={0} max={3600} defaultValue={settings.secondsPerLevel} style={ui.input} />
        <span style={ui.hint}>Level N counts only after N × this time since the game was opened.</span>
      </label>
      <label style={ui.label}>
        Minimum seconds for a whole game
        <input type="number" name="CHECKPOINT_GAME_MIN_SECONDS" min={0} max={36000} defaultValue={settings.gameMinSeconds} style={ui.input} />
        <span style={ui.hint}>A game completes only after this long, even with every level cleared.</span>
      </label>
      <div style={{ gridColumn: '1 / -1', display: 'flex', gap: '12px', alignItems: 'center', flexWrap: 'wrap' }}>
        <button type="submit" disabled={isPending} style={ui.primaryBtn}>{isPending ? 'Saving…' : 'Save rules'}</button>
        {msg && <span role="status" style={message(msg.ok)}>{msg.text}</span>}
      </div>
    </form>
  );
}
