import type { FAQItem } from './faq-data';

export interface CategoryLandingConfig {
  slug: string;
  canonicalTitle: string;
  metaTitle: string;
  metaDescription: string;
  keywords: string[];
  badge: string;
  introHeading: string;
  introParagraphs: string[];
  searchCategories: string[];
  contentTypes?: string[];
  titleKeywords?: string[];
  /** Aliases that should 308-redirect to `/genre/${slug}` */
  aliases?: string[];
  faqs: FAQItem[];
}

export const CATEGORY_LANDINGS: Record<string, CategoryLandingConfig> = {
  bhajans: {
    slug: 'bhajans',
    canonicalTitle: 'Bhajans & Devotional Chants',
    metaTitle: 'Sanskrit Bhajans & Devotional Chants Streaming',
    metaDescription:
      'Stream authentic Sanskrit bhajans, stotras, kirtans, and devotional music on Digital Sanskrit by Vyoma OTT. Listen and learn devotional verses from home.',
    keywords: [
      'Digital Sanskrit bhajans',
      'Sanskrit bhajans streaming',
      'devotional chants OTT',
      'stotras audio video',
      'Sanskrit From Home devotional courses',
    ],
    badge: 'Digital Sanskrit Streaming • Devotional Audio & Video',
    introHeading: 'Sacred Sanskrit Bhajans, Stotras & Devotional Music',
    introParagraphs: [
      'Immerse yourself in the living tradition of Sanskrit bhajans, classical stotras, and namasankirtana curated on our Digital Sanskrit streaming platform. Every rendition pairs traditional swara-accurate chanting with clear lyrical flow so listeners worldwide can stream and reflect anytime.',
      'For learners who want to move beyond listening into guided memorization and pronunciation practice through Sanskrit From Home, explore structured stotra classes, interactive word-by-word breakdowns, and course quizzes across our learning library.',
    ],
    searchCategories: ['Devotional', 'Bhakti', 'Bhakti Bhava Lahari', 'World of Chants', 'Bhajans'],
    titleKeywords: ['bhajan', 'bhakti', 'stotra', 'stotram', 'namavali', 'kirtan', 'ashtakam', 'sahastranama', 'devotional', 'pooja', 'puja'],
    aliases: ['bhajan', 'devotional-bhajans', 'bhakti-songs'],
    faqs: [
      {
        question: 'Can I stream Sanskrit bhajans and stotras across all my devices?',
        answer:
          'Yes. With Digital Sanskrit on Vyoma OTT, you can stream bhajans, devotional videos, and audio chanting seamlessly across web, mobile, and tablet devices with offline playlist support on eligible tiers.',
      },
      {
        question: 'Do bhajan and stotra series include lyrics or pronunciation guidance?',
        answer:
          'Many devotional courses and stotra modules include Devanagari, transliteration, and guided chanting lessons designed for learners practicing Sanskrit From Home.',
      },
      {
        question: 'Are free Sanskrit bhajans available before subscribing?',
        answer:
          'Yes, several introductory devotional tracks and stotra streams are available on the Free tier, while Gold and Platinum memberships unlock the entire devotional catalog.',
      },
    ],
  },
  ramayana: {
    slug: 'ramayana',
    canonicalTitle: 'Srimad Valmiki Ramayana',
    metaTitle: 'Srimad Valmiki Ramayana Series, E-Books & Discourses',
    metaDescription:
      'Watch Srimad Valmiki Ramayana video series, discourses, e-books, and stories on Digital Sanskrit. Study all Kandas step-by-step with Sanskrit From Home.',
    keywords: [
      'Digital Sanskrit Ramayana',
      'Valmiki Ramayana streaming',
      'Balakanda Ayodhyakanda Sundarakanda videos',
      'Ramayana discourses online',
      'Sanskrit From Home Ramayana course',
    ],
    badge: 'Digital Sanskrit Epics • Streaming & Study Series',
    introHeading: 'Explore Srimad Valmiki Ramayana: From Balakanda to Yuddhakanda',
    introParagraphs: [
      'Stream Srimad Valmiki Ramayana across video lectures, Upanyasa series, illustrated children editions, and readable e-books on Digital Sanskrit. Follow every Kanda—Balakanda, Ayodhyakanda, Aranyakanda, Kishkindhakanda, Sundarakanda, and Yuddhakanda—in rich high-definition storytelling.',
      'Pairing traditional scholarship with Sanskrit From Home pedagogy, each series unpacks timeless dharmic ideals, poetic verses, and cultural nuances for families, serious students, and certification-track learners alike.',
    ],
    searchCategories: ['Ramayana', 'Ramayana-Video', 'Ramayana-English-Upanyasa-Video', 'Ramayana-Sanskrit-Video', 'Ramayana-E-book', 'Evergreen Epics & Puranas'],
    titleKeywords: ['ramayana', 'valmiki', 'balakanda', 'ayodhya', 'aranyakanda', 'kishkindha', 'sundara', 'yuddhakanda', 'rama'],
    aliases: ['valmiki-ramayana', 'srimad-valmiki-ramayana'],
    faqs: [
      {
        question: 'Which Kandas and formats of the Ramayana are available here?',
        answer:
          'You can stream video courses, English Upanyasa talks, Sanskrit-medium discourses, and interactive e-books covering Balakanda, Ayodhyakanda, Aranyakanda, Kishkindhakanda, Sundarakanda, and more.',
      },
      {
        question: 'Is this suitable for beginners or only Sanskrit scholars?',
        answer:
          'Both! Digital Sanskrit offers accessible English-language and story-led streams for newcomers, alongside verse-by-verse Sanskrit From Home study tracks for deeper textual mastery.',
      },
      {
        question: 'Can families watch Ramayana series together with children?',
        answer:
          'Yes, alongside full discourses, the catalog includes concise animated/visual modules and story retellings tailored for kids and multi-generational family viewing.',
      },
    ],
  },
  mahabharata: {
    slug: 'mahabharata',
    canonicalTitle: 'Mahabharata & Itihasa',
    metaTitle: 'Mahabharata Stories, Discourses & Gita Streams',
    metaDescription:
      'Stream Mahabharata lectures, Bhagavad Gita classes, and epic wisdom on Digital Sanskrit. Deepen your Itihasa study with Sanskrit From Home courses.',
    keywords: [
      'Digital Sanskrit Mahabharata',
      'Mahabharata streaming online',
      'Itihasa Sanskrit courses',
      'Bhagavad Gita Mahabharata',
      'Sanskrit From Home courses and certification',
    ],
    badge: 'Digital Sanskrit Epics • Itihasa & Dharma',
    introHeading: 'Timeless Wisdom of the Mahabharata & Bhagavad Gita',
    introParagraphs: [
      'Dive into the grand narrative, moral dilemmas, and spiritual depth of the Mahabharata on Digital Sanskrit. From heroic parvas and character studies to the philosophical core of the Bhagavad Gita and Vidura Niti, discover authentic discourses curated for seamless streaming.',
      'Through Sanskrit From Home, learners can go further—building Sanskrit comprehension, tracking completed lessons, passing assessments, and earning completion certificates on structured epic and Gita tracks.',
    ],
    searchCategories: ['Mahabharata', 'Evergreen Epics & Puranas', 'Evergreen Epics &amp; Puranas', 'Gita', 'Bhagavad Gita', 'Epics', 'Puranas'],
    titleKeywords: ['mahabharata', 'gita', 'krishna', 'kurukshetra', 'pandava', 'bhishma', 'vidura', 'yaksha'],
    aliases: ['mahabharat', 'itihasa'],
    faqs: [
      {
        question: 'Are Bhagavad Gita courses included under Mahabharata studies?',
        answer:
          'Yes. Because the Bhagavad Gita forms the philosophical heart of the Bhishma Parva, you will find Gita chanting and commentary series alongside broader Mahabharata and Itihasa teachings.',
      },
      {
        question: 'How do I study Mahabharata verses systematically from home?',
        answer:
          'Enroll in structured video courses, use our interactive script switcher and bookmark notes inside the player, and complete module quizzes via Sanskrit From Home to track mastery.',
      },
      {
        question: 'Can I earn a certificate after finishing a structured course?',
        answer:
          'Yes. Courses with assessments let eligible learners unlock verifiable completion certificates directly on Vyoma.',
      },
    ],
  },
  culture: {
    slug: 'culture',
    canonicalTitle: 'Culture & Heritage',
    metaTitle: 'Indian Culture, Sanskrit Heritage & Traditions OTT',
    metaDescription:
      'Discover Indian culture, Samskriti, festivals, temple traditions, and Indian Knowledge Systems on Digital Sanskrit and Sanskrit From Home.',
    keywords: [
      'Digital Sanskrit culture',
      'Indian culture streaming OTT',
      'Samskriti and Samskara',
      'Indian Knowledge Systems heritage',
      'Sanskrit From Home cultural courses',
    ],
    badge: 'Digital Sanskrit Culture • Samskriti & Samskara',
    introHeading: 'Living Indian Culture, Values & Indian Knowledge Systems',
    introParagraphs: [
      'Built on Vyoma Foundation’s three pillars—Saṁskṛta (Knowledge), Saṁskṛti (Culture), and Saṁskāra (Values)—this Digital Sanskrit collection celebrates living heritage: festivals, temple sciences, classical aesthetics, subhashitas, and philosophical ecology.',
      'Whether you are streaming inspiring cultural talks for the whole family or enrolling in Sanskrit From Home modules for guided learning and certification, these curated resources connect timeless Bharat traditions with modern life.',
    ],
    searchCategories: ['Culture', 'Heritage', 'Roots of Dharma', 'Indian Knowledge Systems', 'IKS', 'Stories & Subhashitas'],
    titleKeywords: ['culture', 'dharma', 'heritage', 'temple', 'festival', 'arthashastra', 'subhashita', 'samskriti', 'india', 'indian'],
    aliases: ['indian-culture', 'heritage', 'samskriti'],
    faqs: [
      {
        question: 'What topics are covered in Culture & Heritage?',
        answer:
          'This collection brings together talks, stories, e-books, and documentary courses covering Indian festivals, temple heritage, Arthaśāstra, traditional ethics (Subhashitas), and Indian Knowledge Systems.',
      },
      {
        question: 'How are Digital Sanskrit cultural streams different from structured courses?',
        answer:
          'Digital Sanskrit showcases engaging stories, talks, and audiovisual streams for cultural discovery, while Sanskrit From Home adds structured syllabus progression, quizzes, and certificates.',
      },
      {
        question: 'Are these cultural programs suitable for diaspora families?',
        answer:
          'Yes! All cultural and heritage streams are designed with English accessibility alongside authentic Sanskrit terms for global learners and diaspora households.',
      },
    ],
  },
  'world-of-chants': {
    slug: 'world-of-chants',
    canonicalTitle: 'World of Chants',
    metaTitle: 'World of Chants | Sanskrit Mantras, Stotras & Audio Streaming',
    metaDescription:
      'Stream Vedic mantras, stotras, Sahasranamas, and sacred Sanskrit chants on Digital Sanskrit. Practice accurate pronunciation with Sanskrit From Home.',
    keywords: ['Digital Sanskrit chants', 'Sanskrit stotras streaming', 'Vedic chanting online', 'Sanskrit From Home chanting course'],
    badge: 'Digital Sanskrit Audio & Video • Sacred Chanting',
    introHeading: 'Authentic Vedic Mantras, Stotras & Guided Chanting',
    introParagraphs: [
      'Experience the resonance of Sanskrit chanting with carefully paced recordings of stotras, Vishnu Sahasranama, Lalita Sahasranama, and Vedic suktas curated for Digital Sanskrit listeners.',
      'With Sanskrit From Home, learners can pair attentive listening with line-by-line repetition, Devanagari/IAST script switching, and our AI Speech Recitation Coach for confident, svara-aware practice.',
    ],
    searchCategories: ['World of Chants', 'Chants', 'Stotras'],
    faqs: [
      {
        question: 'Do chanting lessons teach correct pronunciation and rhythm?',
        answer:
          'Yes. Lessons emphasize traditional chandas, pauses (yati), and clear syllable articulation, complemented by interactive script tools in the player.',
      },
      {
        question: 'Can I practice recitation from home?',
        answer:
          'Yes! Use Sanskrit From Home learning tracks along with the Shloka Memorizer and Recitation Coach tools to master verses step by step.',
      },
    ],
  },
  'bhakti-bhava-lahari': {
    slug: 'bhakti-bhava-lahari',
    canonicalTitle: 'Bhakti Bhava Lahari',
    metaTitle: 'Bhakti Bhava Lahari | Devotional Sanskrit Series & Stotrams',
    metaDescription:
      'Stream soulful devotional Sanskrit series, Adi Shankaracharya stotrams, and Bhakti discourses on Digital Sanskrit by Vyoma OTT.',
    keywords: ['Bhakti Bhava Lahari', 'Digital Sanskrit devotional', 'Shankaracharya stotram videos', 'Sanskrit From Home bhakti'],
    badge: 'Digital Sanskrit Devotional • Soulful Streams',
    introHeading: 'Devotional Wisdom, Stotram Expositions & Bhakti Streams',
    introParagraphs: [
      'Bhakti Bhava Lahari gathers deeply moving devotional expositions, stotram series (including Adi Shankaracharya works and classical hymns), and musical meditations for daily listening on Digital Sanskrit.',
      'Each series also highlights lyrical meanings and cultural commentary so students learning Sanskrit From Home appreciate both devotional emotion and linguistic beauty.',
    ],
    searchCategories: ['Bhakti Bhava Lahari', 'Bhakti', 'Devotional'],
    faqs: [
      {
        question: 'What kind of content is featured in Bhakti Bhava Lahari?',
        answer:
          'You will find video and audio series on classical stotrams, devotional poetry, pooja guides, and heart-centered discourses by traditional teachers.',
      },
      {
        question: 'Can I watch Bhakti series offline?',
        answer:
          'Yes, eligible subscription members can save episodes to their Offline Library inside supported apps/browsers.',
      },
    ],
  },
  'language-learning': {
    slug: 'language-learning',
    canonicalTitle: 'Language Learning',
    metaTitle: 'Learn Spoken Sanskrit Online | Sanskrit From Home Courses',
    metaDescription:
      'Master conversational Sanskrit, reading, and writing online with structured Sanskrit From Home courses, quizzes, and certificates on Vyoma OTT.',
    keywords: ['Sanskrit From Home courses', 'learn Sanskrit online', 'spoken Sanskrit certification', 'Digital Sanskrit learning'],
    badge: 'Sanskrit From Home • Structured Courses & Certification',
    introHeading: 'Structured Online Sanskrit Courses from Beginner to Fluency',
    introParagraphs: [
      'Designed specifically for learners pursuing Sanskrit From Home, this track transforms spoken and written Sanskrit into an approachable, step-by-step journey. Build everyday vocabulary, sentence patterns, and listening fluency from your desk or phone.',
      'Combine high-definition lectures on Digital Sanskrit with interactive quizzes, flashcards, AI grammar analysis, and verifiable completion certificates.',
    ],
    searchCategories: ['Language Learning', 'Language', 'Spoken Sanskrit'],
    faqs: [
      {
        question: 'Can complete beginners start learning Sanskrit from home here?',
        answer:
          'Absolutely. Beginner tracks start with conversational phrases, Devanagari script familiarity, and simple everyday dialogues before progressing to literature.',
      },
      {
        question: 'Do Sanskrit language courses offer assessments and certificates?',
        answer:
          'Yes. Courses equipped with graded quizzes issue shareable digital completion certificates once you meet the passing criteria.',
      },
    ],
  },
  'grammar-simplified': {
    slug: 'grammar-simplified',
    canonicalTitle: 'Grammar Simplified',
    metaTitle: 'Sanskrit Vyakarana & Grammar Courses | Sanskrit From Home',
    metaDescription:
      'Learn Sanskrit grammar (Vyakarana), Ashtadhyayi, Sandhi, Samasa, and Vibhakti clearly through Sanskrit From Home courses and AI Grammar Analyzer.',
    keywords: ['Sanskrit From Home grammar', 'Sanskrit Vyakarana course', 'Ashtadhyayi Sandhi Samasa online', 'Sanskrit certification'],
    badge: 'Sanskrit From Home • Vyakarana & Certification',
    introHeading: 'Paninian Grammar, Sandhi & Ashtadhyayi Made Clear',
    introParagraphs: [
      'Unlock the mathematical elegance of Sanskrit Vyakarana with courses tailored for Sanskrit From Home students. From foundational Vibhakti tables and Sandhi rules to Laghusiddhantakaumudi and Ashtadhyayi sutras, complex concepts become intuitive.',
      'Pair your video lessons on Digital Sanskrit with our free interactive AI Sanskrit Grammar & Sandhi Analyzer tool to inspect word roots and breakdowns in real time.',
    ],
    searchCategories: ['Grammar Simplified', 'Grammar', 'Vyakarana', 'Vyakaranam'],
    faqs: [
      {
        question: 'Which grammar topics can I study in Grammar Simplified?',
        answer:
          'Topics range from introductory declensions (Vibhakti) and conjugations (Dhatu) to Sandhi, Samasa, and introductory Ashtadhyayi sutra expositions.',
      },
      {
        question: 'Is there an interactive tool to practice Sandhi and word breakdowns?',
        answer:
          'Yes! Try our AI Grammar & Sandhi Analyzer alongside course episodes to verify roots, stems, and grammatical analysis.',
      },
    ],
  },
  'stories-subhashitas': {
    slug: 'stories-subhashitas',
    canonicalTitle: 'Stories & Subhashitas',
    metaTitle: 'Sanskrit Stories, Panchatantra & Subhashitas Streaming',
    metaDescription:
      'Stream Sanskrit stories, Panchatantra fables, Hitopadesha, and daily Subhashitas on Digital Sanskrit. Enjoy moral tales and learn Sanskrit from home.',
    keywords: ['Digital Sanskrit stories', 'Sanskrit Subhashitas', 'Panchatantra Sanskrit streaming', 'Sanskrit From Home reading'],
    badge: 'Digital Sanskrit Stories • Moral Wisdom & Fables',
    introHeading: 'Classic Sanskrit Fables, Niti Tales & Timeless Subhashitas',
    introParagraphs: [
      'Short, memorable stories have carried Sanskrit wisdom across generations. Stream Panchatantra, Hitopadesha, Birbal, and Subhashita series on Digital Sanskrit across video, audiobook, and e-book formats.',
      'Storytelling makes Sanskrit From Home effortless for learners of all ages—reinforcing vocabulary, natural phrasing, and timeless life lessons in minutes a day.',
    ],
    searchCategories: ['Stories & Subhashitas', 'Stories &amp; Subhashitas', 'Stories', 'Subhashitas'],
    faqs: [
      {
        question: 'Are Stories & Subhashitas good for improving Sanskrit comprehension?',
        answer:
          'Yes. Simple narrative stories and two-line Subhashita verses are among the fastest ways to build intuitive comprehension and daily vocabulary.',
      },
      {
        question: 'Where can I read the Daily Subhashita?',
        answer:
          'A curated Subhashita quote banner with Sanskrit verse, transliteration, and meaning appears directly on the Vyoma homepage.',
      },
    ],
  },
  literature: {
    slug: 'literature',
    canonicalTitle: 'Classical Literature (Kavya)',
    metaTitle: 'Sanskrit Kavya, Kalidasa & Classical Literature Courses',
    metaDescription:
      'Study Kalidasa, Raghuvamsha, Kumarasambhava, Subhashitaratnakosha, and classical Sanskrit Kavya on Digital Sanskrit and Sanskrit From Home.',
    keywords: ['Sanskrit Kavya streaming', 'Kalidasa Sanskrit courses', 'Digital Sanskrit literature', 'Sanskrit From Home Kavya certification'],
    badge: 'Digital Sanskrit & Sanskrit From Home • Classical Kavya',
    introHeading: 'Explore Sanskrit Kavya, Drama & Poetic Masterpieces',
    introParagraphs: [
      'Delve into the expressive brilliance of Sanskrit mahakavyas, natakas, and lyrical poetry on Digital Sanskrit. Follow master teachers unpacking meter, alankara, and deep aesthetic rasa.',
      'Ideal for intermediate and advanced Sanskrit From Home learners seeking structured literary appreciation, annotated e-books, and graded assessments.',
    ],
    searchCategories: ['Literature', 'Sahitya', 'Kavya'],
    faqs: [
      {
        question: 'Do Literature courses require advanced Sanskrit?',
        answer:
          'While basic familiarity helps, many Kavya courses feature anvaya (prose order), word-by-word meanings, and English explanations so intermediate learners can follow comfortably.',
      },
      {
        question: 'Are companion e-books available alongside Kavya lectures?',
        answer:
          'Yes, several classical text tracks pair video discourses with downloadable e-books and verse study guides.',
      },
    ],
  },
  'evergreen-epics-puranas': {
    slug: 'evergreen-epics-puranas',
    canonicalTitle: 'Evergreen Epics & Puranas',
    metaTitle: 'Ramayana, Mahabharata & Puranas Streaming | Digital Sanskrit',
    metaDescription:
      'Stream Evergreen Epics & Puranas—Ramayana, Mahabharata, Bhagavata, and timeless Purana narratives on Digital Sanskrit by Vyoma OTT.',
    keywords: ['Digital Sanskrit epics', 'Ramayana Mahabharata Puranas OTT', 'Puranic stories online', 'Sanskrit From Home epic courses'],
    badge: 'Digital Sanskrit Epics • Ramayana, Mahabharata & Puranas',
    introHeading: 'Evergreen Itihasa & Purana Series for Every Generation',
    introParagraphs: [
      'From the monumental valleys of the Valmiki Ramayana and Mahabharata to inspiring episodes of Srimad Bhagavatam and Puranic lore, stream rich narratives curated on Digital Sanskrit.',
      'Discover dedicated tracks for casual viewing, family storytelling, and in-depth Sanskrit From Home study complete with chapter navigation and community discussions.',
    ],
    searchCategories: ['Evergreen Epics & Puranas', 'Evergreen Epics &amp; Puranas', 'Epics', 'Puranas', 'Ramayana', 'Mahabharata'],
    faqs: [
      {
        question: 'Does this category include both Ramayana and Mahabharata?',
        answer:
          'Yes. You can browse all epic series here or jump directly to dedicated Ramayana (/genre/ramayana) and Mahabharata (/genre/mahabharata) collections.',
      },
      {
        question: 'Can I switch languages or scripts while studying epic texts?',
        answer:
          'Supported courses provide script switching (Devanagari, IAST, regional Indic scripts) and searchable timestamped chapters.',
      },
    ],
  },
  'roots-of-dharma': {
    slug: 'roots-of-dharma',
    canonicalTitle: 'Roots of Dharma',
    metaTitle: 'Roots of Dharma | Sanatana Dharma Philosophy & Values OTT',
    metaDescription:
      'Explore Sanatana Dharma, ethical living, dharmic texts, and foundational values on Digital Sanskrit and Sanskrit From Home.',
    keywords: ['Roots of Dharma', 'Digital Sanskrit dharma', 'Sanatana Dharma videos', 'Sanskrit From Home values courses'],
    badge: 'Digital Sanskrit Philosophy • Values & Ethical Heritage',
    introHeading: 'Foundational Principles of Dharma, Ethics & Meaningful Living',
    introParagraphs: [
      'Roots of Dharma curates authentic discourses on ethical conduct, purusharthas, civic duty, and timeless dharmic texts—bringing clarity to foundational Sanātana principles on Digital Sanskrit.',
      'Designed for reflective learners worldwide studying Sanskrit From Home, these sessions bridge classical scriptural insights with practical modern decision-making.',
    ],
    searchCategories: ['Roots of Dharma', 'Dharma'],
    faqs: [
      {
        question: 'What will I learn in Roots of Dharma?',
        answer:
          'Courses examine dharmic frameworks, classical niti literature, values education (Samskara), and real-world ethical application.',
      },
      {
        question: 'Are subtitles or English explanations provided?',
        answer:
          'Many Roots of Dharma talks are delivered in bilingual or English-accessible formats suitable for global seekers.',
      },
    ],
  },
  iks: {
    slug: 'iks',
    canonicalTitle: 'Indian Knowledge Systems',
    metaTitle: 'Indian Knowledge Systems (IKS) Courses | Sanskrit From Home',
    metaDescription:
      'Explore Indian Knowledge Systems (IKS)—Ayurveda, Arthashastra, astronomy, mathematics, and management—on Digital Sanskrit & Sanskrit From Home.',
    keywords: ['Indian Knowledge Systems courses', 'IKS Sanskrit From Home', 'Digital Sanskrit science heritage', 'Arthashastra Ayurveda online'],
    badge: 'Sanskrit From Home & Digital Sanskrit • IKS Academic Hub',
    introHeading: 'Science, Governance, Mathematics & Heritage in Indian Knowledge Systems',
    introParagraphs: [
      'Aligned with modern academic IKS curricula and lifelong inquiry, explore primary Sanskrit sources on governance (Kautilya’s Arthaśāstra), mathematics, astronomy, Ayurveda, and ecology on Digital Sanskrit.',
      'Universities, educators, and independent scholars using Sanskrit From Home can follow structured modules, review reference texts, and earn course completion certificates.',
    ],
    searchCategories: ['Indian Knowledge Systems', 'IKS'],
    faqs: [
      {
        question: 'Are Indian Knowledge Systems courses aligned with NEP/university IKS study?',
        answer:
          'Yes, our IKS library covers primary texts and modern-relevance overviews ideal for students, educators, and interdisciplinary researchers.',
      },
      {
        question: 'Do I need prior Sanskrit fluency for IKS courses?',
        answer:
          'Most IKS overview series explain key Sanskrit terminology clearly in English so any motivated learner can enroll.',
      },
    ],
  },
  'games-activities': {
    slug: 'games-activities',
    canonicalTitle: 'Games & Activities',
    metaTitle: 'Interactive Sanskrit Games & Shloka Quizzes | Vyoma OTT',
    metaDescription:
      'Play interactive Sanskrit games, memory puzzles, word builders, and shloka challenges on Digital Sanskrit & Sanskrit From Home.',
    keywords: ['interactive Sanskrit games', 'Digital Sanskrit kids games', 'Sanskrit From Home gamified learning', 'Shloka Memorizer game'],
    badge: 'Interactive Learning • Play & Master Sanskrit',
    introHeading: 'Learn Sanskrit Through Play, Quizzes & Interactive Challenges',
    introParagraphs: [
      'Reinforce vocabulary, noun forms, and shloka memory effortlessly with interactive browser games, drag-and-drop word builders, and flashcard decks right inside Digital Sanskrit.',
      'Used alongside structured Sanskrit From Home lessons and our Shloka Memorizer tool, gamified challenges keep learners motivated with streaks and reward coins.',
    ],
    searchCategories: ['Games & Activities', 'Games &amp; Activities', 'Games', 'Game'],
    contentTypes: ['GAME'],
    faqs: [
      {
        question: 'Do Sanskrit games work on phones and tablets?',
        answer:
          'Yes! All interactive games and quizzes run directly in modern mobile and desktop browsers without extra installs.',
      },
      {
        question: 'Are there tools for memorizing verses too?',
        answer:
          'Yes, try the dedicated Shloka Memorizer Game (/tools/shloka-memorizer) to assemble and recite Sanskrit verses word by word.',
      },
    ],
  },
  'game-based-learning': {
    slug: 'game-based-learning',
    canonicalTitle: 'Game-based Learning',
    metaTitle: 'Game-based Learning | Interactive Sanskrit Vocabulary & Culture',
    metaDescription:
      'Explore structured Game-based Learning modules on Vyoma OTT—combining vocabulary builders, cultural starter kits, and guided Sanskrit play.',
    keywords: [
      'Game-based Learning Sanskrit',
      'Sanskrit Vocabulary Builder',
      'Sanskrit From Home interactive learning',
      'Digital Sanskrit gamified modules',
    ],
    badge: 'Interactive Curriculum • Play & Learn Sanskrit',
    introHeading: 'Structured Game-Based Sanskrit Learning Modules',
    introParagraphs: [
      'Build lasting Sanskrit vocabulary and cultural familiarity through guided game-based learning modules designed to teach concepts step by step.',
      'Each module pairs interactive play with structured learning outcomes so learners of all ages progress naturally.',
    ],
    searchCategories: ['Game-based Learning'],
    aliases: ['gblgame-based-learning', 'game based learning'],
    faqs: [
      {
        question: 'How is Game-based Learning different from standalone Sanskrit games?',
        answer:
          'Game-based Learning modules combine structured curriculum topics like vocabulary building and cultural orientation with interactive gameplay, whereas standalone games focus on quick practice challenges.',
      },
      {
        question: 'Who are Game-based Learning modules designed for?',
        answer:
          'They are crafted for children, beginners, and families looking for an engaging, structured entry point into Sanskrit From Home.',
      },
    ],
  },
  kids: {
    slug: 'kids',
    canonicalTitle: 'Sanskrit Kids Academy',
    metaTitle: 'Sanskrit for Kids | Children Stories, Rhymes & Games',
    metaDescription:
      'Fun Sanskrit courses, animated stories, shlokas, rhymes, and interactive games for children on Digital Sanskrit and Sanskrit From Home.',
    keywords: ['Sanskrit for kids', 'children Sanskrit stories games', 'Digital Sanskrit kids', 'Sanskrit From Home children courses'],
    badge: 'Children’s Content • Stories, Rhymes & Shlokas',
    introHeading: 'Joyful Sanskrit Learning, Moral Stories & Games for Children',
    introParagraphs: [
      'Introduce children to Sanskrit naturally through colorful storybooks, easy daily shlokas, value-based animated tales, and interactive puzzles on Digital Sanskrit Kids Academy.',
      'Built for parents guiding Sanskrit From Home, kid-friendly modules nurture cultural confidence, clean pronunciation, and joyful curiosity at an early age.',
    ],
    searchCategories: ['Kids', 'Sanskrit Kids Academy', 'Children'],
    titleKeywords: ['kid', 'children', 'bal', 'panchatantra', 'rhyme', 'junior'],
    faqs: [
      {
        question: 'What age group is Sanskrit Kids Academy designed for?',
        answer:
          'Our children’s stories, action rhymes, and simple shloka modules are crafted for ages 5–14, with parent-friendly audio and visual pacing.',
      },
      {
        question: 'Can kids play interactive Sanskrit games alongside watching stories?',
        answer:
          'Yes! Every child can pair story streams with safe, interactive Sanskrit vocabulary games and memory challenges.',
      },
    ],
  },
  gita: {
    slug: 'gita',
    canonicalTitle: 'Bhagavad Gita',
    metaTitle: 'Bhagavad Gita Chanting, Meaning & Courses | Sanskrit From Home',
    metaDescription:
      'Learn Bhagavad Gita chanting, chapter summaries, and philosophical insights on Digital Sanskrit & Sanskrit From Home with structured modules.',
    keywords: ['Bhagavad Gita Sanskrit course', 'Gita chanting online', 'Sanskrit From Home Gita', 'Digital Sanskrit Gita'],
    badge: 'Digital Sanskrit & Sanskrit From Home • Gita Studies',
    introHeading: 'Chant, Understand & Live the Bhagavad Gita',
    introParagraphs: [
      'Explore all 18 chapters of the Bhagavad Gita through authentic chanting guides, word-by-word grammatical clarity, and timeless commentary on Digital Sanskrit.',
      'Follow progressive Sanskrit From Home tracks designed to help you memorize shlokas accurately, grasp Karma, Bhakti, and Jnana Yoga, and test your understanding.',
    ],
    searchCategories: ['Gita', 'Bhagavad Gita'],
    faqs: [
      {
        question: 'Are Bhagavad Gita chanting courses suitable if I cannot read Devanagari yet?',
        answer:
          'Yes. Guided audio pacing plus multi-script display (Devanagari, IAST, and Indic scripts) make Gita chanting accessible even before mastering Devanagari.',
      },
    ],
  },
  vedanta: {
    slug: 'vedanta',
    canonicalTitle: 'Vedanta & Upanishads',
    metaTitle: 'Vedanta, Upanishads & Shankaracharya Works | Vyoma OTT',
    metaDescription:
      'Study Upanishads, Advaita Vedanta prakarana granthas, and Prashnottara Ratnamalika on Digital Sanskrit & Sanskrit From Home.',
    keywords: ['Vedanta courses online', 'Upanishads Sanskrit study', 'Sanskrit From Home Vedanta', 'Digital Sanskrit philosophy'],
    badge: 'Sanskrit From Home • Philosophy & Self-Inquiry',
    introHeading: 'Upanishads & Classical Vedantic Treatises Explained Clearly',
    introParagraphs: [
      'Journey through foundational Upanishads, prakarana granthas like Bhaja Govindam, Prashnottara Ratnamalika, and Vedantic commentaries curated on Digital Sanskrit.',
      'Ideal for contemplative seekers studying Sanskrit From Home with traditional acharyas.',
    ],
    searchCategories: ['Vedanta', 'Philosophy', 'Upanishad', 'Upanishads'],
    faqs: [
      {
        question: 'What texts are covered in Vedanta & Upanishads?',
        answer:
          'Courses cover introductory prakarana texts, Bhagavad Gita philosophy, and selected Upanishadic expositions guided by experienced teachers.',
      },
    ],
  },
  'shaastra-studies': {
    slug: 'shaastra-studies',
    canonicalTitle: 'Shaastra Studies',
    metaTitle: 'Shaastra Studies | Nyaya, Mimamsa & Tarka Sanskrit Courses',
    metaDescription:
      'Explore deep Sanskrit Shaastra studies—Nyaya, Tarka Sangraha, Mimamsa, and classical commentarial traditions on Sanskrit From Home.',
    keywords: ['Shaastra studies online', 'Sanskrit From Home advanced', 'Nyaya Mimamsa Vyakarana courses', 'Sanskrit certification'],
    badge: 'Sanskrit From Home • Advanced Shaastra Mastery',
    introHeading: 'Classical Shaastra Traditions for Serious Students',
    introParagraphs: [
      'Engage directly with the rigorous analytical heritage of Indian Shaastras—Tarka, Nyaya, Vyakarana, and Vedanta—preserving parampara methodology inside a modern digital classroom.',
      'Tailored for committed Sanskrit From Home learners pursuing mastery and academic rigor.',
    ],
    searchCategories: ['Shaastra Studies', 'Shastra'],
    faqs: [
      {
        question: 'Are Shaastra classes conducted in Sanskrit or English?',
        answer:
          'Advanced Shaastra tracks include both Sanskrit-medium expositions and bilingual introductory series depending on the specific course.',
      },
    ],
  },
};

