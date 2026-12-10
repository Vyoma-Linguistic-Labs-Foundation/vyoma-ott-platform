"use client";

import { useState, useTransition } from 'react';
import { loadGameSlidesAction, saveGameLevelsAction } from './actions';
import { ui, message } from '../components/adminUi';

interface Props {
  episodeId: string;
  slides: { id: string; title: string }[];
  chosen: string[];
  /** The slides currently used as levels (chosen, or picked automatically) */
  levelIds: string[];
}

export default function GameLevelPicker({ episodeId, slides, chosen, levelIds }: Props) {
  const [picked, setPicked] = useState<string[]>(chosen.length ? chosen : levelIds);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [isPending, startTransition] = useTransition();

  const run = (fn: () => Promise<{ success: boolean; error?: string; count?: number }>, okText: (r: any) => string) => {
    setMsg(null);
    startTransition(async () => {
      const res = await fn();
      setMsg(res.success ? { ok: true, text: okText(res) } : { ok: false, text: res.error || 'Failed.' });
    });
  };

  if (!slides.length) {
    return (
      <div style={{ display: 'flex', gap: '12px', alignItems: 'center', flexWrap: 'wrap' }}>
        <button type="button" disabled={isPending} style={ui.secondaryBtn}
          onClick={() => run(() => loadGameSlidesAction(episodeId), r => `Loaded ${r.count} slides.`)}>
          {isPending ? 'Loading…' : 'Load slides from the game'}
        </button>
        {msg && <span role="status" style={message(msg.ok)}>{msg.text}</span>}
      </div>
    );
  }

  const toggle = (id: string) => setPicked(p => (p.includes(id) ? p.filter(x => x !== id) : [...p, id]));
  const levelNumber = (id: string) => slides.filter(s => picked.includes(s.id)).findIndex(s => s.id === id) + 1;

  return (
    <div>
      <p style={{ ...ui.hint, margin: '0 0 12px 0' }}>Tick the slides that end a level, in play order. {picked.length} selected.</p>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: '6px', maxHeight: '320px', overflowY: 'auto' }}>
        {slides.map((s, i) => (
          <label key={s.id} style={{ display: 'flex', gap: '8px', alignItems: 'center', fontSize: '0.82rem', color: picked.includes(s.id) ? '#fff' : '#999', cursor: 'pointer' }}>
            <input type="checkbox" checked={picked.includes(s.id)} onChange={() => toggle(s.id)} />
            <span>{i + 1}. {s.title}</span>
            {picked.includes(s.id) && <span style={{ color: '#46d369', fontWeight: 800 }}>Level {levelNumber(s.id)}</span>}
          </label>
        ))}
      </div>
      <div style={{ display: 'flex', gap: '12px', alignItems: 'center', flexWrap: 'wrap', marginTop: '14px' }}>
        <button type="button" disabled={isPending || !picked.length} style={ui.primaryBtn}
          onClick={() => run(() => saveGameLevelsAction(episodeId, picked), () => 'Levels saved.')}>
          Save levels
        </button>
        <button type="button" disabled={isPending} style={ui.secondaryBtn}
          onClick={() => run(() => saveGameLevelsAction(episodeId, []), () => 'Back to automatic levels.')}>
          Use automatic levels
        </button>
        <button type="button" disabled={isPending} style={ui.secondaryBtn}
          onClick={() => run(() => loadGameSlidesAction(episodeId), r => `Reloaded ${r.count} slides.`)}>
          Reload slides
        </button>
        {msg && <span role="status" style={message(msg.ok)}>{msg.text}</span>}
      </div>
    </div>
  );
}
