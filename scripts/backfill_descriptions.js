/**
 * Idempotent Course Description Backfill Script
 *
 * Replaces WordPress import placeholders ("Imported premium module.",
 * "Interactive Sanskrit learning course and module.", empty descriptions) with:
 *   1. Authentic descriptions fetched from the WordPress REST API (content + excerpt),
 *   2. Curated edition-accurate descriptions by course ID / sibling match.
 *
 * Safe to re-run: courses that already have a real non-placeholder description are skipped.
 * Pass --dry-run to preview updates without writing to PostgreSQL.
 */

require('dotenv').config();
const { PrismaClient } = require('../generated/client');

const prisma = new PrismaClient();
const WP_BASE = 'https://palevioletred-albatross-358324.hostingersite.com';

const PLACEHOLDER_PATTERNS = [
  /^\s*imported\s+premium\s+(module|product)\.?\s*$/i,
  /^\s*interactive\s+sanskrit\s+learning\s+course\s+and\s+module\.?\s*$/i,
  /^\s*wordpress\s+imported\s+module\s+description\s+placeholder\.?\s*$/i,
  /^\s*digital\s+educational\s+flipbook\s*\/\s*document\.?\s*$/i,
  /^\s*interactive\s+curriculum\s+viewer\.?\s*$/i,
];

function isMissingOrPlaceholder(text) {
  if (!text) return true;
  const trimmed = String(text).trim();
  if (!trimmed) return true;
  return PLACEHOLDER_PATTERNS.some((p) => p.test(trimmed));
}

