import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canonicalizeTopicCategory,
  decodeHtmlEntities,
  escapeRegex,
  expandMultilingualQueryTerms,
  extractTopicCategoriesWithCounts,
  matchesLanguageFilter,
  matchesMultilingualQuery,
  matchesTopicCategory,
  resolveSearchFilterSpec,
  scoreMultilingualDocument,
  splitCategoryList,
  transliterateIndicToLatin,
} from '../src/lib/multilingual-search.ts';

test('splitCategoryList splits, decodes HTML entities, and deduplicates categories', () => {
  const cats = splitCategoryList(
    'Games & Activities, Kids, Language Learning, Games &amp; Activities, kids'
  );
  assert.deepEqual(cats, ['Games & Activities', 'Kids', 'Language Learning']);
  assert.equal(decodeHtmlEntities('Evergreen Epics &amp; Puranas'), 'Evergreen Epics & Puranas');
});

test('canonicalizeTopicCategory & extractTopicCategoriesWithCounts clean WordPress slugs and duplicates', () => {
  assert.equal(canonicalizeTopicCategory('Ramayana-English-Upanyasa-Video'), 'Ramayana');
  assert.equal(canonicalizeTopicCategory('Ramayana-E-book'), 'Ramayana');
  assert.equal(canonicalizeTopicCategory('Shastra Studies'), 'Shaastra Studies');
  assert.equal(canonicalizeTopicCategory('E-books'), null);

  const summary = extractTopicCategoriesWithCounts([
    { category: 'Ramayana-English-Upanyasa-Video, Evergreen Epics & Puranas' },
    { category: 'Ramayana-E-book, Evergreen Epics &amp; Puranas, E-books' },
    { category: 'Shastra Studies, Shaastra Studies' },
  ]);
  assert.deepEqual(summary, [
    { name: 'Evergreen Epics & Puranas', count: 2 },
    { name: 'Ramayana', count: 2 },
    { name: 'Shaastra Studies', count: 1 },
  ]);
  assert.equal(matchesTopicCategory('Ramayana-E-book, Kids', 'Ramayana'), true);
  assert.equal(matchesTopicCategory('Shastra Studies', 'Shaastra Studies'), true);
});

test('resolveSearchFilterSpec maps Ebooks, Audios, Videos, Podcasts, Games, Courses cleanly', () => {
  const ebooks = resolveSearchFilterSpec('Ebooks');
  assert.ok(ebooks);
  assert.deepEqual(ebooks.contentTypes, ['EBOOK']);
  assert.ok(ebooks.categoryTerms.includes('E-books'));

  const audios = resolveSearchFilterSpec('Audios');
  assert.ok(audios);
  assert.deepEqual(audios.contentTypes, ['AUDIOBOOK', 'PODCAST']);

  const courses = resolveSearchFilterSpec('Courses');
  assert.ok(courses);
  assert.deepEqual(courses.contentTypes, ['VIDEO', 'PROGRAM']);

  const topic = resolveSearchFilterSpec('Evergreen Epics & Puranas');
  assert.ok(topic);
  assert.deepEqual(topic.contentTypes, []);
  assert.ok(topic.categoryTerms.includes('Evergreen Epics & Puranas'));
  assert.ok(topic.categoryTerms.includes('Evergreen Epics &amp; Puranas'));

  assert.equal(resolveSearchFilterSpec('All'), null);
});

test('transliterateIndicToLatin converts Sanskrit/Hindi, Kannada, Tamil, and Telugu scripts accurately', () => {
  assert.match(transliterateIndicToLatin('रामायण').toLowerCase(), /ramayan/);
  assert.match(transliterateIndicToLatin('ರಾಮಾಯಣ').toLowerCase(), /ramayan/);
  assert.match(transliterateIndicToLatin('ராமாயணம்').toLowerCase(), /ramayan/);
  assert.match(transliterateIndicToLatin('రామాయణం').toLowerCase(), /ramayan/);
});

