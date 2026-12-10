import prisma from '@/lib/prisma';

// ---------------------------------------------------------------------------
// Checkpoints for eBooks (Flip PDF flipbooks) and games (Storyline).
//
// A bridge script inside each package (public/vyoma-progress.js) reports what is on screen: the
// visible pages of a flipbook, or the current slide of a game. The server turns those reports into
// checkpoints, measuring all time itself, and the episode completes (coins, certificate) only when
// every checkpoint is cleared.
//
//   eBook: a page counts as read after the time it takes to read it: its letters (from the book's
//          own page text) / CHECKPOINT_CHARS_PER_SECOND (default 15), between 5 s and 2 min. Pages
//          without text (scans, pictures) take CHECKPOINT_PAGE_SECONDS (default 20 s). On a two-page
//          spread the times add up. Checkpoints at 25%, 50%, 75% and CHECKPOINT_PAGE_PERCENT
//          (default 80%) of pages read.
//   Game:  each level is a checkpoint. Levels are the slides an admin picked, else slides named like
//          "level1_complete" / "Results Slide", else the last slide. A level counts once at least
//          CHECKPOINT_SECONDS_PER_LEVEL (default 30 s) per level has passed since the game was opened,
//          and the game completes only after CHECKPOINT_GAME_MIN_SECONDS (default 120 s) in all.
//
// Storage (no schema change): progress events are TelemetryEvent rows (sourceId = episode id), and
// what is known about each package (page total, slide list, chosen levels) is a SystemSetting row.
// ---------------------------------------------------------------------------

export const EV_VIEW = 'CHECKPOINT_VIEW';     // what was on screen from createdAt on: {pages} or {slide}
export const EV_PAGE = 'CHECKPOINT_PAGE';     // one page counted as read: {page}
export const EV_LEVEL = 'CHECKPOINT_LEVEL';   // one game level cleared: {slideId}

const metaKey = (episodeId: string) => `EPISODE_CHECKPOINTS_${episodeId}`;

export interface SlideInfo { id: string; title: string }
export interface EpisodeCheckpointMeta {
  kind: 'pages' | 'slides';
  totalPages?: number;
  /** Letters on each page (index 0 = page 1), from the book's own text; 0 = no text */
  pageChars?: number[];
  slides?: SlideInfo[];
  /** Slide ids an admin chose as levels, in order. Empty or absent = automatic. */
  chosen?: string[];
}
export interface CheckpointStatus {
  kind: 'pages' | 'slides';
  checkpoints: { label: string; cleared: boolean }[];
  cleared: number;
  total: number;
  completed: boolean;
  /** eBooks: pages read so far and pages needed in all */
  pagesRead?: number;
  pagesNeeded?: number;
}

export async function getMeta(episodeId: string): Promise<EpisodeCheckpointMeta | null> {
  const row = await prisma.systemSetting.findUnique({ where: { key: metaKey(episodeId) } });
  if (!row) return null;
  try { return JSON.parse(row.value); } catch { return null; }
}

export async function saveMeta(episodeId: string, meta: EpisodeCheckpointMeta) {
  const value = JSON.stringify(meta);
  await prisma.systemSetting.upsert({ where: { key: metaKey(episodeId) }, update: { value }, create: { key: metaKey(episodeId), value } });
}

async function numberSetting(key: string, fallback: number, min: number, max: number): Promise<number> {
  try {
    const s = await prisma.systemSetting.findUnique({ where: { key } });
    const n = s ? parseFloat(s.value) : NaN;
    if (Number.isFinite(n) && n >= min && n <= max) return n;
  } catch {}
  return fallback;
}