function stripHtml(html) {
  return String(html || '')
    .replace(/<\s*br\s*\/?>/gi, '\n')
    .replace(/<\/\s*(p|div|li|h[1-6]|tr)\s*>/gi, '\n\n')
    .replace(/<\s*li[^>]*>/gi, '• ')
    .replace(/<[^>]*>?/gm, '')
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
    .split(/\r?\n/)
    .map((line) => line.replace(/[ \t]+/g, ' ').trim())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

const CURATED_DESCRIPTIONS = {
  // Video & Discourse Series
  'acharyaprashasti-verses-in-praise-of-sri-shankaracharya':
    'Guided Sanskrit video study of Acharyaprashasti, presenting devotional verses in praise of Jagadguru Adi Shankaracharya along with clear recitation and meaning.',
  'shivanandalahari-focused-learning-english-explanation':
    'Focused learning video series on Adi Shankaracharya’s Shivanandalahari with clear Sanskrit chanting and structured English explanation.',
  'samhati-karyasadhika-video':
    'Animated Sanskrit moral story for children ("Unity Accomplishes the Task"), illustrating the value of teamwork through simple Sanskrit narration.',
  'mookapanchashati_aryashatakam_video':
    'Guided chanting and study video on Aryashataka, the opening century of 100 devotional verses from the celebrated Mookapanchashati stotra.',
  'neetishatakam':
    'Comprehensive 101-part Sanskrit video series on Bhartrihari’s Neetishatakam, exploring timeless verses on ethics, wisdom, conduct, and purposeful living.',
  'soundaryalahari_video':
    'Structured 20-part video series on Adi Shankaracharya’s Soundarya Lahari, guiding learners through sacred chanting and reflection on its 100 verses.',
  'sri_venkateshvara_suprabhatam':
    'Video chanting guide for Sri Venkateshvara Suprabhatam, enabling learners to listen, follow, and practice traditional morning hymns.',
  'sri_raghuveeragadyam_video':
    'Guided video recitation and study of Sri Raghuveeragadyam (Mahavira Vaibhavam), Swami Vedanta Desika’s poetic prose composition extolling Bhagavan Rama.',
  'shishugeetam':
    'Engaging 30-episode Sanskrit video collection (Samskara-Bijani Sanskrit-Gitani) introducing children and beginners to joyful Sanskrit songs and values.',
  'srimadbhagavadgita_2':
    'Guided 21-episode Sanskrit video series covering the recitation and chapter-by-chapter contemplation of the Srimad Bhagavad Gita.',
  'english-discourse-on-greatness-of-srimad-valmiki-ramayana-as-per-skandapurana':
    'Five-part English discourse series illuminating the greatness and spiritual significance of Srimad Valmiki Ramayana as described in the Skanda Purana.',
  'english-discourse-on-balakanda-of-srimad-valmiki-ramayana':
    'In-depth 11-part English discourse exploring the Balakanda of Srimad Valmiki Ramayana, from the advent of Bhagavan Rama to his early deeds and marriage.',
  'english-discourse-on-ayodhyakanda-of-srimad-valmiki-ramayana':
    'Detailed 23-part English discourse on the Ayodhyakanda of Srimad Valmiki Ramayana, reflecting on dharma, duty, exile, and devotion.',
  'english-discourse-on-aranyakanda-of-srimad-valmiki-ramayana':
    'Six-part English discourse series on the Aranyakanda of Srimad Valmiki Ramayana, tracing the forest years, sages’ teachings, and turning points of the epic.',
  'english-discourse-on-kishkindhakanda-of-srimad-valmiki-ramayana':
    'Twenty-part English discourse covering the Kishkindhakanda of Srimad Valmiki Ramayana, highlighting friendship, loyalty, and the quest for Mata Sita.',
  'english-discourse-on-sundarakanda-of-srimad-valmiki-ramayana':
    'Seventeen-part English discourse on the uplifting Sundarakanda of Srimad Valmiki Ramayana, celebrating Hanuman’s courage, devotion, and triumph.',
  'english-discourse-on-yuddhakanda-of-srimad-valmiki-ramayana':
    'Twenty-part English discourse on the climactic Yuddhakanda of Srimad Valmiki Ramayana, portraying the victory of dharma and Sri Rama Pattabhishekam.',
  'ramayana-companion':
    'A comprehensive companion study resource for Srimad Valmiki Ramayana learners, pairing narrative context with guided reflection on epic themes.',

  // Audiobooks & Podcasts
  'amarakosha':
    'Nine-part audio chanting series on the Amarakosha, helping learners memorize classical Sanskrit synonyms and vocabulary with accurate pronunciation.',
  'amarakosha-manushyavarga':
    'Audio recitation module dedicated to the Manushyavarga section of the Amarakosha thesaurus for building foundational Sanskrit vocabulary.',
  'ramacharit_manasa_katha_audios':
    'Fifty-five-part audio discourse series narrating the stories and spiritual insights of Goswami Tulsidas’s Sri Ramacharitmanas.',
  'ramacharit_manasa_gayan_audios':
    'Ninety-five-part devotional audio series featuring melodious traditional singing (gayan) of verses from Sri Ramacharitmanas.',
  'ramacharithamanasa-audio':
    'Twenty-eight-part curated audio collection of Sri Ramacharitmanas recitals and devotional contemplations for immersive listening.',
  'saptaha_stotra_sangrahah':
    'Forty-one-track daily stotra audio anthology organized across the seven days of the week to support regular devotional chanting.',
  'narayaneeyam':
    'Twenty-seven-part audio recitation of Sriman Narayaneeyam, Melpathur Narayana Bhattathiri’s revered devotional condensation of the Srimad Bhagavatam.',

  // E-books
  'srimadbhagavadgita':
    'Multi-chapter digitized Srimad Bhagavad Gita e-book edition presented for convenient Sanskrit reading, recitation, and verse study.',
  'ramayanaratnamala':
    'Digitized 12-unit Ramayanaratnamala e-book anthology compiling selected devotional gems and verses celebrating Bhagavan Sri Rama.',
  'ramayanam':
    'Illustrated Sanskrit learning e-book introducing young and adult readers to the timeless story and key characters of the Ramayana.',

  // Games & Interactive Activities
  'snake_and_ladder':
    'Paramapadam (Snake and Ladder) interactive Sanskrit board game designed to make vocabulary and ethical concepts fun for learners of all ages.',
  'climb_the_summit':
    'Parvatarohanam (Climb the Summit) interactive Sanskrit brain-gym challenge that builds quick recall and comprehension through play.',
  'treasure_map':
    'Kuberanidhih (Treasure Map) interactive Sanskrit puzzle game encouraging learners to solve clues and strengthen word recognition.',
  'guess_who':
    'Interactive Sanskrit "Guess Who" game-based activity helping students practice descriptive words, clues, and conversational comprehension.',
  'starters_kit_to_indian_culture':
    'Four-part interactive starter kit introducing Indian cultural heritage, traditions, and Sanskrit concepts through playful activities.',
  'sanskrit_vocabulary_builder_1':
    'Twenty interactive Sanskrit word-building games and exercises designed to expand everyday nouns, verbs, and comprehension skills.',
  'sanskrit-vocabulary-builder-2':
    'Twenty-two progressive Sanskrit vocabulary games building fluency in thematic word groups, meanings, and sentence recognition.',
  'sanskrit_games_your_brain_gym':
    'Collection of 19 interactive Sanskrit puzzles and brain-gym challenges for sharpening memory, vocabulary, and quick thinking.',
  'memory_game':
    'Smaranakrida interactive Sanskrit memory-matching game to reinforce word pairs, script familiarity, and recall speed.',
  'ganesha_pooja':
    'Interactive Ganesha Pooja activity guiding learners through traditional devotional steps, items, and Sanskrit names in an engaging format.',
  'word_search':
    'Padanveshanam interactive Sanskrit word-search puzzle for practicing Devanagari recognition and vocabulary retention.',
  'design_our_house':
    'Grihasajjikaranam interactive Sanskrit activity where learners identify household objects and rooms while designing a home.',
  'cooking':
    'Nalapakakrida interactive Sanskrit kitchen and cooking game teaching ingredients, utensils, and action verbs through play.',
  'listening_skill_activity_1':
    'Shravanakoushalam Level 1 interactive listening activity training learners to recognize spoken Sanskrit words and match meanings accurately.',
  'listening_skill_activity_2':
    'Shravanakoushalam Level 2 intermediate listening comprehension game strengthening audio-to-meaning fluency in Sanskrit.',
  'pronouns':
    'Sarvanamani interactive Sanskrit grammar game focused on mastering personal and demonstrative pronouns across forms.',
  'neuter_words':
    'Napumsakalingah interactive Sanskrit grammar activity helping learners identify and practice neuter-gender nouns.',
  'masculine_words':
    'Pumlingashabdah interactive Sanskrit grammar game for recognizing and practicing masculine-gender noun patterns.',
  'feminine_words':
    'Strilingashabdah interactive Sanskrit grammar game designed to build confidence with feminine-gender Sanskrit nouns.',
  'comprehension_skill_activity_1':
    'Avagamanakoushalam Level 1 interactive Sanskrit reading and comprehension activity with beginner-friendly exercises.',
  'comprehension_skill_activity_2':
    'Avagamanakoushalam Level 2 interactive comprehension challenge reinforcing sentence understanding and vocabulary.',
  'comprehension_skill_activity_3':
    'Avagamanakoushalam Level 3 advanced reading comprehension game for applying Sanskrit grammar and meaning in context.',
  'consonant_series_activity_1':
    'Gunitaksharasaranih interactive Devanagari script game for practicing consonant-vowel combinations (matras) accurately.',
  'conjunct_consonants_activity_1':
    'Samyuktaksharani interactive script activity helping learners recognize and master Sanskrit conjunct consonants (samyuktaksharas).',
  'kavarga_consonant_class':
    'Kavargah interactive Devanagari alphabet game focused on recognizing and practicing the velar consonant group (ka, kha, ga, gha, nga).',
  'tavarga_consonant_class':
    'Tavargah interactive Devanagari script game for mastering the dental consonant group (ta, tha, da, dha, na).',
  'vowels':
    'Svarah interactive Devanagari foundation game introducing Sanskrit vowels through guided audio-visual practice.',
};

async function fetchWpDescriptionBySlug(slug) {
  for (const endpoint of ['product', 'posts']) {
    try {
      const res = await fetch(`${WP_BASE}/wp-json/wp/v2/${endpoint}?slug=${encodeURIComponent(slug)}`);
      if (!res.ok) continue;
      const list = await res.json();
      if (!Array.isArray(list) || list.length === 0) continue;
      const item = list[0];
      const text = stripHtml(item?.content?.rendered) || stripHtml(item?.excerpt?.rendered);
      if (text && !isMissingOrPlaceholder(text)) {
        return text;
      }
    } catch {
      // Ignore network hiccup for a single slug and fall back to curated catalog
    }
  }
  return '';
}

async function run() {
  const dryRun = process.argv.includes('--dry-run');
  const courses = await prisma.course.findMany({
    select: { id: true, title: true, description: true, category: true, contentType: true },
  });

  const needsBackfill = courses.filter((c) => isMissingOrPlaceholder(c.description));
  console.log(`Scanned ${courses.length} courses; ${needsBackfill.length} require a proper description.`);

  let updated = 0;
  let fromWp = 0;
  let fromCatalog = 0;

  for (const course of needsBackfill) {
    let nextDesc = await fetchWpDescriptionBySlug(course.id);
    if (nextDesc) {
      fromWp++;
    } else if (CURATED_DESCRIPTIONS[course.id]) {
      nextDesc = CURATED_DESCRIPTIONS[course.id];
      fromCatalog++;
    } else {
      const cleanCat = stripHtml(course.category || 'Sanskrit Studies');
      nextDesc = `${course.title} — curated ${course.contentType.toLowerCase()} resource in ${cleanCat}.`;
      fromCatalog++;
    }

    if (dryRun) {
      console.log(`[DRY-RUN] ${course.id}: ${nextDesc}`);
    } else {
      await prisma.course.update({
        where: { id: course.id },
        data: { description: nextDesc },
      });
    }
    updated++;
  }

  console.log(
    `${dryRun ? 'Previewed' : 'Updated'} ${updated} course descriptions (${fromWp} from WordPress API, ${fromCatalog} from curated catalog).`
  );
}

run()
  .catch((err) => {
    console.error('Backfill failed:', err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
