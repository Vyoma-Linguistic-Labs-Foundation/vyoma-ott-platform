/**
 * Multilingual Search, Cross-Script Indic Transliteration, Relevance Scoring & Filter Engine
 *
 * Supports Sanskrit (Devanagari & IAST), English, Kannada, Tamil, Telugu, Hindi,
 * Malayalam, Marathi, Bengali, Gujarati, and Romanized phonetic queries with zero
 * mandatory external dependencies.
 */

export interface SearchLanguageOption {
  code: string;
  label: string;
  nativeLabel: string;
  samplePlaceholder: string;
  keywords: string[];
  unicodeRange?: RegExp;
}

export const SEARCH_LANGUAGES: SearchLanguageOption[] = [
  {
    code: 'All',
    label: 'All Languages',
    nativeLabel: '🌐 All Languages',
    samplePlaceholder: 'Search in Sanskrit (संस्कृतम्), English, ಕನ್ನಡ, தமிழ், తెలుగు, हिन्दी...',
    keywords: [],
  },
  {
    code: 'SANSKRIT',
    label: 'Sanskrit',
    nativeLabel: 'संस्कृतम् (Sanskrit)',
    samplePlaceholder: 'उदा. रामायणम्, भगवद्गीता, अमरकोशः, सुभाषितम्...',
    keywords: [
      'sanskrit', 'samskritam', 'samskrita', 'devanagari', 'sloka', 'shloka',
      'stotra', 'veda', 'upanishad', 'purana', 'panini', 'amarakosha', 'ramayana',
      'gita', 'subhashita', 'sanskritam',
    ],
    unicodeRange: /[\u0900-\u097F]/,
  },
  {
    code: 'ENGLISH',
    label: 'English',
    nativeLabel: 'English',
    samplePlaceholder: 'e.g. Ramayana, Gita, E-books, Grammar, Kids...',
    keywords: ['english', 'upanyasa', 'discourse', 'story', 'stories', 'course', 'ebook', 'e-book', 'video', 'podcast', 'game'],
  },
  {
    code: 'KANNADA',
    label: 'Kannada',
    nativeLabel: 'ಕನ್ನಡ (Kannada)',
    samplePlaceholder: 'ಉದಾ. ರಾಮಾಯಣ, ಭಗವದ್ಗೀತೆ, ಪುಸ್ತಕ, ಕಥೆ...',
    keywords: ['kannada', 'karnataka'],
    unicodeRange: /[\u0C80-\u0CFF]/,
  },
  {
    code: 'TAMIL',
    label: 'Tamil',
    nativeLabel: 'தமிழ் (Tamil)',
    samplePlaceholder: 'எ.கா. ராமாயணம், பகவத் கீதை, புத்தகம், கதை...',
    keywords: ['tamil', 'tamilnadu'],
    unicodeRange: /[\u0B80-\u0BFF]/,
  },
  {
    code: 'TELUGU',
    label: 'Telugu',
    nativeLabel: 'తెలుగు (Telugu)',
    samplePlaceholder: 'ఉదా. రామాయణం, భగవద్గీత, పుస్తకం, కథ...',
    keywords: ['telugu', 'andhra', 'telangana'],
    unicodeRange: /[\u0C00-\u0C7F]/,
  },
  {
    code: 'HINDI',
    label: 'Hindi',
    nativeLabel: 'हिन्दी (Hindi)',
    samplePlaceholder: 'उदा. रामायण, गीता, कहानी, पुस्तक, भक्ति...',
    keywords: ['hindi', 'manasa', 'ramacharit'],
    unicodeRange: /[\u0900-\u097F]/,
  },
  {
    code: 'MALAYALAM',
    label: 'Malayalam',
    nativeLabel: 'മലയാളം (Malayalam)',
    samplePlaceholder: 'ഉദാ. രാമായണം, ഭഗവദ്ഗീത, നാരായണീയം...',
    keywords: ['malayalam', 'kerala', 'narayaneeyam'],
    unicodeRange: /[\u0D00-\u0D7F]/,
  },
  {
    code: 'MARATHI',
    label: 'Marathi',
    nativeLabel: 'मराठी (Marathi)',
    samplePlaceholder: 'उदा. रामायण, गीता, अभंग, कथा...',
    keywords: ['marathi', 'maharashtra'],
    unicodeRange: /[\u0900-\u097F]/,
  },
  {
    code: 'BENGALI',
    label: 'Bengali',
    nativeLabel: 'বাংলা (Bengali)',
    samplePlaceholder: 'যেমন রামায়ণ, গীতা, গল্প, বই...',
    keywords: ['bengali', 'bangla', 'bengal'],
    unicodeRange: /[\u0980-\u09FF]/,
  },
  {
    code: 'GUJARATI',
    label: 'Gujarati',
    nativeLabel: 'ગુજરાતી (Gujarati)',
    samplePlaceholder: 'દા.ત. રામાયણ, ગીતા, વાર્તા, પુસ્તક...',
    keywords: ['gujarati', 'gujarat'],
    unicodeRange: /[\u0A80-\u0AFF]/,
  },
];