export async function checkpointSettings() {
  const [pageSeconds, charsPerSecond, pagePercent, secondsPerLevel, gameMinSeconds] = await Promise.all([
    numberSetting('CHECKPOINT_PAGE_SECONDS', 20, 0, 600),
    numberSetting('CHECKPOINT_CHARS_PER_SECOND', 15, 1, 200),
    numberSetting('CHECKPOINT_PAGE_PERCENT', 80, 1, 100),
    numberSetting('CHECKPOINT_SECONDS_PER_LEVEL', 30, 0, 3600),
    numberSetting('CHECKPOINT_GAME_MIN_SECONDS', 120, 0, 36000),
  ]);
  return { pageSeconds, charsPerSecond, pagePercent, secondsPerLevel, gameMinSeconds };
}

export const MIN_PAGE_SECONDS = 5;
export const MAX_PAGE_SECONDS = 120;

/** Seconds a page must stay on screen to count as read. */
export function secondsForPage(
  page: number,
  pageChars: number[] | undefined,
  settings: { pageSeconds: number; charsPerSecond: number },
): number {
  const chars = pageChars?.[page - 1] || 0;
  if (!chars) return settings.pageSeconds;
  return Math.min(MAX_PAGE_SECONDS, Math.max(MIN_PAGE_SECONDS, Math.round(chars / settings.charsPerSecond)));
}

const AUTO_LEVEL = /complete|result|finish|well ?done|congrat/i;

/** The slides that count as levels, in order. */
export function levelSlides(meta: EpisodeCheckpointMeta): SlideInfo[] {
  const slides = meta.slides || [];
  if (meta.chosen?.length) {
    const byId = new Map(slides.map(s => [s.id, s]));
    return meta.chosen.map(id => byId.get(id) || { id, title: id });
  }
  const named = slides.filter(s => AUTO_LEVEL.test(s.title));
  if (named.length) return named;
  return slides.length ? [slides[slides.length - 1]] : [];
}

/** Page counts at which the eBook checkpoints clear: 25%, 50%, 75% and the completion percentage. */
export function pageThresholds(totalPages: number, pagePercent: number): { label: string; pages: number }[] {
  const marks = [25, 50, 75].filter(p => p < pagePercent).concat([pagePercent]);
  return marks.map(p => ({ label: `${p}% read`, pages: Math.max(1, Math.ceil((totalPages * p) / 100)) }));
}

function parseMeta(s: string | null): any {
  try { return s ? JSON.parse(s) : {}; } catch { return {}; }
}

async function events(userId: string, episodeId: string, eventType: string) {
  return prisma.telemetryEvent.findMany({
    where: { userId, sourceId: episodeId, eventType },
    orderBy: { createdAt: 'asc' },
    select: { metadata: true, createdAt: true },
  });
}

export async function computeStatus(userId: string, episodeId: string, meta: EpisodeCheckpointMeta): Promise<CheckpointStatus> {
  const settings = await checkpointSettings();
  if (meta.kind === 'pages') {
    const total = meta.totalPages || 0;
    const read = new Set((await events(userId, episodeId, EV_PAGE)).map(e => parseMeta(e.metadata).page));
    const thresholds = total > 0 ? pageThresholds(total, settings.pagePercent) : [];
    const checkpoints = thresholds.map(t => ({ label: t.label, cleared: read.size >= t.pages }));
    const cleared = checkpoints.filter(c => c.cleared).length;
    return {
      kind: 'pages', checkpoints, cleared, total: checkpoints.length,
      completed: checkpoints.length > 0 && cleared === checkpoints.length,
      pagesRead: read.size, pagesNeeded: thresholds.length ? thresholds[thresholds.length - 1].pages : 0,
    };
  }
  const levels = levelSlides(meta);
  const done = new Set((await events(userId, episodeId, EV_LEVEL)).map(e => parseMeta(e.metadata).slideId));
  const checkpoints = levels.map((l, i) => ({ label: `Level ${i + 1}`, cleared: done.has(l.id) }));
  const cleared = checkpoints.filter(c => c.cleared).length;
  return { kind: 'slides', checkpoints, cleared, total: checkpoints.length, completed: checkpoints.length > 0 && cleared === checkpoints.length };
}

