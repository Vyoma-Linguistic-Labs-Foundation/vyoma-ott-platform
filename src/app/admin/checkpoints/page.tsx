import prisma from '@/lib/prisma';
import { extractMediaUrl } from '@/lib/cloudfront-signing';
import { checkpointSettings, levelSlides, pageThresholds, secondsForPage, type EpisodeCheckpointMeta } from '@/lib/checkpoints';
import { ui, pill } from '../components/adminUi';
import CheckpointSettingsForm from './CheckpointSettingsForm';
import GameLevelPicker from './GameLevelPicker';

export const dynamic = 'force-dynamic';

export default async function CheckpointsPage() {
  const settings = await checkpointSettings();
  const episodes = await prisma.episode.findMany({
    where: { videoUrl: { contains: '.htm', mode: 'insensitive' } },
    select: { id: true, title: true, videoUrl: true, course: { select: { title: true } } },
    orderBy: [{ courseId: 'asc' }, { order: 'asc' }],
  });
  const metaRows = await prisma.systemSetting.findMany({
    where: { key: { in: episodes.map(e => `EPISODE_CHECKPOINTS_${e.id}`) } },
  });
  const metas = new Map<string, EpisodeCheckpointMeta>();
  for (const r of metaRows) {
    try { metas.set(r.key.replace('EPISODE_CHECKPOINTS_', ''), JSON.parse(r.value)); } catch {}
  }

  const isGame = (url: string | null) => /story(_html5)?\.html?$/i.test(extractMediaUrl(url).split('?')[0]);
  const games = episodes.filter(e => isGame(e.videoUrl));
  const books = episodes.filter(e => !isGame(e.videoUrl));

  return (
    <div style={ui.page}>
      <h1 style={ui.h1}>Lesson Checkpoints</h1>
      <p style={ui.intro}>
        eBooks and games issue their certificate only when the learner clears every checkpoint. eBook checkpoints are
        pages read; game checkpoints are levels. A lesson shows its checkpoints after anyone opens it once with the
        progress bridge in its package; until then it uses the &quot;Mark as completed&quot; button.
      </p>

      <section style={ui.section}>
        <h2 style={ui.h2}>Rules</h2>
        <p style={ui.sectionIntro}>Apply to every eBook and game. Time is always measured on the server.</p>
        <div style={ui.card}>
          <CheckpointSettingsForm settings={settings} />
        </div>
      </section>

      <section style={ui.section}>
        <h2 style={ui.h2}>Games ({games.length})</h2>
        <p style={ui.sectionIntro}>
          Each level is a checkpoint. Levels are picked automatically from slides named like &quot;level1_complete&quot; or
          &quot;Results Slide&quot;, otherwise the last slide. Tick the slides that end a level to choose them yourself.
        </p>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          {games.map(e => {
            const meta = metas.get(e.id);
            const levels = meta?.kind === 'slides' ? levelSlides(meta) : [];
            return (
              <details key={e.id} style={{ ...ui.details, marginTop: 0 }}>
                <summary style={ui.summary}>
                  <span>
                    {e.title} <span style={{ color: '#777', fontWeight: 600 }}>· {e.course?.title}</span>
                  </span>
                  <span style={pill(meta?.slides?.length ? 'ok' : 'off')}>
                    {meta?.slides?.length
                      ? `${levels.length} level${levels.length === 1 ? '' : 's'}${meta.chosen?.length ? ' (chosen)' : ' (automatic)'}`
                      : 'Slides not loaded'}
                  </span>
                </summary>
                <div style={ui.detailsBody}>
                  <GameLevelPicker
                    episodeId={e.id}
                    slides={meta?.kind === 'slides' ? meta.slides || [] : []}
                    chosen={meta?.kind === 'slides' ? meta.chosen || [] : []}
                    levelIds={levels.map(l => l.id)}
                  />
                </div>
              </details>
            );
          })}
        </div>
      </section>

      <section style={ui.section}>
        <h2 style={ui.h2}>eBooks and stories ({books.length})</h2>
        <p style={ui.sectionIntro}>The page count is read from the book the first time someone opens it.</p>
        <div style={{ ...ui.card, padding: 0, overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.85rem' }}>
            <thead>
              <tr style={{ color: '#888', textAlign: 'left' }}>
                <th style={cell}>Lesson</th>
                <th style={cell}>Course</th>
                <th style={cell}>Pages</th>
                <th style={cell}>Reading time for all pages</th>
                <th style={cell}>Checkpoints (pages read)</th>
              </tr>
            </thead>
            <tbody>
              {books.map(e => {
                const meta = metas.get(e.id);
                const total = meta?.kind === 'pages' ? meta.totalPages || 0 : 0;
                const withText = meta?.kind === 'pages' ? (meta.pageChars || []).filter(n => n > 0).length : 0;
                const minutes = total
                  ? Math.round(Array.from({ length: total }, (_, i) => secondsForPage(i + 1, meta?.pageChars, settings)).reduce((a, b) => a + b, 0) / 60)
                  : 0;
                return (
                  <tr key={e.id} style={{ borderTop: '1px solid #1c1c24', color: '#ddd' }}>
                    <td style={cell}>{e.title}</td>
                    <td style={{ ...cell, color: '#888' }}>{e.course?.title}</td>
                    <td style={cell}>{total || <span style={{ color: '#666' }}>Not opened yet</span>}</td>
                    <td style={cell}>
                      {total ? `about ${minutes} min` : '—'}
                      {total ? <div style={{ color: '#666', fontSize: '0.75rem' }}>{withText ? `${withText} of ${total} pages have text` : 'No page text: fixed time per page'}</div> : null}
                    </td>
                    <td style={cell}>
                      {total ? pageThresholds(total, settings.pagePercent).map(t => `${t.label}: ${t.pages}`).join(' · ') : '—'}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

const cell: React.CSSProperties = { padding: '10px 14px', verticalAlign: 'top' };