export interface SearchFilterSpec {
  contentTypes: string[];
  categoryTerms: string[];
}

export function decodeHtmlEntities(value: string | null | undefined): string {
  if (!value) return '';
  return value
    .replace(/&amp;/g, '&')
    .replace(/&#038;/g, '&')
    .replace(/&nbsp;/g, ' ')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .trim();
}

export function splitCategoryList(categoryString: string | null | undefined): string[] {
  const clean = decodeHtmlEntities(categoryString);
  if (!clean) return [];
  const seen = new Map<string, string>();
  for (const part of clean.split(',')) {
    const trimmed = part.replace(/📖|🌟|🎙️|📽️|🎮|👶|🌸/g, '').trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (!seen.has(key)) {
      seen.set(key, trimmed);
    }
  }
  return Array.from(seen.values());
}

const FORMAT_ONLY_CATEGORIES = new Set([
  'e-books',
  'e-book',
  'ebook',
  'ebooks',
  'audiobooks',
  'audiobook',
  'audio',
  'video',
  'videos',
  'podcast',
  'podcasts',
]);

/**
 * Maps cluttered WordPress import slugs and spelling variants to clean topic labels,
 * returning null for standalone media formats (handled separately by Content Type).
 */
export function canonicalizeTopicCategory(rawCategory: string | null | undefined): string | null {
  const cleaned = decodeHtmlEntities(rawCategory).replace(/📖|🌟|🎙️|📽️|🎮|👶|🌸/g, '').trim();
  if (!cleaned) return null;
  const lower = cleaned.toLowerCase();

  if (FORMAT_ONLY_CATEGORIES.has(lower)) return null;
  if (lower.startsWith('ramayana-') || lower === 'ramayana') return 'Ramayana';
  if (lower === 'shastra studies' || lower === 'shaastra studies') return 'Shaastra Studies';
  if (lower === 'game-based learning' || lower === 'games & activities' || lower === 'games') {
    return 'Games & Activities';
  }
  return cleaned;
}

export interface TopicCategorySummary {
  name: string;
  count: number;
}

/**
 * Extracts clean, deduplicated topic categories and their course counts sorted by popularity.
 */
export function extractTopicCategoriesWithCounts(
  items: Array<{ category?: string | null }>
): TopicCategorySummary[] {
  const counts = new Map<string, { name: string; count: number }>();

  for (const item of items) {
    const itemTopics = new Set<string>();
    for (const raw of splitCategoryList(item.category)) {
      const canonical = canonicalizeTopicCategory(raw);
      if (canonical) itemTopics.add(canonical);
    }
    for (const topic of itemTopics) {
      const key = topic.toLowerCase();
      const existing = counts.get(key);
      if (existing) {
        existing.count += 1;
      } else {
        counts.set(key, { name: topic, count: 1 });
      }
    }
  }

  return Array.from(counts.values()).sort(
    (a, b) => b.count - a.count || a.name.localeCompare(b.name)
  );
}

/**
 * Checks whether a course's raw category string belongs to a selected canonical topic category.
 */
export function matchesTopicCategory(
  rawCategoryString: string | null | undefined,
  selectedCategory: string
): boolean {
  if (!selectedCategory || selectedCategory === 'All') return true;
  const selectedLower = selectedCategory.toLowerCase();
  const canonicalSelected = (canonicalizeTopicCategory(selectedCategory) || selectedCategory).toLowerCase();

  const rawTokens = splitCategoryList(rawCategoryString);
  for (const token of rawTokens) {
    if (token.toLowerCase() === selectedLower) return true;
    const canonicalToken = canonicalizeTopicCategory(token);
    if (canonicalToken && canonicalToken.toLowerCase() === canonicalSelected) return true;
  }
  return false;
}

/**
 * Resolves UI category/format pills ('Ebooks', 'Courses', 'Audios', 'Videos', 'Podcasts', 'Games',
 * or any topic category) to matching DB `contentType` values and `category` substrings.
 */
export function resolveSearchFilterSpec(filterCategory: string | null | undefined): SearchFilterSpec | null {
  const raw = decodeHtmlEntities(filterCategory).replace(/📖|🌟|🎙️|📽️|🎮|👶|🌸/g, '').trim();
  if (!raw || raw.toLowerCase() === 'all') return null;

  const lower = raw.toLowerCase();
  if (lower === 'ebooks' || lower === 'ebook' || lower === 'e-books' || lower === 'e-book') {
    return {
      contentTypes: ['EBOOK'],
      categoryTerms: ['E-books', 'E-book', 'Ebook', 'Ramayana-E-book'],
    };
  }
  if (lower === 'audios' || lower === 'audio' || lower === 'audiobooks' || lower === 'audiobook') {
    return {
      contentTypes: ['AUDIOBOOK', 'PODCAST'],
      categoryTerms: ['Audiobooks', 'Audiobook', 'Podcast'],
    };
  }
  if (lower === 'podcasts' || lower === 'podcast') {
    return {
      contentTypes: ['PODCAST'],
      categoryTerms: ['Podcast', 'Audiobooks'],
    };
  }
  if (lower === 'videos' || lower === 'video') {
    return {
      contentTypes: ['VIDEO'],
      categoryTerms: ['Video', 'Ramayana-Video', 'Ramayana-Sanskrit-Video', 'Ramayana-English-Upanyasa-Video'],
    };
  }
  if (lower === 'games' || lower === 'game' || lower === 'games & activities') {
    return {
      contentTypes: ['GAME'],
      categoryTerms: ['Games & Activities', 'Game-based Learning', 'Games'],
    };
  }
  if (lower === 'ramayana') {
    return {
      contentTypes: [],
      categoryTerms: ['Ramayana', 'Ramayana-English-Upanyasa-Video', 'Ramayana-E-book', 'Ramayana-Video', 'Ramayana-Sanskrit-Video'],
    };
  }
  if (lower === 'shaastra studies' || lower === 'shastra studies') {
    return {
      contentTypes: [],
      categoryTerms: ['Shaastra Studies', 'Shastra Studies'],
    };
  }
  if (lower === 'courses' || lower === 'course' || lower === 'programs' || lower === 'program') {
    return {
      contentTypes: ['VIDEO', 'PROGRAM'],
      categoryTerms: ['Learning Program', 'Language Learning', 'Grammar Simplified', 'Shaastra Studies'],
    };
  }

  return {
    contentTypes: [],
    categoryTerms: [raw, raw.replace(/&/g, '&amp;')],
  };
}

// ---------------------------------------------------------------------------
// Brahmic / Indic Script -> Phonetic Latin Transliterator (No Dependencies)
// ---------------------------------------------------------------------------

const INDIC_SCRIPTS = [
  { base: 0x0900 }, // Devanagari (Sanskrit, Hindi, Marathi)
  { base: 0x0980 }, // Bengali
  { base: 0x0a80 }, // Gujarati
  { base: 0x0b80 }, // Tamil
  { base: 0x0c00 }, // Telugu
  { base: 0x0c80 }, // Kannada
  { base: 0x0d00 }, // Malayalam
];

const INDEP_VOWELS: Record<number, string> = {
  0x05: 'a', 0x06: 'a', 0x07: 'i', 0x08: 'i', 0x09: 'u', 0x0a: 'u',
  0x0b: 'ri', 0x0c: 'li', 0x0d: 'e', 0x0e: 'e', 0x0f: 'e', 0x10: 'ai',
  0x11: 'o', 0x12: 'o', 0x13: 'o', 0x14: 'au',
};

const MATRA_VOWELS: Record<number, string> = {
  0x3e: 'a', 0x3f: 'i', 0x40: 'i', 0x41: 'u', 0x42: 'u',
  0x43: 'ri', 0x44: 'ri', 0x45: 'e', 0x46: 'e', 0x47: 'e', 0x48: 'ai',
  0x49: 'o', 0x4a: 'o', 0x4b: 'o', 0x4c: 'au',
};

const CONSONANTS: Record<number, string> = {
  0x15: 'k', 0x16: 'kh', 0x17: 'g', 0x18: 'gh', 0x19: 'ng',
  0x1a: 'ch', 0x1b: 'chh', 0x1c: 'j', 0x1d: 'jh', 0x1e: 'ny',
  0x1f: 't', 0x20: 'th', 0x21: 'd', 0x22: 'dh', 0x23: 'n',
  0x24: 't', 0x25: 'th', 0x26: 'd', 0x27: 'dh', 0x28: 'n', 0x29: 'n',
  0x2a: 'p', 0x2b: 'ph', 0x2c: 'b', 0x2d: 'bh', 0x2e: 'm',
  0x2f: 'y', 0x30: 'r', 0x31: 'r', 0x32: 'l', 0x33: 'l', 0x34: 'l',
  0x35: 'v', 0x36: 'sh', 0x37: 'sh', 0x38: 's', 0x39: 'h',
};

const SPECIAL_OFFSET_MAP: Record<number, string> = {
  0x01: 'n',
  0x02: 'm',
  0x03: 'h',
  0x3d: 'a',
  0x50: 'om',
};

function findIndicOffset(code: number): { base: number; offset: number } | null {
  for (const s of INDIC_SCRIPTS) {
    if (code >= s.base && code <= s.base + 0x7f) {
      return { base: s.base, offset: code - s.base };
    }
  }
  return null;
}

export function transliterateIndicToLatin(input: string): string {
  if (!input) return '';
  let out = '';
  for (let i = 0; i < input.length; i++) {
    const code = input.charCodeAt(i);
    const info = findIndicOffset(code);
    if (!info) {
      out += input[i];
      continue;
    }

    const { offset } = info;
    if (offset in INDEP_VOWELS) {
      out += INDEP_VOWELS[offset];
      continue;
    }
    if (offset in SPECIAL_OFFSET_MAP) {
      out += SPECIAL_OFFSET_MAP[offset];
      continue;
    }
    if (offset >= 0x66 && offset <= 0x6f) {
      out += String(offset - 0x66);
      continue;
    }
    if (offset === 0x3c) continue;

    if (offset in CONSONANTS) {
      let cons = CONSONANTS[offset];
      let lookAheadIdx = i + 1;
      let lookAheadInfo = lookAheadIdx < input.length ? findIndicOffset(input.charCodeAt(lookAheadIdx)) : null;

      if (lookAheadInfo && lookAheadInfo.offset === 0x3c) {
        if (offset === 0x1c) cons = 'z';
        else if (offset === 0x2b) cons = 'f';
        lookAheadIdx++;
        lookAheadInfo = lookAheadIdx < input.length ? findIndicOffset(input.charCodeAt(lookAheadIdx)) : null;
        i++;
      }

      if (lookAheadInfo && lookAheadInfo.offset === 0x4d) {
        out += cons;
        i = lookAheadIdx;
      } else if (lookAheadInfo && lookAheadInfo.offset in MATRA_VOWELS) {
        out += cons + MATRA_VOWELS[lookAheadInfo.offset];
        i = lookAheadIdx;
      } else {
        out += cons + 'a';
      }
      continue;
    }
    if (offset in MATRA_VOWELS) {
      out += MATRA_VOWELS[offset];
    }
  }
  return out;
}

export function canonicalizePhoneticLatin(input: string): string {
  if (!input) return '';
  return transliterateIndicToLatin(decodeHtmlEntities(input))
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/sh/g, 's')
    .replace(/chh?/g, 'c')
    .replace(/ph/g, 'f')
    .replace(/bh/g, 'b')
    .replace(/gh/g, 'g')
    .replace(/dh/g, 'd')
    .replace(/th/g, 't')
    .replace(/kh/g, 'k')
    .replace(/jh/g, 'j')
    .replace(/ny|ng/g, 'n')
    .replace(/w/g, 'v')
    .replace(/ee/g, 'i')
    .replace(/oo/g, 'u')
    .replace(/aa/g, 'a')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const SANSKRIT_COMPOUND_PREFIXES = [
  'srimad',
  'sriman',
  'shrimad',
  'shriman',
  'sri',
  'shri',
  'maha',
  'bhagavad',
  'bhagavat',
  'valmiki',
  'sanskrit',
  'samskrita',
  'bala',
  'sundara',
  'aranya',
  'ayodhya',
  'kishkindha',
  'yuddha',
  'uttara',
];

const PHONETIC_COMPOUND_PREFIXES = SANSKRIT_COMPOUND_PREFIXES.map(canonicalizePhoneticLatin);

const STOPWORDS = new Set([
  'in', 'on', 'of', 'the', 'for', 'and', 'with', 'a', 'an', 'to', 'by', 'or', 'at', 'from', 'is', 'are',
]);

/**
 * Splits a text into tokens AND injects de-compounded Sanskrit sub-tokens
 * (e.g. `Srimadbhagavadgita` -> `['srimadbhagavadgita', 'bhagavadgita', 'gita']`)
 * without polluting unrelated English words like `'digital'`.
 */
function extractSearchTokens(text: string): { rawTokens: string[]; phoneticTokens: string[] } {
  const decoded = decodeHtmlEntities(text).toLowerCase();
  const rawTokens = decoded
    .split(/[^a-z0-9\u0900-\u0D7F]+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 2);

  const phoneticStr = canonicalizePhoneticLatin(decoded);
  const basePhonetic = phoneticStr
    .split(/\s+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 2);

  const phoneticSet = new Set<string>(basePhonetic);
  for (const tok of basePhonetic) {
    let rem = tok;
    // Iteratively peel well-known Sanskrit compound honorific/epic prefixes
    for (let pass = 0; pass < 3; pass++) {
      let stripped = false;
      for (const prefix of PHONETIC_COMPOUND_PREFIXES) {
        if (rem.length > prefix.length + 2 && rem.startsWith(prefix)) {
          phoneticSet.add(prefix);
          rem = rem.slice(prefix.length);
          phoneticSet.add(rem);
          stripped = true;
          break;
        }
      }
      if (!stripped) break;
    }
  }

  return { rawTokens, phoneticTokens: Array.from(phoneticSet) };
}

/**
 * Cross-lingual concept dictionary mapping terms across Sanskrit, English, Kannada,
 * Tamil, Telugu, Hindi, Malayalam, Marathi, Bengali, and Gujarati to canonical
 * English + Sanskrit catalog keywords.
 */
const MULTILINGUAL_CONCEPT_GROUPS: string[][] = [
  ['ramayana', 'रामायण', 'रामायणम्', 'ರಾಮಾಯಣ', 'ராமாயணம்', 'రామాయణం', 'രാമായണം', 'রামায়ণ', 'રામાયણ', 'valmiki', 'balakanda', 'sundarakanda', 'ayodhyakanda', 'aranyakanda', 'kishkindha', 'yuddhakanda'],
  ['mahabharata', 'महाभारत', 'महाभारतम्', 'ಮಹಾಭಾರತ', 'மகாபாரதம்', 'మహాభారతం', 'മഹാഭാരതം', 'মহাভারত', 'મહાભારત'],
  ['gita', 'geeta', 'bhagavadgita', 'bhagavad', 'bhagavat', 'गीता', 'भगवद्गीता', 'ಗೀತೆ', 'ಭಗವದ್ಗೀತೆ', 'கீதை', 'பகவத்', 'గీత', 'భగవద్గీత', 'ഗീത', 'ഭഗവദ്ഗീത', 'গীতা', 'ગીતા'],
  ['ebook', 'ebooks', 'e-book', 'book', 'books', 'पुस्तक', 'पुस्तकम्', 'ग्रन्थ', 'ಪುಸ್ತಕ', 'புத்தகம்', 'நூல்', 'పుస్తకం', 'പുസ്തകം', 'বই', 'પુસ્તક'],
  ['audiobook', 'audiobooks', 'audio', 'podcast', 'podcasts', 'श्रवण', 'ध्वनि', 'ಆಡಿಯೋ', 'ಶ್ರವಣ', 'ஒலி', 'ఆడియో', 'ശ്രവണം', 'অডিও', 'ઓડિયો'],
  ['video', 'videos', 'lecture', 'discourse', 'upanyasa', 'दृश्य', 'प्रवचन', 'ವೀಡಿಯೋ', 'ಉಪನ್ಯಾಸ', 'காணொளி', 'వీడియో', 'വീഡിയോ', 'ভিডিও', 'વિડિઓ'],
  ['story', 'stories', 'katha', 'कथा', 'कहानी', 'ಕಥೆ', 'கதை', 'కథ', 'കഥ', 'গল্প', 'વાર્તા'],
  ['kids', 'children', 'child', 'bala', 'बाल', 'बच्चे', 'शिशु', 'ಮಕ್ಕಳು', 'ಬಾಲ', 'குழந்தை', 'பிள்ளை', 'పిల్లలు', 'കുട്ടികൾ', 'শিশু', 'બાળકો'],
  ['grammar', 'vyakarana', 'panini', 'ashtadhyayi', 'siddhanta', 'laghu', 'व्याकरण', 'पाणिनि', 'ವ್ಯಾಕರಣ', 'இலக்கணம்', 'వ్యాకరణం', 'വ്യാകരണം', 'ব্যাকরণ', 'વ્યાકરણ'],
  ['game', 'games', 'quiz', 'crossword', 'puzzle', 'क्रीडा', 'खेल', 'ಆಟ', 'விளையாட்டு', 'ఆట', 'കളി', 'খেলা', 'રમત'],
  ['stotra', 'chant', 'chants', 'mantra', 'devotional', 'bhakti', 'bhava', 'स्तोत्र', 'मंत्र', 'भक्ति', 'ಸ್ತೋತ್ರ', 'ಭಕ್ತಿ', 'ஸ்தோத்திரம்', 'பக்தி', 'స్తోత్రం', 'భక్తి', 'സ്തോത്രം', 'ഭക്തി', 'স্তোত্র', 'સ્તોત્ર'],
  ['subhashita', 'shloka', 'sloka', 'verse', 'poem', 'kavya', 'सुभाषित', 'श्लोक', 'काव्य', 'ಸುಭಾಷಿತ', 'ಶ್ಲೋಕ', 'சுலோகம்', 'சுபாஷிதம்', 'శ్లోకం', 'సుభాషితం', 'സുഭാഷിതം', 'শ্লোক', 'શ્લોક'],
  ['vedanta', 'upanishad', 'philosophy', 'dharma', 'veda', 'वेदान्त', 'उपनिषद्', 'धर्म', 'वेद', 'ವೇದಾந்த', 'ಉಪನಿಷತ್', 'ಧರ್ಮ', 'வேதாந்தம்', 'உபநிடதம்', 'தர்மம்', 'వేదాంతం', 'ఉపనిషత్తు', 'ధర్మం', 'വേദാന്തം', 'বেদান্ত', 'વેદાંત'],
  ['purana', 'epics', 'bhagavatam', 'vishnu', 'shiva', 'narayaneeyam', 'lalita', 'hanuman', 'पुराण', 'भागवत', 'शिव', 'विष्णु', 'नारायणीयम्', 'ಪುರಾಣ', 'ಭಾಗವತ', 'ಶಿವ', 'ವಿಷ್ಣು', 'புராணம்', 'பாகவதம்', 'சிவன்', 'விஷ்ணு', 'పురాణం', 'భాగవతం', 'శివ', 'విష్ణు', 'പുരാണം', 'পুরাণ', 'પુરાણ'],
  ['amarakosha', 'vocabulary', 'kosha', 'dictionary', 'word', 'words', 'अमरकोश', 'शब्द', 'कोश', 'ಅಮರಕೋಶ', 'ಪದ', 'அமரகோசம்', 'சொல்', 'అమరకోశం', 'పదం'],
  ['sanskrit', 'samskritam', 'language', 'spoken', 'संस्कृत', 'संस्कृतम्', 'भाषा', 'ಸಂಸ್ಕೃತ', 'ಭಾಷೆ', 'சமஸ்கிருதம்', 'மொழி', 'సంస్కృతం', 'భాష', 'സംസ്കൃതം', 'সংস্কৃত', 'સંસ્કૃત'],
];

const TOKEN_TO_SYNONYMS = (() => {
  const map = new Map<string, string[]>();
  for (const group of MULTILINGUAL_CONCEPT_GROUPS) {
    const normalizedGroup = new Set<string>();
    for (const rawTerm of group) {
      normalizedGroup.add(rawTerm.toLowerCase());
      const canon = canonicalizePhoneticLatin(rawTerm);
      if (canon) normalizedGroup.add(canon);
    }
    const variants = Array.from(normalizedGroup);
    for (const term of variants) {
      const existing = map.get(term) || [];
      map.set(term, Array.from(new Set([...existing, ...variants])));
    }
  }
  return map;
})();

function stripIndicEndings(phoneticWord: string): string {
  return phoneticWord
    .replace(/(am|um|an|ai|amu|avu|galu|kal)$/i, '')
    .trim();
}

function damerauLevenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (Math.abs(m - n) > 2) return 99;
  const dp: number[][] = Array.from({ length: m + 1 }, () => Array(n + 1).fill(0));
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let val = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        val = Math.min(val, dp[i - 2][j - 2] + cost);
      }
      dp[i][j] = val;
    }
  }
  return dp[m][n];
}

