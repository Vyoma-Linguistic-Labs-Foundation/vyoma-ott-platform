import { inflateRawSync } from 'zlib';
import { XMLParser } from 'fast-xml-parser';

/**
 * Extracts readable lines/table rows from uploaded `.docx` (Word XML), `.csv`, `.txt`, or `.json` files.
 * Uses Node's built-in `zlib` + already-installed `fast-xml-parser` so no extra ZIP/Word dependency is required.
 */
export function parseCsvRow(line: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result.map((cell) => cell.replace(/^["']|["']$/g, '').trim());
}

/** Tokenizes a Sanskrit verse into clean ordered word blocks for the Memorizer Game. */
export function tokenizeSanskritShloka(sanskrit: string): string[] {
  return sanskrit
    .replace(/[।॥|,;]+/g, ' ')
    .split(/\s+/)
    .map((w) => w.trim())
    .filter(Boolean);
}

/** Extracts `word/document.xml` text from a `.docx` ZIP buffer via Central Directory lookup. */
function extractDocxXml(buf: Buffer): string {
  // Locate End of Central Directory (PK\x05\x06)
  let eocdOffset = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset === -1) {
    throw new Error('Invalid .docx archive (missing central directory).');
  }

  const totalEntries = buf.readUInt16LE(eocdOffset + 10);
  const cdOffset = buf.readUInt32LE(eocdOffset + 16);
  let pos = cdOffset;

  for (let idx = 0; idx < totalEntries && pos + 46 <= buf.length; idx++) {
    if (buf.readUInt32LE(pos) !== 0x02014b50) break;
    const method = buf.readUInt16LE(pos + 10);
    const compressedSize = buf.readUInt32LE(pos + 20);
    const fileNameLen = buf.readUInt16LE(pos + 28);
    const extraLen = buf.readUInt16LE(pos + 30);
    const commentLen = buf.readUInt16LE(pos + 32);
    const localHeaderOffset = buf.readUInt32LE(pos + 42);
    const fileName = buf.toString('utf8', pos + 46, pos + 46 + fileNameLen);
    pos += 46 + fileNameLen + extraLen + commentLen;

    if (fileName === 'word/document.xml') {
      const lfhNameLen = buf.readUInt16LE(localHeaderOffset + 26);
      const lfhExtraLen = buf.readUInt16LE(localHeaderOffset + 28);
      const dataStart = localHeaderOffset + 30 + lfhNameLen + lfhExtraLen;
      const compressed = buf.subarray(dataStart, dataStart + compressedSize);
      const raw = method === 8 ? inflateRawSync(compressed) : compressed;
      return raw.toString('utf8');
    }
  }

  throw new Error('Could not find word/document.xml inside uploaded .docx file.');
}

function collectTextRuns(node: unknown): string {
  if (node === null || node === undefined) return '';
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(collectTextRuns).join('');
  if (typeof node === 'object') {
    const obj = node as Record<string, unknown>;
    let out = '';
    for (const [k, v] of Object.entries(obj)) {
      if (k === ':@' || k.startsWith('@_')) continue;
      if (k === '#text') out += String(v);
      else if (k === 'w:tab') out += '\t';
      else if (k === 'w:br') out += '\n';
      else out += collectTextRuns(v);
    }
    return out;
  }
  return '';
}

export interface ParsedDocxContent {
  lines: string[];
  tableRows: string[][];
}

export function extractDocxContent(buf: Buffer): ParsedDocxContent {
  const xml = extractDocxXml(buf);
  const parser = new XMLParser({
    ignoreAttributes: false,
    preserveOrder: true,
    trimValues: false,
  });
  const parsed = parser.parse(xml);

  const lines: string[] = [];
  const tableRows: string[][] = [];

  function walk(node: unknown) {
    if (!node) return;
    if (Array.isArray(node)) {
      node.forEach(walk);
      return;
    }
    if (typeof node === 'object') {
      const obj = node as Record<string, unknown>;
      if ('w:tbl' in obj) {
        const tblNodes = Array.isArray(obj['w:tbl']) ? obj['w:tbl'] : [obj['w:tbl']];
        for (const tChild of tblNodes) {
          if (tChild && typeof tChild === 'object' && 'w:tr' in (tChild as Record<string, unknown>)) {
            const trVal = (tChild as Record<string, unknown>)['w:tr'];
            const cells: string[] = [];
            const cellList = Array.isArray(trVal) ? trVal : [trVal];
            for (const cNode of cellList) {
              if (cNode && typeof cNode === 'object' && 'w:tc' in (cNode as Record<string, unknown>)) {
                const cellText = collectTextRuns((cNode as Record<string, unknown>)['w:tc']).trim();
                cells.push(cellText);
              }
            }
            if (cells.some(Boolean)) {
              tableRows.push(cells);
            }
          }
        }
        return;
      }
      if ('w:p' in obj) {
        const line = collectTextRuns(obj['w:p']).trim();
        if (line) lines.push(line);
        return;
      }
      for (const [k, v] of Object.entries(obj)) {
        if (k === ':@' || k.startsWith('@_')) continue;
        walk(v);
      }
    }
  }

  walk(parsed);
  return { lines, tableRows };
}