export const GENRE_ALIAS_TO_SLUG: Record<string, string> = (() => {
  const map: Record<string, string> = {};
  for (const [slug, cfg] of Object.entries(CATEGORY_LANDINGS)) {
    map[slug] = slug;
    map[cfg.canonicalTitle.toLowerCase()] = slug;
    map[cfg.canonicalTitle.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')] = slug;
    for (const cat of cfg.searchCategories) {
      const normalized = cat.toLowerCase().replace(/&amp;/g, '&').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
      if (normalized) map[normalized] = slug;
    }
    for (const alias of cfg.aliases || []) {
      map[alias.toLowerCase()] = slug;
    }
  }
  map['evergreen-epics-&-puranas'] = 'evergreen-epics-puranas';
  map['stories-&-subhashitas'] = 'stories-subhashitas';
  map['games-&-activities'] = 'games-activities';
  map['indian-knowledge-systems'] = 'iks';
  map['bhagavad-gita'] = 'gita';
  return map;
})();

export function resolveCategoryLanding(rawSlug: string): {
  decoded: string;
  normalizedKey: string;
  config: CategoryLandingConfig | null;
} {
  let decoded = rawSlug;
  try {
    decoded = decodeURIComponent(rawSlug);
  } catch {
    decoded = rawSlug;
  }
  const cleanText = decoded.replace(/&amp;/g, '&').trim();
  const normalizedKey = cleanText
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

  const mappedSlug =
    GENRE_ALIAS_TO_SLUG[cleanText.toLowerCase()] ||
    GENRE_ALIAS_TO_SLUG[normalizedKey] ||
    (CATEGORY_LANDINGS[normalizedKey] ? normalizedKey : '');

  return {
    decoded: cleanText,
    normalizedKey,
    config: mappedSlug ? CATEGORY_LANDINGS[mappedSlug] : null,
  };
}

export interface MediaHubConfig {
  contentType: 'VIDEO' | 'EBOOK' | 'AUDIOBOOK' | 'PODCAST' | 'GAME';
  path: string;
  metaTitle: string;
  metaDescription: string;
  keywords: string[];
  heading: string;
  subtitle: string;
  introParagraphs: string[];
  faqs: FAQItem[];
}

export const MEDIA_HUB_CONFIGS: Record<'VIDEO' | 'EBOOK' | 'AUDIOBOOK' | 'PODCAST' | 'GAME', MediaHubConfig> = {
  VIDEO: {
    contentType: 'VIDEO',
    path: '/video',
    metaTitle: 'Popular Sanskrit Videos & Streaming Series | Digital Sanskrit',
    metaDescription:
      'Stream popular Sanskrit videos, epics, bhajans, Upanyasas, and structured video courses on Digital Sanskrit & Sanskrit From Home.',
    keywords: [
      'Digital Sanskrit videos',
      'Sanskrit video streaming OTT',
      'Sanskrit From Home video courses',
      'Ramayana Mahabharata videos',
    ],
    heading: 'Popular Videos & Courses',
    subtitle:
      'Stream high-definition Sanskrit series, Ramayana & Mahabharata discourses, stotra classes, and structured certification courses.',
    introParagraphs: [
      'Explore our flagship Digital Sanskrit video library featuring HD lectures, devotional expositions, epic storytelling, and traditional scholar sessions streamed seamlessly on any screen.',
      'Ready to learn step by step? Many video series anchor our Sanskrit From Home curriculum with multi-episode syllabi, study notes, quizzes, and certificates.',
    ],
    faqs: [
      {
        question: 'Can I stream Sanskrit video courses on mobile, tablet, and desktop?',
        answer:
          'Yes, all Digital Sanskrit video courses adapt to mobile, tablet, and desktop viewports with adaptive playback and resume-from-last-timestamp progress sync.',
      },
      {
        question: 'Do video courses come with downloadable study materials or certificates?',
        answer:
          'Many courses include companion notes, downloadable assets, and end-of-course quizzes awarding verified certificates under Sanskrit From Home.',
      },
      {
        question: 'How do Gold and Platinum plans differ for video streaming?',
        answer:
          'Free tier unlocks selected introductory series, Gold unlocks full streaming across the catalog, and Platinum adds premium exclusive collections, offline access, and AI practice features.',
      },
    ],
  },
  EBOOK: {
    contentType: 'EBOOK',
    path: '/ebook',
    metaTitle: 'Sanskrit E-Books, Stotra PDFs & Study Texts | Digital Sanskrit',
    metaDescription:
      'Read and explore Sanskrit e-books, Ramayana editions, Amarakosha, Ashtadhyayi guides, and illustrated manuscripts on Digital Sanskrit.',
    keywords: [
      'Sanskrit e-books online',
      'Digital Sanskrit library',
      'Sanskrit PDF study materials',
      'Sanskrit From Home study texts',
    ],
    heading: 'Must Read E-Books',
    subtitle:
      'Access curated Sanskrit e-books, illustrated epic editions, grammar manuals, and bilingual textual study readers.',
    introParagraphs: [
      'Browse a rich Digital Sanskrit reading room of classical texts, Ramayana Kanda readers, Ashtadhyayi guides, Amarakosha vocabulary books, and children’s storybooks.',
      'Every e-book pairs effortlessly with Sanskrit From Home courses—giving self-paced learners clean typography, script clarity, and lasting reference material.',
    ],
    faqs: [
      {
        question: 'Can I read Sanskrit e-books directly inside the browser?',
        answer:
          'Yes. Our interactive reader renders high-resolution Sanskrit e-books directly on the Watch page across desktop and mobile devices.',
      },
      {
        question: 'Are bilingual Sanskrit + English e-books included?',
        answer:
          'Yes, many titles include Devanagari verses alongside transliteration and English translations for effortless comprehension from home.',
      },
    ],
  },
  AUDIOBOOK: {
    contentType: 'AUDIOBOOK',
    path: '/audiobook',
    metaTitle: 'Sanskrit Audiobooks & Spoken Chanting | Digital Sanskrit',
    metaDescription:
      'Listen to immersive Sanskrit audiobooks, Ramayana recitals, stotras, and narrative wisdom on Digital Sanskrit by Vyoma OTT.',
    keywords: [
      'Sanskrit audiobooks streaming',
      'Digital Sanskrit audio library',
      'listen Sanskrit stories stotras',
      'Sanskrit From Home listening practice',
    ],
    heading: 'Immersive Audio Books',
    subtitle:
      'Listen anywhere to spoken Sanskrit stories, classical teachings, traditional chanting, and narrative translations.',
    introParagraphs: [
      'Turn daily commutes or quiet mornings into immersive learning with Digital Sanskrit audiobooks—from sacred stotra recitals and narrative epics to guided Sanskrit storytelling.',
      'Focused listening strengthens pronunciation rhythm and vocabulary retention for every Sanskrit From Home learner.',
    ],
    faqs: [
      {
        question: 'Can I continue listening while browsing other parts of Vyoma OTT?',
        answer:
          'Yes. Audio playback supports seamless player controls and persistent mini-player listening while you navigate the catalog.',
      },
      {
        question: 'Are audiobooks suitable for children and beginners?',
        answer:
          'Yes, the collection includes gentle narrative audiobooks and clear Sanskrit recitals crafted for learners of every age.',
      },
    ],
  },
  PODCAST: {
    contentType: 'PODCAST',
    path: '/podcast',
    metaTitle: 'Sanskrit Audiobooks & Podcasts | Digital Sanskrit Discussions',
    metaDescription:
      'Listen to scholar podcasts, Sanskrit discussions, cultural insights, and audio capsules on Digital Sanskrit by Vyoma OTT.',
    keywords: [
      'Sanskrit podcasts online',
      'Digital Sanskrit audio talks',
      'Sanskrit scholars discussions',
      'Sanskrit From Home audio series',
    ],
    heading: 'Audiobooks & Podcasts',
    subtitle:
      'Tune into scholar roundtables, cultural talks, audiobooks, and episodic Sanskrit knowledge capsules.',
    introParagraphs: [
      'Stay connected to authentic Sanskrit scholarship through bite-sized reflections, author conversations, and thematic discussions curated on Digital Sanskrit.',
      'Each episode blends cultural storytelling with practical insights for students exploring Sanskrit From Home.',
    ],
    faqs: [
      {
        question: 'What topics do Vyoma podcasts cover?',
        answer:
          'Episodes cover Sanskrit literary appreciation, dharmic values, festival symbolism, epic insights, and interviews with scholars.',
      },
      {
        question: 'Do I need a paid plan to listen to podcasts?',
        answer:
          'Many introductory podcast and audio episodes are free to stream, while full archives are unlocked with Gold and Platinum plans.',
      },
    ],
  },
  GAME: {
    contentType: 'GAME',
    path: '/game',
    metaTitle: 'Interactive Sanskrit Games & Learning Activities | Vyoma OTT',
    metaDescription:
      'Play interactive Sanskrit games, memory puzzles, word activities, and shloka challenges to learn Sanskrit from home joyfully.',
    keywords: [
      'Sanskrit learning games',
      'interactive Sanskrit activities',
      'Sanskrit From Home for kids',
      'Digital Sanskrit games',
    ],
    heading: 'Interactive Games',
    subtitle:
      'Practice Sanskrit vocabulary, shlokas, and concepts through gamified browser activities and interactive challenges.',
    introParagraphs: [
      'Learning becomes memorable through active play. Explore word-matching puzzles, climb-the-summit quizzes, and interactive Sanskrit challenges crafted for kids and adults alike.',
      'Combine these games with structured Sanskrit From Home lessons and our Shloka Memorizer Game to earn coins and maintain your daily study streak.',
    ],
    faqs: [
      {
        question: 'Are these Sanskrit games fun for both kids and adults?',
        answer:
          'Yes! While children love the colorful challenges and badges, adults also use them to reinforce Vibhakti, vocabulary, and shloka recall.',
      },
      {
        question: 'Where can I play the Shloka Memorizer activity?',
        answer:
          'Visit Tools → Shloka Memorizer (/tools/shloka-memorizer) for daily shuffled word-block shloka practice.',
      },
    ],
  },
};

export function buildCourseWatchFaqs(course: {
  title: string;
  category?: string | null;
  contentType?: string | null;
  accessLevel?: string | null;
}): FAQItem[] {
  const cleanTitle = course.title.replace(/&amp;/g, '&').trim();
  const typeLabel = (course.contentType || 'VIDEO').toLowerCase();
  const access = (course.accessLevel || 'FREE').toUpperCase();
  const catLabel = course.category?.replace(/&amp;/g, '&').trim() || 'Sanskrit';

  return [
    {
      question: `How can I watch or access "${cleanTitle}"?`,
      answer:
        access === 'FREE'
          ? `"${cleanTitle}" is available free on Digital Sanskrit by Vyoma OTT. Create a free account or sign in to stream this ${typeLabel} series anytime across web and mobile.`
          : `"${cleanTitle}" is part of our ${access} access collection in ${catLabel}. Sign in with an active Gold or Platinum membership—or unlock it directly if individual access is enabled.`,
    },
    {
      question: `What tools support studying "${cleanTitle}" from home?`,
      answer:
        'Learners practicing Sanskrit From Home can switch scripts (Devanagari, IAST, and Indic scripts where enabled), save timestamped study notes, and use Vyoma’s AI Grammar Analyzer and Shloka Memorizer alongside lessons.',
    },
    {
      question: `Can I earn a certificate or track progress for "${cleanTitle}"?`,
      answer:
        'Your lesson watch progress syncs automatically to your Vyoma profile, and courses with assessments let eligible learners complete quizzes to earn verifiable certificates.',
    },
  ];
}