export interface QueryWordGroup {
  rawWord: string;
  exactTerms: string[];
  phoneticTerms: string[];
}

export function buildExpandedQueryPlan(query: string, extraTerms: string[] = []): {
  rawQuery: string;
  groups: QueryWordGroup[];
  detectedLanguageCode: string | null;
} {
  const rawQuery = decodeHtmlEntities(query).trim();
  if (!rawQuery) {
    return { rawQuery: '', groups: [], detectedLanguageCode: null };
  }

  let detectedLanguageCode: string | null = null;
  for (const lang of SEARCH_LANGUAGES) {
    if (lang.unicodeRange && lang.unicodeRange.test(rawQuery)) {
      detectedLanguageCode = lang.code;
      break;
    }
  }

  const tokens = rawQuery
    .toLowerCase()
    .split(/[\s,;:|/\\+()\-]+/)
    .map((w) => w.trim())
    .filter((w) => w.length >= 2);

  // Drop noise stopwords only if meaningful terms remain
  const nonStop = tokens.filter((t) => !STOPWORDS.has(t));
  const activeTokens = nonStop.length > 0 ? nonStop : tokens;

  const groups: QueryWordGroup[] = activeTokens.map((word) => {
    const exactSet = new Set<string>([word]);
    const phoneticSet = new Set<string>();

    const pWord = canonicalizePhoneticLatin(word);
    if (pWord.length >= 2) {
      phoneticSet.add(pWord);
      const stem = stripIndicEndings(pWord);
      if (stem.length >= 3) {
        phoneticSet.add(stem);
      }
      for (const candidate of [word, pWord, stem]) {
        const syn = candidate ? TOKEN_TO_SYNONYMS.get(candidate) : undefined;
        if (syn) {
          for (const s of syn) {
            exactSet.add(s);
            const sp = canonicalizePhoneticLatin(s);
            if (sp.length >= 2) phoneticSet.add(sp);
          }
        }
      }
    }

    return {
      rawWord: word,
      exactTerms: Array.from(exactSet).filter((t) => t.length >= 2),
      phoneticTerms: Array.from(phoneticSet).filter((t) => t.length >= 2),
    };
  });

  // Incorporate optional external (e.g. Gemini) cross-lingual keywords into a supplementary OR boost on the first group if needed
  if (extraTerms.length > 0 && groups.length > 0) {
    for (const extra of extraTerms) {
      const cleanExtra = extra.trim().toLowerCase();
      if (cleanExtra.length >= 2) {
        groups[0].exactTerms.push(cleanExtra);
        const pe = canonicalizePhoneticLatin(cleanExtra);
        if (pe.length >= 2) groups[0].phoneticTerms.push(pe);
      }
    }
  }

  return { rawQuery, groups, detectedLanguageCode };
}

