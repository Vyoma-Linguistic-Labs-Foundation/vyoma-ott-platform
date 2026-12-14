'use server';

import prisma from '@/lib/prisma';
import { getSessionIdentity } from '@/lib/auth';
import { extractDocxContent, parseCsvRow } from '@/lib/doc-parser';
import {
  normalizeScheduledDate,
  normalizeScheduledTime,
  normalizeSubhashitaStatus,
  resolvePreservedScheduledTime,
  selectSubhashitaOfTheDay,
  type SubhashitaStatus,
} from '@/lib/subhashita-schedule';
import { revalidatePath, unstable_noStore as noStore } from 'next/cache';

async function checkAdminAccess() {
  const user = await getSessionIdentity();
  const ACCEPTED_ROLES = ['SUPER_ADMIN', 'ADMIN'];
  if (!user || !ACCEPTED_ROLES.includes(user.role)) {
    throw new Error('Forbidden: Admin access required.');
  }
  return user;
}

export async function getAllSubhashitas() {
  noStore();
  await checkAdminAccess();

  try {
    return await prisma.subhashita.findMany({
      orderBy: [{ scheduledDate: 'desc' }, { scheduledTime: 'desc' }, { createdAt: 'desc' }],
    });
  } catch (error: any) {
    console.error('Failed to fetch subhashitas:', error);
    throw new Error(error.message || 'Failed to fetch subhashitas');
  }
}

export async function deleteSubhashita(id: string) {
  await checkAdminAccess();

  try {
    await prisma.subhashita.delete({ where: { id } });
    revalidatePath('/');
    revalidatePath('/admin/sanskrit-settings/subhashitas');
    return { success: true };
  } catch (error: any) {
    console.error('Failed to delete subhashita:', error);
    return { success: false, error: error.message || 'Failed to delete subhashita' };
  }
}

export async function createSubhashita(data: {
  sanskrit: string;
  transliteration: string;
  translation: string;
  source: string;
  words: { word: string; meaning: string }[];
  status?: SubhashitaStatus;
  scheduledDate?: string | null;
  scheduledTime?: string | null;
}) {
  await checkAdminAccess();

  try {
    const cleanDate = normalizeScheduledDate(data.scheduledDate);
    const cleanTime = resolvePreservedScheduledTime(data.scheduledTime, Boolean(cleanDate));
    const status = normalizeSubhashitaStatus(data.status);

    if (status === 'SCHEDULED' && !cleanDate) {
      return { success: false, error: 'Please select a publish date when scheduling a Subhashita.' };
    }

    await prisma.subhashita.create({
      data: {
        sanskrit: data.sanskrit.trim(),
        transliteration: data.transliteration.trim(),
        translation: data.translation.trim(),
        source: data.source.trim() || 'Unknown',
        wordsJson: JSON.stringify(data.words.filter((w) => w.word.trim())),
        status,
        scheduledDate: cleanDate,
        scheduledTime: cleanTime,
      },
    });
    revalidatePath('/');
    revalidatePath('/admin/sanskrit-settings/subhashitas');
    return { success: true };
  } catch (error: any) {
    console.error('Failed to create subhashita:', error);
    return { success: false, error: error.message || 'Failed to create subhashita' };
  }
}

export async function updateSubhashita(
  id: string,
  data: {
    sanskrit: string;
    transliteration: string;
    translation: string;
    source: string;
    words: { word: string; meaning: string }[];
    status: SubhashitaStatus;
    scheduledDate?: string | null;
    scheduledTime?: string | null;
  }
) {
  await checkAdminAccess();

  try {
    const cleanDate = normalizeScheduledDate(data.scheduledDate);
    const cleanTime = resolvePreservedScheduledTime(data.scheduledTime, Boolean(cleanDate));
    const status = normalizeSubhashitaStatus(data.status);

    if (status === 'SCHEDULED' && !cleanDate) {
      return { success: false, error: 'Please select a publish date when scheduling a Subhashita.' };
    }

    await prisma.subhashita.update({
      where: { id },
      data: {
        sanskrit: data.sanskrit.trim(),
        transliteration: data.transliteration.trim(),
        translation: data.translation.trim(),
        source: data.source.trim() || 'Unknown',
        wordsJson: JSON.stringify(data.words.filter((w) => w.word.trim())),
        status,
        scheduledDate: cleanDate,
        scheduledTime: cleanTime,
      },
    });
    revalidatePath('/');
    revalidatePath('/admin/sanskrit-settings/subhashitas');
    return { success: true };
  } catch (error: any) {
    console.error('Failed to update subhashita:', error);
    return { success: false, error: error.message || 'Failed to update subhashita' };
  }
}

