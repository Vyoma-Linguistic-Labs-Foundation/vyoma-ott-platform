/**
 * Course descriptions as they should be shown to people and validated in admin workflows.
 *
 * The WordPress import filled missing descriptions with placeholders ("Imported premium
 * module.", "Interactive Sanskrit learning course and module.", etc.), which then appeared on
 * cards, the home banner and course pages. Treat them as missing descriptions.
 */
const IMPORT_PLACEHOLDER_PATTERNS: RegExp[] = [
  /^\s*imported\s+premium\s+(module|product)\.?\s*$/i,
  /^\s*interactive\s+sanskrit\s+learning\s+course\s+and\s+module\.?\s*$/i,
  /^\s*wordpress\s+imported\s+module\s+description\s+placeholder\.?\s*$/i,
  /^\s*digital\s+educational\s+flipbook\s*\/\s*document\.?\s*$/i,
  /^\s*interactive\s+curriculum\s+viewer\.?\s*$/i,
];

export function isPlaceholderDescription(text: string | null | undefined): boolean {
  if (!text) return true;
  const trimmed = text.trim();
  if (!trimmed) return true;
  return IMPORT_PLACEHOLDER_PATTERNS.some((pattern) => pattern.test(trimmed));
}

export function realDescription(text: string | null | undefined): string {
  if (!text || isPlaceholderDescription(text)) return '';
  return text.trim();
}