/**
 * Checks whether a single token set matches a QueryWordGroup accurately without
 * spurious mid-word English false positives (e.g. 'gita' must NOT match 'digital').
 * Returns match quality: 3 = exact token match, 2 = word prefix / compound match, 1 = typo fuzzy match, 0 = no match.
 */
function scoreGroupAgainstTokens(
  group: QueryWordGroup,
  targetRawTokens: string[],
  targetPhoneticTokens: string[],
  allowFuzzy: boolean
): number {
  let best = 0;

  // 1. Direct raw token match
  for (const term of group.exactTerms) {
    for (const rt of targetRawTokens) {
      if (rt === term) return 3;
      if (rt.startsWith(term) && term.length >= 2) {
        best = Math.max(best, rt.length <= term.length + 4 ? 2 : 1);
      } else if (term.length >= 5 && rt.includes(term)) {
        best = Math.max(best, 2);
      }
    }
  }

  // 2. Phonetic token match (respecting Sanskrit compound splits & word boundaries)
  for (const pTerm of group.phoneticTerms) {
    for (const pt of targetPhoneticTokens) {
      if (pt === pTerm) {
        best = Math.max(best, 3);
        continue;
      }
      // Word starts with phonetic query (e.g. 'ramayan' -> 'ramayana', 'rama' -> 'ramacharit', 'vyakaran' -> 'vyakarana')
      if (pt.startsWith(pTerm) && pTerm.length >= 2) {
        best = Math.max(best, pTerm.length >= 3 || pt.length <= pTerm.length + 4 ? 2 : 1);
        continue;
      }
      // Long Sanskrit compound match (e.g. 'bhagavadgita' inside 'srimadbhagavadgita' already split, or len >= 6)
      if (pTerm.length >= 6 && pt.includes(pTerm)) {
        best = Math.max(best, 2);
        continue;
      }
      // Reverse stem (query is longer inflected form e.g. 'ramayanam' vs 'ramayana')
      if (pTerm.startsWith(pt) && pt.length >= 4) {
        best = Math.max(best, 2);
        continue;
      }
      // Fuzzy typo tolerance for words >= 5 chars (e.g. 'bhagvad', 'ramyana', 'sanskirt', 'amarkosa')
      if (allowFuzzy && pTerm.length >= 5 && Math.abs(pt.length - pTerm.length) <= (pTerm.length >= 9 ? 2 : 1)) {
        const dist = damerauLevenshtein(pTerm, pt);
        const maxDist = pTerm.length >= 9 ? 2 : 1;
        if (dist <= maxDist) {
          best = Math.max(best, 1);
        }
      }
    }
  }

  return best;
}

