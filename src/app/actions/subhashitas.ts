'use server';

import prisma from '@/lib/prisma';
import { getSessionIdentity } from '@/lib/auth';
import { extractDocxContent, parseCsvRow } from '@/lib/doc-parser';
import { revalidatePath } from 'next/cache';

async function checkAdminAccess() {
  const user = await getSessionIdentity();
  const ACCEPTED_ROLES = ['SUPER_ADMIN', 'ADMIN'];
  if (!user || !ACCEPTED_ROLES.includes(user.role)) {
    throw new Error('Forbidden: Admin access required.');
  }
  return user;
}

export async function getAllSubhashitas() {
  await checkAdminAccess();

  try {
    return await prisma.subhashita.findMany({
      orderBy: [{ scheduledDate: 'desc' }, { createdAt: 'desc' }],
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
  status?: 'DRAFT' | 'PUBLISHED';
  scheduledDate?: string | null;
}) {
  await checkAdminAccess();

  try {
    const cleanDate = data.scheduledDate?.trim() ? data.scheduledDate.trim() : null;
    await prisma.subhashita.create({
      data: {
        sanskrit: data.sanskrit.trim(),
        transliteration: data.transliteration.trim(),
        translation: data.translation.trim(),
        source: data.source.trim() || 'Unknown',
        wordsJson: JSON.stringify(data.words.filter((w) => w.word.trim())),
        status: data.status === 'DRAFT' ? 'DRAFT' : 'PUBLISHED',
        scheduledDate: cleanDate,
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
    status: 'DRAFT' | 'PUBLISHED';
    scheduledDate?: string | null;
  }
) {
  await checkAdminAccess();

  try {
    const cleanDate = data.scheduledDate?.trim() ? data.scheduledDate.trim() : null;
    await prisma.subhashita.update({
      where: { id },
      data: {
        sanskrit: data.sanskrit.trim(),
        transliteration: data.transliteration.trim(),
        translation: data.translation.trim(),
        source: data.source.trim() || 'Unknown',
        wordsJson: JSON.stringify(data.words.filter((w) => w.word.trim())),
        status: data.status === 'DRAFT' ? 'DRAFT' : 'PUBLISHED',
        scheduledDate: cleanDate,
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

export async function toggleSubhashitaStatus(id: string, status: 'DRAFT' | 'PUBLISHED') {
  await checkAdminAccess();

  try {
    await prisma.subhashita.update({
      where: { id },
      data: { status: status === 'DRAFT' ? 'DRAFT' : 'PUBLISHED' },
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
 * 1. If a PUBLISHED Subhashita is scheduled for today's IST date (YYYY-MM-DD), show it.
 * 2. Otherwise rotate deterministically across all PUBLISHED entries.
 */
export async function getSubhashitaOfTheDay() {
  try {
    const todayIst = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });

    const scheduledToday = await prisma.subhashita.findFirst({
      where: { status: 'PUBLISHED', scheduledDate: todayIst },
      orderBy: { createdAt: 'desc' },
    });
    if (scheduledToday) return scheduledToday;

    const count = await prisma.subhashita.count({ where: { status: 'PUBLISHED' } });
    if (count === 0) return null;

    const day = new Date().getDate();
    const index = day % count;
    const items = await prisma.subhashita.findMany({
      where: { status: 'PUBLISHED' },
      orderBy: { createdAt: 'asc' },
      skip: index,
      take: 1,
    });
    return items[0] || null;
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
    const dateIdx = headers.findIndex((h) => h.includes('schedule') || h.includes('date'));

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
        const rawStatus = statusIdx !== -1 && cells[statusIdx] ? cells[statusIdx].toUpperCase() : 'PUBLISHED';
        const status = rawStatus === 'DRAFT' ? 'DRAFT' : 'PUBLISHED';
        const rawDate = dateIdx !== -1 && cells[dateIdx] ? cells[dateIdx].trim() : '';
        const scheduledDate = /^\d{4}-\d{2}-\d{2}$/.test(rawDate) ? rawDate : null;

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
