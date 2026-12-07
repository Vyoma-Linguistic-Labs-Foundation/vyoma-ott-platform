/**
 * Multilingual Search, Cross-Script Indic Transliteration & Category Filter Engine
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
    keywords: ['sanskrit', 'samskritam', 'samskrita', 'devanagari', 'sloka', 'shloka', 'stotra', 'veda', 'upanishad', 'purana', 'panini', 'amarakosha', 'ramayana', 'gita', 'subhashita', 'sanskritam'],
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
// Covers: Devanagari (U+0900..097F), Bengali (U+0980..09FF),
//         Gujarati (U+0A80..0AFF), Tamil (U+0B80..0BFF),
//         Telugu (U+0C00..0C7F), Kannada (U+0C80..0CFF),
//         Malayalam (U+0D00..0D7F)
// ---------------------------------------------------------------------------

interface IndicScriptBase {
  base: number;
}

const INDIC_SCRIPTS: IndicScriptBase[] = [
  { base: 0x0900 }, // Devanagari (Sanskrit, Hindi, Marathi)
  { base: 0x0980 }, // Bengali
  { base: 0x0a80 }, // Gujarati
  { base: 0x0b80 }, // Tamil
  { base: 0x0c00 }, // Telugu
  { base: 0x0c80 }, // Kannada
  { base: 0x0d00 }, // Malayalam
];

const INDEP_VOWELS: Record<number, string> = {
  0x05: 'a',
  0x06: 'a',
  0x07: 'i',
  0x08: 'i',
  0x09: 'u',
  0x0a: 'u',
  0x0b: 'ri',
  0x0c: 'li',
  0x0d: 'e',
  0x0e: 'e',
  0x0f: 'e',
  0x10: 'ai',
  0x11: 'o',
  0x12: 'o',
  0x13: 'o',
  0x14: 'au',
};

const MATRA_VOWELS: Record<number, string> = {
  0x3e: 'a',
  0x3f: 'i',
  0x40: 'i',
  0x41: 'u',
  0x42: 'u',
  0x43: 'ri',
  0x44: 'ri',
  0x45: 'e',
  0x46: 'e',
  0x47: 'e',
  0x48: 'ai',
  0x49: 'o',
  0x4a: 'o',
  0x4b: 'o',
  0x4c: 'au',
};

const CONSONANTS: Record<number, string> = {
  0x15: 'k',
  0x16: 'kh',
  0x17: 'g',
  0x18: 'gh',
  0x19: 'ng',
  0x1a: 'ch',
  0x1b: 'chh',
  0x1c: 'j',
  0x1d: 'jh',
  0x1e: 'ny',
  0x1f: 't',
  0x20: 'th',
  0x21: 'd',
  0x22: 'dh',
  0x23: 'n',
  0x24: 't',
  0x25: 'th',
  0x26: 'd',
  0x27: 'dh',
  0x28: 'n',
  0x29: 'n',
  0x2a: 'p',
  0x2b: 'ph',
  0x2c: 'b',
  0x2d: 'bh',
  0x2e: 'm',
  0x2f: 'y',
  0x30: 'r',
  0x31: 'r',
  0x32: 'l',
  0x33: 'l',
  0x34: 'l',
  0x35: 'v',
  0x36: 'sh',
  0x37: 'sh',
  0x38: 's',
  0x39: 'h',
};

const SPECIAL_OFFSET_MAP: Record<number, string> = {
  0x01: 'n',
  0x02: 'm', // anusvara -> m/n normalized below
  0x03: 'h', // visarga
  0x3d: 'a', // avagraha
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

/**
 * Transliterates Indic script characters inside a string into plain phonetic Latin.
 * Non-Indic characters and English words are preserved cleanly.
 */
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
    if (offset === 0x3c) {
      // nukta
      continue;
    }
    if (offset in CONSONANTS) {
      let cons = CONSONANTS[offset];
      const nextCode = i + 1 < input.length ? input.charCodeAt(i + 1) : -1;
      const nextInfo = nextCode >= 0 ? findIndicOffset(nextCode) : null;

      // Skip nukta if present
      let lookAheadIdx = i + 1;
      let lookAheadInfo = nextInfo;
      if (lookAheadInfo && lookAheadInfo.offset === 0x3c) {
        if (offset === 0x1c) cons = 'z';
        else if (offset === 0x2b) cons = 'f';
        lookAheadIdx++;
        const afterNukta = lookAheadIdx < input.length ? input.charCodeAt(lookAheadIdx) : -1;
        lookAheadInfo = afterNukta >= 0 ? findIndicOffset(afterNukta) : null;
        i++;
      }

      if (lookAheadInfo && lookAheadInfo.offset === 0x4d) {
        // Virama / Halant suppresses inherent vowel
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
      continue;
    }
    // Skip virama or miscellaneous combining marks
  }
  return out;
}