/**
 * Updates only calendar schedule day, time (IST), and draft/scheduled/published status
 * from the embedded calendar planner.
 */
export async function updateSubhashitaSchedule(
  id: string,
  data: {
    status: SubhashitaStatus;
    scheduledDate?: string | null;
    scheduledTime?: string | null;
  }
) {
  await checkAdminAccess();

  try {
    const cleanDate = normalizeScheduledDate(data.scheduledDate);
    const cleanTime = resolvePreservedScheduledTime(data.scheduledTime, Boolean(cleanDate));
    const status = normalizeSubhashitaStatus(data.status);

    if (status === 'SCHEDULED' && !cleanDate) {
      return { success: false, error: 'Scheduled items require a calendar date (YYYY-MM-DD).' };
    }

    await prisma.subhashita.update({
      where: { id },
      data: {
        status,
        scheduledDate: cleanDate,
        scheduledTime: cleanTime,
      },
    });
    revalidatePath('/');
    revalidatePath('/admin/sanskrit-settings/subhashitas');
    return { success: true };
  } catch (error: any) {
    console.error('Failed to update subhashita schedule:', error);
    return { success: false, error: error.message || 'Failed to update schedule' };
  }
}

export async function toggleSubhashitaStatus(id: string, status: SubhashitaStatus) {
  await checkAdminAccess();

  try {
    const normalized = normalizeSubhashitaStatus(status);
    if (normalized === 'SCHEDULED') {
      const existing = await prisma.subhashita.findUnique({ where: { id }, select: { scheduledDate: true } });
      if (!existing?.scheduledDate) {
        return { success: false, error: 'Assign a calendar date before moving an item to Scheduled.' };
      }
    }

    await prisma.subhashita.update({
      where: { id },
      data: { status: normalized },
    });
    revalidatePath('/');
    revalidatePath('/admin/sanskrit-settings/subhashitas');
    return { success: true };
  } catch (error: any) {
    console.error('Failed to toggle subhashita status:', error);
    return { success: false, error: error.message || 'Failed to update status' };
  }
}

/**
 * Dynamic lookup for the Daily Shloka / Subhashita widget:
 * 1. Considers PUBLISHED & SCHEDULED entries whose IST (scheduledDate, scheduledTime) has arrived.
 * 2. Prioritizes entries scheduled for today's IST date (latest elapsed time if multiple on same day).
 * 3. Otherwise rotates deterministically across all live entries, excluding DRAFT and future-scheduled items.
 */
export async function getSubhashitaOfTheDay() {
  noStore();
  try {
    const candidates = await prisma.subhashita.findMany({
      where: { status: { in: ['PUBLISHED', 'SCHEDULED'] } },
      orderBy: [{ createdAt: 'asc' }],
    });
    return selectSubhashitaOfTheDay(candidates, new Date());
  } catch (error) {
    console.error('Failed to calculate Subhashita of the Day:', error);
    return null;
  }
}

/**
 * Bulk uploader parsing CSV, TXT, or Word (.docx) table/text for Subhashitas
 */