export interface DocumentScoreInput {
  title?: string | null;
  category?: string | null;
  contentType?: string | null;
  seoKeywords?: string | null;
  description?: string | null;
  secondaryTitle?: string | null; // e.g. episode's parent course title
}

export interface DocumentScoreResult {
  score: number;
  matchedGroupCount: number;
  totalGroups: number;
  isStrictAllGroups: boolean;
}

/**
 * Precision scorer: ranks exact title matches > title word/compound matches > category/keywords > description > fuzzy typo.
 * Multi-word queries require ALL meaningful word groups to match (`isStrictAllGroups: true`).
 */
export function scoreMultilingualDocument(
  doc: DocumentScoreInput,
  query: string,
  extraTerms: string[] = []
): DocumentScoreResult {
  const { rawQuery, groups } = buildExpandedQueryPlan(query, extraTerms);
  if (!rawQuery || groups.length === 0) {
    return { score: 1, matchedGroupCount: 0, totalGroups: 0, isStrictAllGroups: true };
  }

  const titleClean = decodeHtmlEntities(doc.title).toLowerCase();
  const catClean = decodeHtmlEntities(doc.category).toLowerCase();
  const typeClean = decodeHtmlEntities(doc.contentType).toLowerCase();
  const seoClean = decodeHtmlEntities(doc.seoKeywords).toLowerCase();
  const descClean = decodeHtmlEntities(doc.description).toLowerCase();
  const secondaryClean = decodeHtmlEntities(doc.secondaryTitle).toLowerCase();

  const titleToks = extractSearchTokens(titleClean);
  const metaToks = extractSearchTokens([catClean, typeClean, seoClean, secondaryClean].filter(Boolean).join(' '));
  const descToks = extractSearchTokens(descClean);

  let matchedGroupCount = 0;
  let score = 0;

  for (const group of groups) {
    const titleQuality = scoreGroupAgainstTokens(group, titleToks.rawTokens, titleToks.phoneticTokens, true);
    const metaQuality = scoreGroupAgainstTokens(group, metaToks.rawTokens, metaToks.phoneticTokens, true);
    const descQuality = scoreGroupAgainstTokens(group, descToks.rawTokens, descToks.phoneticTokens, false); // keep description strict against typo noise

    const bestGroupQuality = Math.max(titleQuality, metaQuality, descQuality);
    if (bestGroupQuality > 0) {
      matchedGroupCount++;
      if (titleQuality === 3) score += 70;
      else if (titleQuality === 2) score += 50;
      else if (titleQuality === 1) score += 28;

      if (metaQuality === 3) score += 35;
      else if (metaQuality === 2) score += 24;
      else if (metaQuality === 1) score += 12;

      if (descQuality === 3) score += 18;
      else if (descQuality === 2) score += 12;
    }
  }

  if (matchedGroupCount === 0) {
    return { score: 0, matchedGroupCount: 0, totalGroups: groups.length, isStrictAllGroups: false };
  }

  // Bonus for exact phrase match or title prefix
  const cleanPhrase = rawQuery.toLowerCase();
  const phoneticPhrase = canonicalizePhoneticLatin(rawQuery);
  const titlePhonetic = canonicalizePhoneticLatin(titleClean);

  if (titleClean.includes(cleanPhrase)) {
    score += 120;
    if (titleClean.startsWith(cleanPhrase)) score += 40;
  } else if (phoneticPhrase.length >= 4 && titlePhonetic.includes(phoneticPhrase)) {
    score += 95;
  } else if (metaToks.rawTokens.length > 0 && catClean.includes(cleanPhrase)) {
    score += 55;
  } else if (descClean.includes(cleanPhrase)) {
    score += 20;
  }

  const isStrictAllGroups = matchedGroupCount === groups.length;
  if (isStrictAllGroups) {
    score += 100;
  } else {
    // Penalize partial multi-word matches so full matches always dominate
    score = Math.round(score * (matchedGroupCount / groups.length) * 0.45);
  }

  return {
    score,
    matchedGroupCount,
    totalGroups: groups.length,
    isStrictAllGroups,
  };
}