export interface BridgeReport {
  kind: 'pages' | 'slides';
  pages?: number[];
  totalPages?: number;
  pageChars?: number[];
  slideId?: string;
  slides?: SlideInfo[];
}

/** Validates and normalises what the player forwarded from the bridge. Returns null when unusable. */
export function parseReport(body: any): BridgeReport | null {
  if (body?.kind === 'pages') {
    const totalPages = Number(body.totalPages);
    if (!Number.isInteger(totalPages) || totalPages < 1 || totalPages > 5000) return null;
    const pages = Array.isArray(body.pages) ? body.pages.map(Number).filter((p: number) => Number.isInteger(p) && p >= 1 && p <= totalPages) : [];
    if (pages.length < 1 || pages.length > 2) return null;
    const pageChars = Array.isArray(body.pageChars) && body.pageChars.length <= totalPages
      ? body.pageChars.map((n: any) => (Number.isInteger(n) && n >= 0 && n <= 100000 ? n : 0))
      : undefined;
    return { kind: 'pages', pages: [...new Set<number>(pages)].sort((a, b) => a - b), totalPages, pageChars };
  }
  if (body?.kind === 'slides') {
    const slideId = typeof body.slideId === 'string' && /^[A-Za-z0-9_-]{1,40}$/.test(body.slideId) ? body.slideId : null;
    if (!slideId) return null;
    const slides = Array.isArray(body.slides)
      ? body.slides
          .filter((s: any) => s && typeof s.id === 'string' && /^[A-Za-z0-9_-]{1,40}$/.test(s.id))
          .slice(0, 500)
          .map((s: any) => ({ id: s.id, title: String(s.title || '').replace(/<[^>]*>/g, '').trim().slice(0, 120) || s.id }))
      : undefined;
    return { kind: 'slides', slideId, slides };
  }
  return null;
}

/**
 * Records one bridge report and returns the checkpoint status after it.
 *
 * The package is trusted only for what is on screen, never for time: a page or level counts only
 * when the server's own clock says the learner has been there long enough.
 */
