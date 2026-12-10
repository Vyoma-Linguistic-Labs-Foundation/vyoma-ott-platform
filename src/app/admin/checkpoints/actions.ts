"use server";

import { revalidatePath } from 'next/cache';
import prisma from '@/lib/prisma';
import { requireStaff } from '@/lib/auth';
import { extractMediaUrl, signMediaUrl } from '@/lib/cloudfront-signing';
import { getMeta, parseStorylineSlides, saveMeta } from '@/lib/checkpoints';

const SETTING_KEYS = ['CHECKPOINT_PAGE_SECONDS', 'CHECKPOINT_CHARS_PER_SECOND', 'CHECKPOINT_PAGE_PERCENT', 'CHECKPOINT_SECONDS_PER_LEVEL', 'CHECKPOINT_GAME_MIN_SECONDS'] as const;
const LIMITS: Record<string, [number, number]> = {
  CHECKPOINT_PAGE_SECONDS: [0, 600],
  CHECKPOINT_CHARS_PER_SECOND: [1, 200],
  CHECKPOINT_PAGE_PERCENT: [1, 100],
  CHECKPOINT_SECONDS_PER_LEVEL: [0, 3600],
  CHECKPOINT_GAME_MIN_SECONDS: [0, 36000],
};

export async function saveCheckpointSettingsAction(formData: FormData) {
  try {
    await requireStaff('content');
    for (const key of SETTING_KEYS) {
      const raw = String(formData.get(key) ?? '').trim();
      if (raw === '') continue;
      const n = Number(raw);
      const [min, max] = LIMITS[key];
      if (!Number.isFinite(n) || n < min || n > max) return { success: false, error: `${key}: enter a number from ${min} to ${max}.` };
      await prisma.systemSetting.upsert({ where: { key }, update: { value: String(n) }, create: { key, value: String(n) } });
    }
    revalidatePath('/admin/checkpoints');
    return { success: true };
  } catch (e: any) {
    return { success: false, error: e?.message || 'Could not save.' };
  }
}

/** Reads the game's slide list from its package (html5/data/js/data.js next to the start page). */
export async function loadGameSlidesAction(episodeId: string) {
  try {
    await requireStaff('content');
    const episode = await prisma.episode.findUnique({ where: { id: episodeId }, select: { videoUrl: true } });
    const start = extractMediaUrl(episode?.videoUrl);
    if (!/^https?:\/\//i.test(start) || !/story(_html5)?\.html?$/i.test(new URL(start).pathname)) {
      return { success: false, error: 'This lesson is not a Storyline game.' };
    }
    const dataUrl = new URL('html5/data/js/data.js', start).toString();
    const res = await fetch(signMediaUrl(dataUrl), { cache: 'no-store' });
    if (!res.ok) return { success: false, error: `Could not read the game's slide list (HTTP ${res.status}).` };
    const slides = parseStorylineSlides(await res.text());
    if (!slides.length) return { success: false, error: 'No slides found in the game package.' };
    const meta = await getMeta(episodeId);
    await saveMeta(episodeId, { kind: 'slides', slides, chosen: meta?.kind === 'slides' ? meta.chosen : undefined });
    revalidatePath('/admin/checkpoints');
    return { success: true, count: slides.length };
  } catch (e: any) {
    return { success: false, error: e?.message || 'Could not load slides.' };
  }
}

/** Saves the slides that end a level. An empty list returns the game to automatic levels. */
export async function saveGameLevelsAction(episodeId: string, slideIds: string[]) {
  try {
    await requireStaff('content');
    const meta = await getMeta(episodeId);
    if (!meta || meta.kind !== 'slides' || !meta.slides?.length) return { success: false, error: 'Load the slides first.' };
    const known = new Set(meta.slides.map(s => s.id));
    const order = meta.slides.map(s => s.id);
    const chosen = [...new Set(slideIds.filter(id => known.has(id)))].sort((a, b) => order.indexOf(a) - order.indexOf(b));
    await saveMeta(episodeId, { ...meta, chosen });
    revalidatePath('/admin/checkpoints');
    return { success: true };
  } catch (e: any) {
    return { success: false, error: e?.message || 'Could not save levels.' };
  }
}