/**
 * Strips IAST diacritics and collapses common phonetic spelling variations
 * (e.g. `shri`/`sri`, `bhagavad`/`bhagavat`, trailing `-am`/`-um` neuter endings)
 * so cross-script & cross-language spelling variants match reliably.
 */
export function canonicalizePhoneticLatin(input: string): string {
  if (!input) return '';
  let text = transliterateIndicToLatin(decodeHtmlEntities(input))
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

  // Common Sanskrit/Indic romanization equivalents
  text = text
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

  return text;
}

/**
 * Cross-lingual concept dictionary mapping terms across Sanskrit, English, Kannada,
 * Tamil, Telugu, Hindi, Malayalam, Marathi, Bengali, and Gujarati to canonical
 * English + Sanskrit catalog keywords.
 */
const MULTILINGUAL_CONCEPT_GROUPS: string[][] = [
  ['ramayana', 'रामायण', 'रामायणम्', 'ರಾಮಾಯಣ', 'ராமாயணம்', 'రామాయణం', 'രാമായണം', 'রামায়ণ', 'રામાયણ', 'valmiki', 'बालकाण्ड', 'balakanda', 'sundarakanda', 'ayodhyakanda', 'aranyakanda', 'kishkindha', 'yuddhakanda'],
  ['mahabharata', 'महाभारत', 'महाभारतम्', 'ಮಹಾಭಾರತ', 'மகாபாரதம்', 'మహాభారతం', 'മഹാഭാരതം', 'মহাভারত', 'મહાભારત'],
  ['gita', 'geeta', 'bhagavad', 'bhagavat', 'गीता', 'भगवद्गीता', 'ಗೀತೆ', 'ಭಗವದ್ಗೀತೆ', 'கீதை', 'பகவத் கீதை', 'గీత', 'భగవద్గీత', 'ഗീത', 'ഭഗവദ്ഗീത', 'গীতা', 'ગીતા', 'krishna', 'कृष्ण', 'ಕೃಷ್ಣ', 'கிருஷ்ணன்', 'కృష్ణ'],
  ['ebook', 'ebooks', 'e-book', 'book', 'books', 'पुस्तक', 'पुस्तकम्', 'ग्रन्थ', 'ಪುಸ್ತಕ', 'புத்தகம்', 'நூல்', 'పుస్తకం', 'പുസ്തകം', 'বই', 'પુસ્તક'],
  ['audiobook', 'audio', 'podcast', 'podcasts', 'श्रवण', 'ध्वनि', 'ಆಡಿಯೋ', 'ಶ್ರವಣ', 'ஒலி', 'ఆడియో', 'ശ്രവണം', 'অডিও', 'ઓડિયો'],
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
  // Handle Sanskrit/Dravidian nominal suffixes like ramayanam -> ramayana, ramayanamu -> ramayana, gitai -> gita
  return phoneticWord
    .replace(/(am|um|an|ai|amu|avu|galu|kal)$/i, '')
    .trim();
}

/**
 * Generates expanded multilingual search tokens (original words, transliterated phonetic
 * forms, suffix-normalized stems, and cross-lingual concept synonyms) for a query.
 */