export async function recordReport(userId: string, episodeId: string, report: BridgeReport, startedAt: Date): Promise<CheckpointStatus> {
  const settings = await checkpointSettings();
  let meta = await getMeta(episodeId);

  // What the package says about itself. The first report sets it; later ones may only grow the page
  // total or fill a missing slide list, so one learner cannot shrink the book for everyone.
  if (report.kind === 'pages') {
    const known = meta?.kind === 'pages' ? meta : null;
    const totalPages = Math.max(report.totalPages || 0, known?.totalPages || 0);
    // Letters per page only ever go up, so a doctored report cannot make pages quicker to read.
    let pageChars = known?.pageChars;
    if (report.pageChars?.length) {
      const merged = Array.from({ length: Math.max(report.pageChars.length, pageChars?.length || 0) },
        (_, i) => Math.max(report.pageChars![i] || 0, pageChars?.[i] || 0));
      if (!pageChars || merged.some((n, i) => n !== pageChars![i])) pageChars = merged;
    }
    if (!known || totalPages !== known.totalPages || pageChars !== known.pageChars) {
      meta = { kind: 'pages', totalPages, ...(pageChars ? { pageChars } : {}) };
      await saveMeta(episodeId, meta);
    }
  } else if (!meta || meta.kind !== 'slides' || (!meta.slides?.length && report.slides?.length)) {
    meta = { kind: 'slides', slides: report.slides || meta?.slides || [], chosen: meta?.chosen };
    await saveMeta(episodeId, meta);
  }

  const now = Date.now();
  const onScreen = report.kind === 'pages' ? { pages: report.pages } : { slide: report.slideId };
  const lastView = await prisma.telemetryEvent.findFirst({
    where: { userId, sourceId: episodeId, eventType: EV_VIEW },
    orderBy: { createdAt: 'desc' },
  });
  const sameView = lastView && JSON.stringify(parseMeta(lastView.metadata)) === JSON.stringify(onScreen);
  if (!sameView) {
    await prisma.telemetryEvent.create({ data: { eventType: EV_VIEW, sourceId: episodeId, userId, metadata: JSON.stringify(onScreen) } });
  }
  const secondsOnView = sameView ? (now - lastView!.createdAt.getTime()) / 1000 : 0;

  if (report.kind === 'pages') {
    // Pages on screen long enough to read them count as read. On a two-page spread the reading
    // times of the pages not yet read add up.
    const read = new Set((await events(userId, episodeId, EV_PAGE)).map(e => parseMeta(e.metadata).page));
    const fresh = (report.pages || []).filter(p => !read.has(p));
    const needed = fresh.reduce((sum, p) => sum + secondsForPage(p, (meta as EpisodeCheckpointMeta).pageChars, settings), 0);
    if (fresh.length && secondsOnView >= needed) {
      await prisma.telemetryEvent.createMany({
        data: fresh.map(page => ({ eventType: EV_PAGE, sourceId: episodeId, userId, metadata: JSON.stringify({ page }) })),
      });
    }
  } else {
    // A level counts when its slide is on screen and enough time has passed since the game was opened.
    const levels = levelSlides(meta!);
    const index = levels.findIndex(l => l.id === report.slideId);
    if (index >= 0) {
      const secondsInGame = (now - startedAt.getTime()) / 1000;
      if (secondsInGame >= settings.secondsPerLevel * (index + 1)) {
        const done = new Set((await events(userId, episodeId, EV_LEVEL)).map(e => parseMeta(e.metadata).slideId));
        if (!done.has(report.slideId)) {
          await prisma.telemetryEvent.create({
            data: { eventType: EV_LEVEL, sourceId: episodeId, userId, metadata: JSON.stringify({ slideId: report.slideId }) },
          });
        }
      }
    }
  }

  const status = await computeStatus(userId, episodeId, meta!);
  if (status.completed && meta!.kind === 'slides') {
    // The whole game must also have taken a minimum time.
    const secondsInGame = (now - startedAt.getTime()) / 1000;
    if (secondsInGame < settings.gameMinSeconds) status.completed = false;
  }
  return status;
}

/** Decodes the single-quoted JS string literal starting at `start` (the opening quote). */
function readJsString(text: string, start: number): string | null {
  const quote = text[start];
  let out = '';
  for (let i = start + 1; i < text.length; i++) {
    const c = text[i];
    if (c === quote) return out;
    if (c !== '\\') { out += c; continue; }
    const n = text[++i];
    if (n === 'n') out += '\n';
    else if (n === 't') out += '\t';
    else if (n === 'r') out += '\r';
    else if (n === 'b') out += '\b';
    else if (n === 'f') out += '\f';
    else if (n === 'u') { out += String.fromCharCode(parseInt(text.slice(i + 1, i + 5), 16)); i += 4; }
    else if (n === 'x') { out += String.fromCharCode(parseInt(text.slice(i + 1, i + 3), 16)); i += 2; }
    else out += n; // \' \" \\ \/ and anything else: the character itself
  }
  return null;
}

/**
 * Slide list from a Storyline package's html5/data/js/data.js, which reads
 * `window.globalProvideData('data', '<json>')`. Parsed as data, never executed.
 */
export function parseStorylineSlides(text: string): SlideInfo[] {
  const m = /globalProvideData\(\s*['"]data['"]\s*,\s*/.exec(text);
  if (!m) return [];
  const json = readJsString(text, m.index + m[0].length);
  if (!json) return [];
  let data: any;
  try { data = JSON.parse(json); } catch { return []; }
  const slides: SlideInfo[] = [];
  for (const scene of data?.scenes || []) {
    for (const s of scene?.slides || []) {
      if (s?.id && !/PromptSlide$|ErrorSlide$/.test(s.id)) {
        slides.push({ id: String(s.id), title: String(s.title || '').replace(/<[^>]*>/g, '').trim() || String(s.id) });
      }
    }
  }
  return slides;
}