export function decodeDescriptionEntities(text: string): string {
  return String(text || '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#0*39;|&apos;/gi, "'")
    .replace(/&lsquo;|&#8216;/gi, '‘')
    .replace(/&rsquo;|&#8217;/gi, '’')
    .replace(/&ldquo;|&#8220;/gi, '“')
    .replace(/&rdquo;|&#8221;/gi, '”')
    .replace(/&ndash;|&#8211;/gi, '–')
    .replace(/&mdash;|&#8212;/gi, '—')
    .replace(/&hellip;|&#8230;/gi, '…')
    .replace(/&#(\d+);/g, (_, n) => {
      const cp = Number(n);
      return Number.isFinite(cp) && cp > 0 ? String.fromCodePoint(cp) : '';
    })
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => {
      const cp = parseInt(hex, 16);
      return Number.isFinite(cp) && cp > 0 ? String.fromCodePoint(cp) : '';
    })
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>');
}

export function stripHtmlToText(text: string | null | undefined): string {
  if (!text) return '';
  return decodeDescriptionEntities(text.replace(/<[^>]*>?/gm, ' '))
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Formats full course/episode descriptions for watch pages: converts `<p>` / `<br>` / `<li>`
 * into readable paragraph breaks, strips stray HTML tags, and decodes entities (`&nbsp;`, `&rsquo;`, etc.)
 * while preserving the entire text without truncation.
 */
export function formatCourseDescription(text: string | null | undefined): string {
  const real = realDescription(text);
  if (!real) return '';
  const withBreaks = real
    .replace(/<\s*br\s*\/?>/gi, '\n')
    .replace(/<\/\s*(p|div|li|h[1-6]|tr)\s*>/gi, '\n\n')
    .replace(/<\s*li[^>]*>/gi, '• ')
    .replace(/<[^>]*>/g, '');
  return decodeDescriptionEntities(withBreaks)
    .split(/\r?\n/)
    .map((line) => line.replace(/[ \t]+/g, ' ').trim())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function validateProductDescription(
  text: string | null | undefined
): { valid: true; description: string } | { valid: false; error: string } {
  const cleaned = realDescription(text);
  if (!cleaned) {
    return {
      valid: false,
      error: 'A proper product description is required and cannot be blank or an import placeholder.',
    };
  }
  return { valid: true, description: cleaned };
}

export function getCardDescriptionSnippet(
  text: string | null | undefined,
  maxLength = 120
): string {
  const clean = stripHtmlToText(realDescription(text));
  if (!clean) return '';
  if (clean.length <= maxLength) return clean;
  return `${clean.slice(0, Math.max(0, maxLength - 1)).trimEnd()}…`;
}

export interface NormalizedBulkCourse {
  title: string;
  description: string;
  thumbnailUrl: string;
  category: string;
  contentType: string;
  accessLevel: string;
  price: number;
  priceUSD: number;
  videoUrl: string;
}

const UNTITLED_PLACEHOLDER = /^\s*untitled(\s+imported)?\s*$/i;

function pickBulkField(row: Record<string, unknown>, keys: string[]): string {
  const lowerMap = new Map<string, unknown>();
  for (const [k, v] of Object.entries(row)) {
    lowerMap.set(k.trim().toLowerCase().replace(/[\s-]+/g, '_'), v);
  }
  for (const key of keys) {
    const val = lowerMap.get(key);
    if (val !== undefined && val !== null) {
      const str = String(val).trim();
      if (str) return str;
    }
  }
  return '';
}

export function validateBulkCourseRows(
  rawRows: Record<string, unknown>[],
  resolveContentType?: (input: {
    contentType?: string | null;
    category?: string | null;
    title?: string | null;
    episodeUrls?: (string | null | undefined)[];
  }) => string
): { valid: true; rows: NormalizedBulkCourse[] } | { valid: false; error: string; errors: string[] } {
  if (!Array.isArray(rawRows) || rawRows.length === 0) {
    return {
      valid: false,
      error: 'No course rows were found in the uploaded file.',
      errors: ['No course rows were found in the uploaded file.'],
    };
  }

  const normalizedRows: NormalizedBulkCourse[] = [];
  const errors: string[] = [];

  rawRows.forEach((rawRow, idx) => {
    const rowNumber = idx + 2;
    if (!rawRow || typeof rawRow !== 'object') return;

    const allEmpty = Object.values(rawRow).every((v) => !String(v ?? '').trim());
    if (allEmpty) return;

    const title = stripHtmlToText(
      pickBulkField(rawRow, ['title', 'name', 'product_name', 'post_title', 'course_title', 'course'])
    );
    const rawDesc = stripHtmlToText(
      pickBulkField(rawRow, [
        'description',
        'desc',
        'short_description',
        'post_content',
        'post_excerpt',
        'excerpt',
        'content',
        'summary',
      ])
    );
    const category =
      stripHtmlToText(pickBulkField(rawRow, ['category', 'categories', 'genre', 'taxonomy'])) || 'Uncategorized';
    const rawContentType = pickBulkField(rawRow, ['contenttype', 'content_type', 'type']);
    const accessLevel = pickBulkField(rawRow, ['accesslevel', 'access_level', 'tier', 'plan']) || 'FREE';
    const thumbnailUrl = pickBulkField(rawRow, ['thumbnailurl', 'thumbnail_url', 'thumbnail', 'image', 'image_url', 'poster']);
    const videoUrl = pickBulkField(rawRow, ['videourl', 'video_url', 'media_url', 'url', 'stream_url']);
    const price = parseFloat(pickBulkField(rawRow, ['price', 'price_inr', 'inr']) || '0') || 0;
    const priceUSD = parseFloat(pickBulkField(rawRow, ['priceusd', 'price_usd', 'usd']) || '0') || 0;

    if (!title || UNTITLED_PLACEHOLDER.test(title)) {
      errors.push(`Row ${rowNumber}: missing valid "title" (placeholder titles like "Untitled Imported" are not allowed).`);
      return;
    }

    const descCheck = validateProductDescription(rawDesc);
    if (!descCheck.valid) {
      errors.push(`Row ${rowNumber} ("${title}"): missing valid "description".`);
      return;
    }

    const contentType = resolveContentType
      ? resolveContentType({
          contentType: rawContentType || undefined,
          category,
          title,
          episodeUrls: videoUrl ? [videoUrl] : [],
        })
      : (rawContentType || 'VIDEO').toUpperCase();

    normalizedRows.push({
      title,
      description: descCheck.description,
      thumbnailUrl,
      category,
      contentType,
      accessLevel,
      price,
      priceUSD,
      videoUrl,
    });
  });

  if (errors.length > 0) {
    const preview = errors.slice(0, 5).join(' ');
    const extra = errors.length > 5 ? ` (+${errors.length - 5} more)` : '';
    return {
      valid: false,
      error: `Import rejected — every product must have a real title and description. ${preview}${extra}`,
      errors,
    };
  }

  if (normalizedRows.length === 0) {
    return {
      valid: false,
      error: 'No non-empty course rows were found in the uploaded file.',
      errors: ['No non-empty course rows were found in the uploaded file.'],
    };
  }

  return { valid: true, rows: normalizedRows };
}