export function expandMultilingualQueryTerms(query: string): {
  rawQuery: string;
  normalizedTerms: string[];
  phoneticTerms: string[];
  detectedLanguageCode: string | null;
} {
  const rawQuery = decodeHtmlEntities(query).trim();
  if (!rawQuery) {
    return { rawQuery: '', normalizedTerms: [], phoneticTerms: [], detectedLanguageCode: null };
  }

  let detectedLanguageCode: string | null = null;
  for (const lang of SEARCH_LANGUAGES) {
    if (lang.unicodeRange && lang.unicodeRange.test(rawQuery)) {
      detectedLanguageCode = lang.code;
      break;
    }
  }

  const normalizedSet = new Set<string>([rawQuery.toLowerCase()]);
  const phoneticSet = new Set<string>();

  const fullPhonetic = canonicalizePhoneticLatin(rawQuery);
  if (fullPhonetic.length >= 2) {
    phoneticSet.add(fullPhonetic);
  }

  const rawWords = rawQuery
    .toLowerCase()
    .split(/[\s,;:|/\\+()]+/)
    .map((w) => w.trim())
    .filter((w) => w.length >= 2);

  for (const word of rawWords) {
    normalizedSet.add(word);

    const directSynonyms = TOKEN_TO_SYNONYMS.get(word);
    if (directSynonyms) {
      for (const s of directSynonyms) {
        normalizedSet.add(s);
        const sPhon = canonicalizePhoneticLatin(s);
        if (sPhon.length >= 2) phoneticSet.add(sPhon);
      }
    }

    const pWord = canonicalizePhoneticLatin(word);
    if (pWord.length >= 2) {
      phoneticSet.add(pWord);
      const stem = stripIndicEndings(pWord);
      if (stem.length >= 3) {
        phoneticSet.add(stem);
      }

      for (const candidate of [pWord, stem]) {
        const syn = candidate ? TOKEN_TO_SYNONYMS.get(candidate) : undefined;
        if (syn) {
          for (const s of syn) {
            normalizedSet.add(s);
            const sp = canonicalizePhoneticLatin(s);
            if (sp.length >= 2) phoneticSet.add(sp);
          }
        }
      }
    }
  }

  // Prune noisy ultra-short terms (must be >= 2 chars)
  return {
    rawQuery,
    normalizedTerms: Array.from(normalizedSet).filter((t) => t.length >= 2).slice(0, 32),
    phoneticTerms: Array.from(phoneticSet).filter((t) => t.length >= 2).slice(0, 32),
    detectedLanguageCode,
  };
}

/**
 * Checks whether a target document matches a multilingual query across its fields,
 * including cross-script transliteration and concept translation.
 */
export function matchesMultilingualQuery(
  fields: Array<string | null | undefined>,
  query: string
): boolean {
  const { rawQuery, normalizedTerms, phoneticTerms } = expandMultilingualQueryTerms(query);
  if (!rawQuery) return true;

  const combinedRaw = fields
    .map((f) => decodeHtmlEntities(f).toLowerCase())
    .filter(Boolean)
    .join(' ');
  if (!combinedRaw) return false;

  if (combinedRaw.includes(rawQuery.toLowerCase())) return true;

  for (const term of normalizedTerms) {
    if (combinedRaw.includes(term)) return true;
  }

  const combinedPhonetic = canonicalizePhoneticLatin(combinedRaw);
  if (!combinedPhonetic) return false;

  for (const pTerm of phoneticTerms) {
    if (combinedPhonetic.includes(pTerm)) return true;
  }

  return false;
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

  // If ENGLISH is selected, exclude explicitly non-English single-language courses only if they don't mention English,
  // or match explicit English keywords/Latin catalog items cleanly
  if (code === 'ENGLISH') {
    if (lang.keywords.some((kw) => lower.includes(kw))) return true;
    // Also match English-titled courses that don't exclusively mark another spoken language
    return /[a-zA-Z]{3,}/.test(combined) && !/\bkannada\b|\btamil\b|\btelugu\b|\bhindi\b|\bmalayalam\b/.test(lower);
  }

  // For Sanskrit, match explicit Devanagari or Sanskrit/stotra/veda/purana/grammar keywords
  return lang.keywords.some((kw) => lower.includes(kw));
}

export function escapeRegex(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
