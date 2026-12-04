'use server';

import prisma from '@/lib/prisma';
import { getSessionIdentity } from '@/lib/auth';
import { extractDocxContent, parseCsvRow, tokenizeSanskritShloka } from '@/lib/doc-parser';
import { revalidatePath } from 'next/cache';

async function checkAdminAccess() {
  const user = await getSessionIdentity();
  if (!user || (user.role !== 'SUPER_ADMIN' && user.role !== 'ADMIN')) {
    throw new Error('Forbidden: Admin access required.');
  }
  return user;
}

export interface MemorizerShlokaItem {
  id: string;
  title: string;
  sanskrit: string;
  translation: string;
  source: string;
  words: string[];
  status: string;
}

function parseWords(wordsJson: string, fallbackSanskrit: string): string[] {
  try {
    const arr = JSON.parse(wordsJson);
    if (Array.isArray(arr) && arr.length > 0) {
      return arr.map((w) => String(w).trim()).filter(Boolean);
    }
  } catch {}
  return tokenizeSanskritShloka(fallbackSanskrit);
}

/** Public endpoint for the Shloka Memorizer Game UI */
export async function getPublishedMemorizerShlokas(): Promise<MemorizerShlokaItem[]> {
  try {
    const rows = await prisma.memorizerShloka.findMany({
      where: { status: 'PUBLISHED' },
      orderBy: { createdAt: 'desc' },
    });
    return rows.map((r) => ({
      id: r.id,
      title: r.title,
      sanskrit: r.sanskrit,
      translation: r.translation,
      source: r.source,
      words: parseWords(r.wordsJson, r.sanskrit),
      status: r.status,
    }));
  } catch (e) {
    console.error('Failed to fetch published memorizer shlokas:', e);
    return [];
  }
}

export async function getAllMemorizerShlokas(): Promise<MemorizerShlokaItem[]> {
  await checkAdminAccess();
  const rows = await prisma.memorizerShloka.findMany({
    orderBy: { createdAt: 'desc' },
  });
  return rows.map((r) => ({
    id: r.id,
    title: r.title,
    sanskrit: r.sanskrit,
    translation: r.translation,
    source: r.source,
    words: parseWords(r.wordsJson, r.sanskrit),
    status: r.status,
  }));
}

export async function createMemorizerShloka(data: {
  title: string;
  sanskrit: string;
  translation?: string;
  source?: string;
  words?: string[];
  status?: 'DRAFT' | 'PUBLISHED';
}) {
  await checkAdminAccess();
  const sanskrit = data.sanskrit.trim();
  const tokens =
    data.words && data.words.length > 0
      ? data.words.map((w) => w.trim()).filter(Boolean)
      : tokenizeSanskritShloka(sanskrit);

  if (!data.title.trim() || !sanskrit || tokens.length < 2) {
    return { success: false, error: 'Title, Sanskrit shloka text, and at least 2 word blocks are required.' };
  }

  try {
    await prisma.memorizerShloka.create({
      data: {
        title: data.title.trim(),
        sanskrit,
        translation: (data.translation || '').trim(),
        source: (data.source || '').trim() || 'Classical Text',
        wordsJson: JSON.stringify(tokens),
        status: data.status === 'DRAFT' ? 'DRAFT' : 'PUBLISHED',
      },
    });
    revalidatePath('/admin/sanskrit-settings/memorizer');
    revalidatePath('/tools/shloka-memorizer');
    return { success: true };
  } catch (err: any) {
    return { success: false, error: err.message || 'Failed to add shloka' };
  }
}