export async function uploadSubhashitasCSV(fd: FormData) {
  await checkAdminAccess();

  try {
    const uploadedFile = fd.get('csvFile') as File | null;
    const rawText = (fd.get('csvText') as string) || '';

    let tableRows: string[][] = [];

    if (uploadedFile && uploadedFile.size > 0) {
      const lowerName = uploadedFile.name.toLowerCase();
      if (lowerName.endsWith('.docx')) {
        const buf = Buffer.from(await uploadedFile.arrayBuffer());
        const doc = extractDocxContent(buf);
        if (doc.tableRows.length > 1) {
          tableRows = doc.tableRows;
        } else {
          tableRows = doc.lines.map(parseCsvRow);
        }
      } else {
        const text = await uploadedFile.text();
        tableRows = text
          .split(/\r?\n/)
          .map((l) => l.trim())
          .filter(Boolean)
          .map(parseCsvRow);
      }
    } else if (rawText.trim()) {
      tableRows = rawText
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean)
        .map(parseCsvRow);
    }

    if (tableRows.length <= 1) {
      return { error: 'Import must contain a header row and at least one Shloka record.' };
    }

    const headers = tableRows[0].map((h) => h.toLowerCase().replace(/['"]/g, '').trim());
    const sanskritIdx = headers.findIndex(
      (h) => h.includes('sanskrit') || h.includes('shloka') || h.includes('sloka') || h.includes('verse')
    );
    const translitIdx = headers.findIndex(
      (h) => h.includes('transliteration') || h.includes('english sanskrit') || h.includes('translit')
    );
    const translationIdx = headers.findIndex(
      (h) => h.includes('translation') || h.includes('meaning') || h.includes('english translation')
    );
    const sourceIdx = headers.findIndex(
      (h) => h.includes('source') || h.includes('origin') || h.includes('book')
    );
    const wordsIdx = headers.findIndex(
      (h) => h.includes('words') || h.includes('splits') || h.includes('vocabulary')
    );
    const statusIdx = headers.findIndex((h) => h.includes('status') || h.includes('state'));
    const dateIdx = headers.findIndex((h) => h.includes('scheduled_date') || h === 'date' || h === 'schedule');
    const timeIdx = headers.findIndex((h) => h.includes('scheduled_time') || h.includes('publish_time') || h === 'time');

    if (sanskritIdx === -1) return { error: 'File must contain a "sanskrit" or "shloka" column.' };
    if (translitIdx === -1) return { error: 'File must contain a "transliteration" column.' };
    if (translationIdx === -1) return { error: 'File must contain a "translation" or "meaning" column.' };

    let count = 0;
    const errors: string[] = [];

    for (let i = 1; i < tableRows.length; i++) {
      try {
        const cells = tableRows[i];
        if (!cells || cells.length < 3) continue;

        const sanskrit = cells[sanskritIdx];
        const transliteration = cells[translitIdx];
        const translation = cells[translationIdx];

        if (!sanskrit || !transliteration || !translation) {
          errors.push(`Row ${i + 1}: Missing sanskrit, transliteration, or translation.`);
          continue;
        }

        const source = sourceIdx !== -1 && cells[sourceIdx] ? cells[sourceIdx] : 'Unknown';
        const wordsCell = wordsIdx !== -1 && cells[wordsIdx] ? cells[wordsIdx] : '';
        const scheduledDate = dateIdx !== -1 ? normalizeScheduledDate(cells[dateIdx]) : null;
        const scheduledTime = scheduledDate && timeIdx !== -1 ? normalizeScheduledTime(cells[timeIdx]) : null;
        const parsedStatus = statusIdx !== -1 ? normalizeSubhashitaStatus(cells[statusIdx]) : 'PUBLISHED';
        const status: SubhashitaStatus =
          parsedStatus === 'SCHEDULED' && !scheduledDate ? 'DRAFT' : parsedStatus;

        let wordsJsonArray: { word: string; meaning: string }[] = [];
        if (wordsCell) {
          wordsJsonArray = wordsCell
            .split(';')
            .map((w) => {
              const splitIdx = w.indexOf(':');
              if (splitIdx === -1) return { word: w.trim(), meaning: '' };
              return {
                word: w.substring(0, splitIdx).trim(),
                meaning: w.substring(splitIdx + 1).trim(),
              };
            })
            .filter((w) => w.word);
        }

        await prisma.subhashita.create({
          data: {
            sanskrit: sanskrit.replace(/\\n/g, '\n'),
            transliteration: transliteration.replace(/\\n/g, '\n'),
            translation,
            source,
            wordsJson: JSON.stringify(wordsJsonArray),
            status,
            scheduledDate,
            scheduledTime,
          },
        });
        count++;
      } catch (err: any) {
        errors.push(`Row ${i + 1}: ${err.message || 'unknown error'}`);
      }
    }

    revalidatePath('/');
    revalidatePath('/admin/sanskrit-settings/subhashitas');
    return {
      success: true,
      count,
      errors: errors.length > 0 ? errors : undefined,
    };
  } catch (error: any) {
    console.error('Bulk upload failed:', error);
    return { error: error.message || 'Failed to process bulk upload' };
  }
}