/**
 * Generates expanded multilingual search terms (used for HTML `<mark>` highlighting and Meilisearch hints).
 */
export function expandMultilingualQueryTerms(query: string): {
  rawQuery: string;
  normalizedTerms: string[];
  phoneticTerms: string[];
  detectedLanguageCode: string | null;
} {
  const plan = buildExpandedQueryPlan(query);
  const normalizedSet = new Set<string>();
  const phoneticSet = new Set<string>();
  if (plan.rawQuery) normalizedSet.add(plan.rawQuery.toLowerCase());

  for (const g of plan.groups) {
    g.exactTerms.forEach((t) => normalizedSet.add(t));
    g.phoneticTerms.forEach((p) => phoneticSet.add(p));
  }

  return {
    rawQuery: plan.rawQuery,
    normalizedTerms: Array.from(normalizedSet).slice(0, 32),
    phoneticTerms: Array.from(phoneticSet).slice(0, 32),
    detectedLanguageCode: plan.detectedLanguageCode,
  };
}

/**
 * High-precision boolean check across arbitrary field list (`ExploreClient` / quick checks).
 * Enforces strict multi-word group `AND` matching and word-boundary safety.
 */
export function matchesMultilingualQuery(
  fields: Array<string | null | undefined>,
  query: string
): boolean {
  const [title = '', description = '', category = '', seoKeywords = '', contentType = ''] = fields;
  const res = scoreMultilingualDocument(
    { title, description, category, seoKeywords, contentType },
    query
  );
  return res.isStrictAllGroups && res.score > 0;
}

/**
 * Checks whether a catalog item matches a selected UI language filter.
 */
export function matchesLanguageFilter(
  fields: Array<string | null | undefined>,
  languageCode: string | null | undefined
): boolean {
  const code = (languageCode || 'All').toUpperCase();
  if (!code || code === 'ALL') return true;

  const lang = SEARCH_LANGUAGES.find((l) => l.code === code);
  if (!lang) return true;

  const combined = fields.map((f) => decodeHtmlEntities(f)).filter(Boolean).join(' ');
  if (!combined) return false;
  const lower = combined.toLowerCase();

  if (lang.unicodeRange && lang.unicodeRange.test(combined)) {
    return true;
  }

  if (code === 'ENGLISH') {
    if (lang.keywords.some((kw) => lower.includes(kw))) return true;
    return /[a-zA-Z]{3,}/.test(combined) && !/\bkannada\b|\btamil\b|\btelugu\b|\bhindi\b|\bmalayalam\b/.test(lower);
  }

  return lang.keywords.some((kw) => lower.includes(kw));
}

export function escapeRegex(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