export async function updateMemorizerShloka(
  id: string,
  data: {
    title: string;
    sanskrit: string;
    translation?: string;
    source?: string;
    words?: string[];
    status: 'DRAFT' | 'PUBLISHED';
  }
) {
  await checkAdminAccess();
  const sanskrit = data.sanskrit.trim();
  const tokens =
    data.words && data.words.length > 0
      ? data.words.map((w) => w.trim()).filter(Boolean)
      : tokenizeSanskritShloka(sanskrit);

  if (!data.title.trim() || !sanskrit || tokens.length < 2) {
    return { success: false, error: 'Title, Sanskrit shloka text, and at least 2 word blocks are required.' };
  }

  try {
    await prisma.memorizerShloka.update({
      where: { id },
      data: {
        title: data.title.trim(),
        sanskrit,
        translation: (data.translation || '').trim(),
        source: (data.source || '').trim() || 'Classical Text',
        wordsJson: JSON.stringify(tokens),
        status: data.status === 'DRAFT' ? 'DRAFT' : 'PUBLISHED',
      },
    });
    revalidatePath('/admin/sanskrit-settings/memorizer');
    revalidatePath('/tools/shloka-memorizer');
    return { success: true };
  } catch (err: any) {
    return { success: false, error: err.message || 'Failed to update shloka' };
  }
}

export async function toggleMemorizerStatus(id: string, status: 'DRAFT' | 'PUBLISHED') {
  await checkAdminAccess();
  try {
    await prisma.memorizerShloka.update({
      where: { id },
      data: { status: status === 'DRAFT' ? 'DRAFT' : 'PUBLISHED' },
    });
    revalidatePath('/admin/sanskrit-settings/memorizer');
    revalidatePath('/tools/shloka-memorizer');
    return { success: true };
  } catch (err: any) {
    return { success: false, error: err.message || 'Failed to update status' };
  }
}

export async function deleteMemorizerShloka(id: string) {
  await checkAdminAccess();
  try {
    await prisma.memorizerShloka.delete({ where: { id } });
    revalidatePath('/admin/sanskrit-settings/memorizer');
    revalidatePath('/tools/shloka-memorizer');
    return { success: true };
  } catch (err: any) {
    return { success: false, error: err.message || 'Failed to delete shloka' };
  }
}

interface ParsedMemorizerInput {
  title: string;
  sanskrit: string;
  translation?: string;
  source?: string;
  words?: string[];
  status?: 'DRAFT' | 'PUBLISHED';
}

function parsePlainTxtRecords(lines: string[]): ParsedMemorizerInput[] {
  // Support labeled multi-line records ("Title: ...", "Shloka: ...", "Translation: ...", "Source: ...")
  // separated by blank lines or `---`, OR pipe-delimited lines (`Title | Shloka | Translation | Source`)
  const items: ParsedMemorizerInput[] = [];
  let current: Partial<ParsedMemorizerInput> = {};

  const flushCurrent = () => {
    if (current.sanskrit) {
      items.push({
        title: current.title || current.sanskrit.slice(0, 32),
        sanskrit: current.sanskrit,
        translation: current.translation || '',
        source: current.source || 'Classical Text',
        words: current.words,
        status: current.status,
      });
    }
    current = {};
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line === '---') {
      flushCurrent();
      continue;
    }

    if (line.includes('|') && !line.toLowerCase().startsWith('title:')) {
      const parts = line.split('|').map((s) => s.trim());
      if (parts.length >= 2) {
        items.push({
          title: parts[0],
          sanskrit: parts[1],
          translation: parts[2] || '',
          source: parts[3] || 'Classical Text',
          words: parts[4] ? parts[4].split(';').map((w) => w.trim()).filter(Boolean) : undefined,
        });
        continue;
      }
    }

    const colonIdx = line.indexOf(':');
    if (colonIdx > 0) {
      const key = line.slice(0, colonIdx).toLowerCase().trim();
      const val = line.slice(colonIdx + 1).trim();
      if (key === 'title' || key === 'name') {
        if (current.sanskrit) flushCurrent();
        current.title = val;
        continue;
      }
      if (key === 'sanskrit' || key === 'shloka' || key === 'sloka' || key === 'verse') {
        current.sanskrit = val;
        continue;
      }
      if (key === 'translation' || key === 'meaning') {
        current.translation = val;
        continue;
      }
      if (key === 'source' || key === 'book') {
        current.source = val;
        continue;
      }
      if (key === 'words' || key === 'blocks') {
        current.words = val.split(/[;|,]+/).map((w) => w.trim()).filter(Boolean);
        continue;
      }
      if (key === 'status') {
        current.status = val.toUpperCase() === 'DRAFT' ? 'DRAFT' : 'PUBLISHED';
        continue;
      }
    }

    // Bare line fallback: append or treat as shloka if not assigned
    if (!current.sanskrit) current.sanskrit = line;
    else current.sanskrit = `${current.sanskrit}\n${line}`;
  }

  flushCurrent();
  return items;
}