test('matchesMultilingualQuery supports Sanskrit, English, Kannada, Tamil, Telugu, and Hindi queries cleanly', () => {
  const ramayanaFields = [
    'English Discourse on Balakanda of Srimad-Valmiki-Ramayana',
    'Structured Ramayana lectures',
    'Ramayana-English-Upanyasa-Video, Evergreen Epics & Puranas',
  ];
  const gitaFields = ['Srimadbhagavadgita (E-book)', 'Complete chanting and verses', 'Gita, World of Chants'];
  const unrelatedDigitalFields = ['The Puzzle of Work-Joy-Evolution - Vol 1 (E-book)', 'A digital guide to focus', 'E-books'];
  const devanagariCourseFields = ['सरलसंस्कृतम् - पठतु लिखतु', 'Devanagari primer', 'Grammar Simplified'];

  // Cross-script direct transliteration matching
  assert.equal(matchesMultilingualQuery(ramayanaFields, 'रामायणम्'), true); // Sanskrit Devanagari
  assert.equal(matchesMultilingualQuery(ramayanaFields, 'ರಾಮಾಯಣ'), true);   // Kannada
  assert.equal(matchesMultilingualQuery(ramayanaFields, 'ராமாயணம்'), true); // Tamil
  assert.equal(matchesMultilingualQuery(ramayanaFields, 'రామాయణం'), true);  // Telugu
  assert.equal(matchesMultilingualQuery(ramayanaFields, 'राम'), true);       // Rama matches Ramayana
  assert.equal(matchesMultilingualQuery(ramayanaFields, 'व्याकरण'), false);  // Unrelated concept does not match

  // Precision boundary checks: 'gita' must match Sanskrit compounds ('Srimadbhagavadgita') WITHOUT matching 'digital'
  assert.equal(matchesMultilingualQuery(gitaFields, 'gita'), true);
  assert.equal(matchesMultilingualQuery(gitaFields, 'ಭಗವದ್ಗೀತೆ'), true); // Kannada Bhagavadgita
  assert.equal(matchesMultilingualQuery(gitaFields, 'கீதை'), true);      // Tamil Geethai
  assert.equal(matchesMultilingualQuery(gitaFields, 'గీత'), true);       // Telugu Gita
  assert.equal(matchesMultilingualQuery(gitaFields, 'गीता'), true);      // Hindi/Sanskrit Gita
  assert.equal(matchesMultilingualQuery(unrelatedDigitalFields, 'gita'), false);
  assert.equal(matchesMultilingualQuery(['Grammar Simplified', 'English'], 'rama'), false);

  // Reverse direction: Romanized English query matching Devanagari course title
  assert.equal(matchesMultilingualQuery(devanagariCourseFields, 'pathatu'), true);
  assert.equal(matchesMultilingualQuery(devanagariCourseFields, 'sarala'), true);
});

test('multi-word AND precision and typo-tolerant ranking score exact matches highest', () => {
  const ebookRamayana = {
    title: 'Balakanda of Srimad-Valmiki-Ramayana (E-book)',
    category: 'E-books, Evergreen Epics & Puranas',
    contentType: 'EBOOK',
    description: 'Sanskrit Ramayana text.',
  };
  const videoSanskrit = {
    title: "Starter's Kit to Indian Culture",
    category: 'Kids, Stories & Subhashitas',
    contentType: 'VIDEO',
    description: 'Learn Sanskrit basics in video format.',
  };

  // Strict multi-word AND: 'Sanskrit Ebook' matches E-book, NOT unrelated Video!
  assert.equal(scoreMultilingualDocument(ebookRamayana, 'Sanskrit Ebook').isStrictAllGroups, true);
  assert.equal(scoreMultilingualDocument(videoSanskrit, 'Sanskrit Ebook').isStrictAllGroups, false);

  // Typo tolerance: 'ramyana' or 'bhagvad' still resolves accurately
  assert.ok(scoreMultilingualDocument(ebookRamayana, 'ramyana').score > 0);
  assert.ok(
    scoreMultilingualDocument({ title: 'Srimadbhagavadgita (E-book)', contentType: 'EBOOK' }, 'bhagvadgita').score > 0
  );

  // Exact title match outranks partial description mention
  const titleMatch = scoreMultilingualDocument(ebookRamayana, 'Balakanda');
  const descOnly = scoreMultilingualDocument(
    { title: 'General Sanskrit Overview', description: 'Touches briefly on Balakanda stories.', contentType: 'VIDEO' },
    'Balakanda'
  );
  assert.ok(titleMatch.score > descOnly.score);
});

test('expandMultilingualQueryTerms detects Indic script language codes and escapes regex cleanly', () => {
  assert.equal(expandMultilingualQueryTerms('ರಾಮಾಯಣ').detectedLanguageCode, 'KANNADA');
  assert.equal(expandMultilingualQueryTerms('கீதை').detectedLanguageCode, 'TAMIL');
  assert.equal(expandMultilingualQueryTerms('రామాయణం').detectedLanguageCode, 'TELUGU');
  assert.equal(expandMultilingualQueryTerms('रामायण').detectedLanguageCode, 'SANSKRIT');
  assert.equal(escapeRegex('c++ (audio) [1]'), 'c\\+\\+ \\(audio\\) \\[1\\]');
});

test('matchesLanguageFilter identifies language script and explicit metadata accurately', () => {
  assert.equal(matchesLanguageFilter(['English Discourse on Ramayana', 'VIDEO'], 'ENGLISH'), true);
  assert.equal(matchesLanguageFilter(['रामायणम्', 'Stotra Companion'], 'SANSKRIT'), true);
  assert.equal(matchesLanguageFilter(['Kannada Bhagavad Gita Commentary'], 'KANNADA'), true);
  assert.equal(matchesLanguageFilter(['தமிழ் திருப்பாவை'], 'TAMIL'), true);
  assert.equal(matchesLanguageFilter(['English Discourse on Ramayana'], 'TAMIL'), false);
});