/**
 * Bulk importer for Shloka Memorizer Game supporting:
 * - CSV (.csv)
 * - Microsoft Word (.docx tables or labeled paragraphs)
 * - Plain Text (.txt) / Pipe-delimited / Labeled blocks
 * - JSON (.json array)
 */
export async function bulkImportMemorizerShlokas(fd: FormData) {
  await checkAdminAccess();

  try {
    const file = fd.get('importFile') as File | null;
    const rawText = (fd.get('rawText') as string) || '';
    const defaultStatus = ((fd.get('defaultStatus') as string) || 'PUBLISHED').toUpperCase() === 'DRAFT' ? 'DRAFT' : 'PUBLISHED';

    const parsedRecords: ParsedMemorizerInput[] = [];
    const errors: string[] = [];

    const parseTableRows = (rows: string[][]) => {
      if (rows.length <= 1) return;
      const headers = rows[0].map((h) => h.toLowerCase().trim());
      const titleIdx = headers.findIndex((h) => h.includes('title') || h.includes('name'));
      const sanskritIdx = headers.findIndex(
        (h) => h.includes('sanskrit') || h.includes('shloka') || h.includes('sloka') || h.includes('verse')
      );
      const transIdx = headers.findIndex((h) => h.includes('translation') || h.includes('meaning'));
      const sourceIdx = headers.findIndex((h) => h.includes('source') || h.includes('book'));
      const wordsIdx = headers.findIndex((h) => h.includes('words') || h.includes('blocks') || h.includes('tokens'));
      const statusIdx = headers.findIndex((h) => h.includes('status'));

      if (sanskritIdx === -1) {
        errors.push('Table/CSV header must include a "sanskrit" or "shloka" column.');
        return;
      }

      for (let i = 1; i < rows.length; i++) {
        const cells = rows[i];
        const sanskrit = (cells[sanskritIdx] || '').replace(/\\n/g, '\n').trim();
        if (!sanskrit) {
          errors.push(`Row ${i + 1}: Empty Sanskrit verse.`);
          continue;
        }
        const title = (titleIdx !== -1 && cells[titleIdx] ? cells[titleIdx] : sanskrit.slice(0, 36)).trim();
        const translation = transIdx !== -1 && cells[transIdx] ? cells[transIdx].trim() : '';
        const source = sourceIdx !== -1 && cells[sourceIdx] ? cells[sourceIdx].trim() : 'Classical Text';
        const wordsRaw = wordsIdx !== -1 && cells[wordsIdx] ? cells[wordsIdx] : '';
        const words = wordsRaw ? wordsRaw.split(/[;|]+/).map((w) => w.trim()).filter(Boolean) : undefined;
        const rowStatus =
          statusIdx !== -1 && cells[statusIdx]
            ? cells[statusIdx].toUpperCase().trim() === 'DRAFT'
              ? 'DRAFT'
              : 'PUBLISHED'
            : defaultStatus;

        parsedRecords.push({ title, sanskrit, translation, source, words, status: rowStatus });
      }
    };

    if (file && file.size > 0) {
      const fileName = file.name.toLowerCase();
      if (fileName.endsWith('.docx')) {
        const buf = Buffer.from(await file.arrayBuffer());
        const docx = extractDocxContent(buf);
        if (docx.tableRows.length > 1) {
          parseTableRows(docx.tableRows);
        } else if (docx.lines.some((l) => l.includes(',')) && /sanskrit|shloka|sloka|title/i.test(docx.lines[0] || '')) {
          parseTableRows(docx.lines.map(parseCsvRow));
        } else {
          parsedRecords.push(...parsePlainTxtRecords(docx.lines));
        }
      } else if (fileName.endsWith('.json')) {
        const json = JSON.parse(await file.text());
        if (Array.isArray(json)) {
          for (const item of json) {
            if (item && typeof item.sanskrit === 'string') {
              parsedRecords.push({
                title: String(item.title || item.sanskrit.slice(0, 36)),
                sanskrit: item.sanskrit,
                translation: item.translation ? String(item.translation) : '',
                source: item.source ? String(item.source) : 'Classical Text',
                words: Array.isArray(item.words) ? item.words.map(String) : undefined,
                status: String(item.status || '').toUpperCase() === 'DRAFT' ? 'DRAFT' : defaultStatus,
              });
            }
          }
        }
      } else if (fileName.endsWith('.csv')) {
        const text = await file.text();
        const rows = text
          .split(/\r?\n/)
          .map((l) => l.trim())
          .filter(Boolean)
          .map(parseCsvRow);
        parseTableRows(rows);
      } else {
        const text = await file.text();
        const rawLines = text.split(/\r?\n/);
        if (rawLines[0] && rawLines[0].includes(',') && /sanskrit|shloka|sloka|title/i.test(rawLines[0])) {
          parseTableRows(rawLines.map((l) => l.trim()).filter(Boolean).map(parseCsvRow));
        } else {
          parsedRecords.push(...parsePlainTxtRecords(rawLines));
        }
      }
    } else if (rawText.trim()) {
      const trimmed = rawText.trim();
      if (trimmed.startsWith('[')) {
        const json = JSON.parse(trimmed);
        if (Array.isArray(json)) {
          for (const item of json) {
            if (item?.sanskrit) parsedRecords.push(item);
          }
        }
      } else {
        const rawLines = trimmed.split(/\r?\n/);
        if (rawLines[0] && rawLines[0].includes(',') && /sanskrit|shloka|sloka|title/i.test(rawLines[0])) {
          parseTableRows(rawLines.map((l) => l.trim()).filter(Boolean).map(parseCsvRow));
        } else {
          parsedRecords.push(...parsePlainTxtRecords(rawLines));
        }
      }
    } else {
      return { error: 'Please upload a CSV, Word (.docx), TXT, or JSON file, or paste shlokas below.' };
    }

    let count = 0;
    for (const rec of parsedRecords) {
      const tokens = rec.words && rec.words.length > 0 ? rec.words : tokenizeSanskritShloka(rec.sanskrit);
      if (tokens.length < 2) {
        errors.push(`Skipped "${rec.title}": needs at least 2 Sanskrit words.`);
        continue;
      }
      await prisma.memorizerShloka.create({
        data: {
          title: rec.title,
          sanskrit: rec.sanskrit,
          translation: rec.translation || '',
          source: rec.source || 'Classical Text',
          wordsJson: JSON.stringify(tokens),
          status: rec.status || defaultStatus,
        },
      });
      count++;
    }

    revalidatePath('/admin/sanskrit-settings/memorizer');
    revalidatePath('/tools/shloka-memorizer');
    return {
      success: count > 0,
      count,
      errors: errors.length > 0 ? errors : undefined,
      error: count === 0 && errors.length > 0 ? errors[0] : undefined,
    };
  } catch (err: any) {
    console.error('Memorizer bulk import failed:', err);
    return { error: err.message || 'Bulk import failed' };
  }
}
