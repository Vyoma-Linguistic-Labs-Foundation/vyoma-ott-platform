/**
 * Pure Knowledge Retrieval Engine for Vyoma AI Bot / Vyoma Guru.
 * Used as the primary zero-key responder AND fallback when Gemini API is unavailable.
 */

export interface KnowledgeCourse {
  id: string;
  title: string;
  description?: string | null;
  category?: string | null;
  contentType?: string | null;
  accessLevel?: string | null;
  price?: number | null;
  priceUSD?: number | null;
  _count?: { episodes?: number };
}

export interface KnowledgeFaq {
  question: string;
  answer: string;
}

export interface KnowledgeEngineData {
  bundles?: Array<{ title: string; price?: number | null; description?: string | null }>;
  customPages?: Array<{ title: string; slug: string; content: string }>;
  coinValues?: {
    registration: string;
    profile: string;
    video: string;
    course: string;
  };
  contactInfo?: {
    phone: string;
    whatsapp: string;
    email: string;
  };
  videoContext?: { courseTitle: string; episodeTitle: string };
  supportEmail?: string;
  supportPhone?: string;
}

export function cleanCourseSummary(raw?: string | null, maxLen = 115): string {
  if (!raw) return 'Comprehensive Sanskrit curriculum.';
  const plain = raw
    .replace(/<[^>]*>/g, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&rsquo;|&#8217;/gi, "'")
    .replace(/&ldquo;|&rdquo;|&quot;/gi, '"')
    .replace(/\s+/g, ' ')
    .trim();
  if (!plain) return 'Comprehensive Sanskrit curriculum.';
  return plain.length > maxLen ? `${plain.slice(0, maxLen).trimEnd()}...` : plain;
}

export function resolveBuiltInBotReply(
  msg: string,
  courses: KnowledgeCourse[],
  faqs: KnowledgeFaq[],
  customDirective: string,
  extraData?: KnowledgeEngineData
): string {
  const query = msg.toLowerCase().trim();
  const rawTokens = query.replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter((w) => w.length > 1);
  const stopWords = new Set([
    'what', 'which', 'where', 'when', 'who', 'how', 'why', 'can', 'could', 'would', 'should',
    'the', 'this', 'that', 'with', 'from', 'have', 'does', 'your', 'about', 'some', 'please',
    'tell', 'want', 'need', 'see', 'show', 'view', 'open', 'find', 'give', 'like', 'know',
    'get', 'page', 'link', 'here', 'policy', 'policies', 'course', 'courses', 'class', 'classes',
    'lesson', 'lessons', 'available', 'list',
  ]);
  const meaningfulTokens = rawTokens.filter((w) => !stopWords.has(w));
  const supportEmail = extraData?.supportEmail || 'support@vyomalabs.in';
  const supportPhone = extraData?.supportPhone || '+91 94800 50000';

  let intro = '';
  if (customDirective) {
    intro += `*Super Admin Directive:* "${customDirective}"\n\n`;
  }

  // 1. Current Video Context Interception
  if (
    extraData?.videoContext &&
    (query.includes('this') ||
      query.includes('episode') ||
      query.includes('video') ||
      query.includes('explain') ||
      query.includes('here') ||
      query.includes('lesson'))
  ) {
    const vc = extraData.videoContext;
    return (
      intro +
      `Namaste! 🙏 You are currently studying **${vc.episodeTitle}** from **${vc.courseTitle}**.\n\n` +
      `- Use the **Flashcard Tab** in the player sidebar to save and review Sanskrit vocabulary.\n` +
      `- Want to study with peers? Click **Study Room** to launch a live synchronized session.\n` +
      `- Completed this module? You will earn **${extraData.coinValues?.video || '2'} Sanskrit Coins** automatically towards your next reward!`
    );
  }

  // 2. Policy, Privacy, Children's Safety, Terms & Refund Inquiries (Check BEFORE generic FAQ/Course text search!)
  if (
    /\b(child|children|kid|kids|minor|minors)\b.*\b(polic\w*|privacy|rule\w*|safety|consent|guideline\w*|protect\w*)\b|\b(polic\w*|privacy)\b.*\b(child|children|kid|kids|minor|minors)\b/i.test(
      query
    )
  ) {
    return (
      intro +
      `### 🛡️ Children's Privacy Policy (Sanskrit Kids Academy)\n\n` +
      `We take minor safety seriously across our platform:\n\n` +
      `- **Parental Supervision**: Accounts for learners under 18 (such as Sanskrit Kids Academy) must be created, authorized, and supervised by a parent or legal guardian.\n` +
      `- **No Unconsented Tracking**: We do not knowingly collect personal tracking data from children under 18 without parental consent.\n` +
      `- **Immediate Erasure**: Parents may contact us anytime at [${supportEmail}](mailto:${supportEmail}) to review or delete a child's data immediately.\n\n` +
      `👉 Read the full clause in [Children's Privacy Policy (Section 14)](/privacy-policy#section-14) or view our complete [Privacy Policy](/privacy-policy).`
    );
  }

  if (/\b(refund\w*|cancel\w*|money back|return policy|delivery policy|shipping)\b/i.test(query)) {
    return (
      intro +
      `### 🔄 Refund, Cancellation & Digital Delivery Policy\n\n` +
      `Here is how Vyoma protects every learner subscription:\n\n` +
      `- **30-Day Full Refund Guarantee**: Paid subscribers can request a 100% refund within **30 days** of their first subscription if not satisfied — simply email [${supportEmail}](mailto:${supportEmail}) with your order details.\n` +
      `- **Processing Timeline**: Approved refunds are initiated back to your original payment method within **10 working days**.\n` +
      `- **Cancellations**: Duplicate or accidental orders can be requested within **12 hours** prior to content access.\n` +
      `- **100% Digital Delivery**: Courses, e-books, and audiobooks unlock instantly with zero shipping fees.\n\n` +
      `👉 Read full details on the [Refund & Cancellation Policy Page](/shipping-and-cancellation-and-refund-policy).`
    );
  }

  if (/\b(privacy|dpdp|data protection|cookie\w*|grievance officer|dpo)\b/i.test(query)) {
    return (
      intro +
      `### 🔒 Data Protection & Privacy Policy\n\n` +
      `Vyoma Linguistic Labs Foundation protects your data under India's **DPDP Act, 2023** and **IT Act, 2000**:\n\n` +
      `- **Zero Data Sale**: We never sell, rent, or trade your personal information.\n` +
      `- **Strong Security**: All traffic uses 256-bit TLS encryption and passwords are cryptographically hashed.\n` +
      `- **Your Rights**: Request access, correction, consent withdrawal, or permanent account deletion anytime.\n\n` +
      `👉 Read the complete [Privacy Policy](/privacy-policy).`
    );
  }

  if (/\b(terms|conditions|tos|user agreement|eula|legal|policies|policy)\b/i.test(query)) {
    return (
      intro +
      `### 📜 Vyoma Policies & Legal Guidelines\n\n` +
      `You can review all official Vyoma platform policies here:\n\n` +
      `- [Privacy Policy](/privacy-policy) (including [Children's Privacy Section 14](/privacy-policy#section-14))\n` +
      `- [Terms & Conditions](/terms-and-conditions) (account rules, licensing & 30-Day Guarantee)\n` +
      `- [Refund & Cancellation Policy](/shipping-and-cancellation-and-refund-policy)\n` +
      `- [OTT 2.0 User Guide & FAQ](/faq)`
    );
  }

  // 3. Custom Super Admin FAQs Matcher (Exact & Overlap Scoring)
  if (faqs && faqs.length > 0) {
    let bestFaq: KnowledgeFaq | null = null;
    let highestFaqScore = 0;

    for (const faq of faqs) {
      const qTokens = faq.question
        .toLowerCase()
        .replace(/[^a-z0-9\s]/g, ' ')
        .split(/\s+/)
        .filter((w: string) => w.length > 2 && !stopWords.has(w));
      if (qTokens.length === 0) continue;

      let score = 0;
      if (faq.question.toLowerCase().includes(query) || query.includes(faq.question.toLowerCase())) {
        score += 50;
      }
      for (const t of meaningfulTokens) {
        if (qTokens.includes(t)) score += 15;
      }

      if (score > highestFaqScore && score >= 15) {
        highestFaqScore = score;
        bestFaq = faq;
      }
    }

    if (bestFaq) {
      return intro + `**${bestFaq.question}**\n\n${bestFaq.answer}`;
    }
  }

  // 4. Greetings & Courtesy
  const greetings = ['hi', 'hello', 'namaste', 'namaskar', 'pranam', 'hey', 'greetings', 'hari om', 'shubhodaya'];
  if (greetings.includes(query) || (rawTokens.length <= 2 && greetings.some((g) => query.includes(g)))) {
    return (
      intro +
      `Namaste! 🙏 I am **Vyoma Guru**, your personal guide for the Vyoma Sanskrit OTT platform.\n\n` +
      `Here is what I can assist you with:\n` +
      `- **Explore Courses**: Ask for recommendations on Grammar, Ramayana, Gita, Stotras, E-books, or Kids courses.\n` +
      `- **Getting Started**: Ask **"How to use content?"** or **"OTT 2.0 User Guide"**.\n` +
      `- **Policies & Refunds**: Ask about **Privacy Policy**, **Child Policy**, **Terms**, or **Refunds**.\n` +
      `- **Study Tools**: Ask about **Study Rooms**, **Leitner Flashcards**, or **Practice Tools**.\n` +
      `- **Rewards & Certificates**: Ask how to earn **Sanskrit Coins** or **Verify Certificates**.\n\n` +
      `What would you like assistance with today?`
    );
  }

  // 5. Forgot Password / Password Reset Assistance
  if (
    /forgot.*password|forg[oe]t?en.*password|forgern|forgon|lost.*password|reset.*password|cant.*remember.*password|change.*password/i.test(
      query
    )
  ) {
    return (
      intro +
      `### 🔑 How to Reset or Recover Your Password\n\n` +
      `If you have forgotten your password, follow these steps:\n\n` +
      `1. **Go to Forgot Password**: Visit the [Forgot Password Page](/forgot-password) (or click *Forgot Password?* on [Sign In](/login)).\n` +
      `2. **Enter Your Email**: Type your registered email address and click **Send Reset Link**.\n` +
      `3. **Check Your Inbox**: Look for the reset link within 1–2 minutes (also check **Spam / Junk**).\n` +
      `4. **Set New Password**: Click the email link to create your new password.\n\n` +
      `*Already signed in?* Update your password anytime at [Change Password](/change-password).`
    );
  }

  // 6. Plan Not Activated / Payment Deducted / Subscription Pending
  if (
    /(plan|subscription|gold|platinum).*not.*(activ|work|show)|paid.*not.*(activ|work|show)|not.*activ[ae]ted|money.*deducted|amount.*deducted|charged.*free|payment.*failed|payment.*done.*free/i.test(
      query
    )
  ) {
    const ci = extraData?.contactInfo || { phone: supportPhone, whatsapp: supportPhone, email: supportEmail };
    const cleanWa = ci.whatsapp.replace(/[^0-9]/g, '');

    return (
      intro +
      `### 🛡️ Subscription Activation Help & Assurance\n\n` +
      `If your payment was deducted, your plan and funds are safe:\n\n` +
      `1. **Refresh Your Session**: Log out and back in, or hard refresh (**Ctrl + F5**) to reload your membership tier.\n` +
      `2. **Check Payment History**: Razorpay UPI/Netbanking webhooks usually clear in 1–2 minutes. Check [Profile & Invoices](/profile#invoices).\n` +
      `3. **Priority Support**: If still inactive after 5 minutes, send your registered email & Payment ID:\n` +
      `- 💬 **WhatsApp**: [Chat Directly on WhatsApp](https://wa.me/${cleanWa})\n` +
      `- 📧 **Email**: [${ci.email}](mailto:${ci.email})\n` +
      `- 📞 **Phone**: **${ci.phone}**`
    );
  }

  // 7. How to Login / Sign In / Registration Assistance
  if (
    /how to (login|sign in|log in|register|create account|signup)|cant.*login|cannot.*login|login.*(issue|problem|error)|sign in.*(problem|issue)|old portal|migrat/i.test(
      query
    )
  ) {
    return (
      intro +
      `### 🚪 How to Sign In or Migrate from the Old Portal\n\n` +
      `1. **Sign In**: Go to the [Sign In Page](/login) using your registered email/password or **Sign In with Google**.\n` +
      `2. **Migrating from Old Vyoma Portal?**: Enter your previous email on [Forgot Password](/forgot-password) to set an OTT 2.0 password — all courses & plans stay linked.\n` +
      `3. **New Account**: Sign up in seconds at the [Registration Page](/register).\n\n` +
      `👉 Step-by-step migration help is on the [OTT 2.0 User Guide](/faq#migration-guide).`
    );
  }

  // 8. Offline Downloads (Videos, E-books, Audio)
  if (/offline|download.*(video|ebook|e-book|book|course|audio)/i.test(query)) {
    return (
      intro +
      `### 📥 In-App Offline Downloads\n\n` +
      `Signed-in learners can save eligible **Videos, Audio/Podcasts, and E-books** for offline access right inside the browser:\n\n` +
      `- Open any eligible course page and click **Download Offline** below the player (interactive online Games cannot be downloaded).\n` +
      `- Access your saved library anytime at [Offline Library](/offline) or [Profile Offline Library](/profile#offline).`
    );
  }

  // 9. How to Use Content / User Guide
  if (
    /how to (use|watch|learn|navigate|start|access).*content|how (does it work|to start|to use)|where to start|getting started|how.*watch.*video|how.*use.*platform|user guide|\bfaq\b/i.test(
      query
    )
  ) {
    return (
      intro +
      `### 🎓 How to Use Vyoma Sanskrit OTT (Quick Start)\n\n` +
      `1. **Browse Library**: Open [Explore Hub](/explore) or pick a channel (**Videos**, **E-Books**, **Audiobooks**, **Podcasts**, **Games**).\n` +
      `2. **Study & Watch**: Open any title to stream HD lessons, read interactive e-books, toggle audio mode, or adjust speed.\n` +
      `3. **Practice Tools**: Use **Study Notes**, **Flashcards**, and **Practice** tools (**Grammar Analyzer** & **Shloka Memorizer**).\n` +
      `4. **Earn Certificates**: Complete assessments to unlock verifiable certificates.\n\n` +
      `👉 Read the complete [OTT 2.0 User Guide & FAQ](/faq).`
    );
  }

  // 10. Video Playback & Technical Troubleshooting
  if (/video.*not.*(play|load|work)|black.*screen|buffering|stuck|blank.*screen|audio.*not.*work|error.*playing|cant.*play/i.test(query)) {
    return (
      intro +
      `### ⚙️ Video & Playback Troubleshooting\n\n` +
      `1. **Internet Speed**: Ensure at least 2–5 Mbps connection stability.\n` +
      `2. **Ad-Blockers**: Pause aggressive ad-blockers if media segments are blocked.\n` +
      `3. **Cache Refresh**: Try reloading or opening in an Incognito/Private window.\n\n` +
      `Need help with a specific title? Reach us in the **Contact Tab** or email [${supportEmail}](mailto:${supportEmail}).`
    );
  }

  // 11. Voucher & Discount Coupon Assistance
  if (/voucher.*not.*(work|apply|valid)|coupon.*(error|invalid|not work)|cant.*redeem/i.test(query)) {
    return (
      intro +
      `### 🎟️ Voucher & Coupon Redemption Tips\n\n` +
      `1. **No Extra Spaces**: Paste the code cleanly without leading/trailing spaces.\n` +
      `2. **Exact Casing**: Enter uppercase letters and numbers as shown in your voucher email.\n` +
      `3. **Redeem Here**: Activate gift passes at [Redeem Gift Code](/redeem).\n\n` +
      `Need help? Email [${supportEmail}](mailto:${supportEmail}) with your voucher code.`
    );
  }

  // 12. Sanskrit Coins & Gamification Engine
  if (/\b(coin|coins|reward|rewards|xp|point|points|wallet|streak|milestone|earn)\b/i.test(query)) {
    const c = extraData?.coinValues || { registration: '50', profile: '30', video: '2', course: '10' };
    return (
      intro +
      `### 🪙 Vyoma Sanskrit Coins & Rewards\n\n` +
      `Earn coins automatically as you learn:\n\n` +
      `- **Welcome Bonus**: **+${c.registration} Coins** on registration\n` +
      `- **Profile Completion**: **+${c.profile} Coins** for completing your bio & avatar\n` +
      `- **Lesson Progress**: **+${c.video} Coins** per module completed\n` +
      `- **Course Completion**: **+${c.course} Coins** when finishing an entire course\n\n` +
      `💰 View and redeem coins anytime in your [Learner Wallet](/profile#wallet).`
    );
  }

  // 13. Multiplayer Study Rooms
  if (/study room|study rooms|multiplayer|watch together|group study|sync|live room/i.test(query)) {
    return (
      intro +
      `### 👥 Multiplayer Study Rooms\n\n` +
      `Study together in real time with synced playback and live discussion chat:\n\n` +
      `- Open any lesson in the player and click **Study Room**.\n` +
      `- Copy and share the unique invite link so friends can join synchronously.\n\n` +
      `Pick any lesson from the [Explore Hub](/explore) to start a room!`
    );
  }

  // 14. Leitner Flashcards
  if (/flashcard|flashcards|leitner|vocabulary|vocab|memoriz|memory box|\bcard\b/i.test(query)) {
    return (
      intro +
      `### 🗂️ Leitner Spaced-Repetition Flashcards\n\n` +
      `Review Sanskrit vocabulary with our 5-Box Leitner memory deck:\n\n` +
      `- Cards advance from Box 1 to Box 5 as you master them.\n` +
      `- Practice anytime in [Flashcard Memory Studio](/profile/flashcards) or inside the player sidebar.`
    );
  }

  // 15. Verify Certificates vs Earn Certificates
  if (/verify.*cert|cert.*verify|check.*cert|authenticity.*cert/i.test(query)) {
    return (
      intro +
      `### 🏆 Verify Vyoma Certificates\n\n` +
      `Confirm the authenticity of any Vyoma completion certificate using its unique serial code (e.g., VYOMA-CERT-XXXX):\n\n` +
      `- 👉 [Open Certificate Verification Portal](/certificate/verify)\n` +
      `- 👉 Signed-in learners can also view all earned certificates on [Profile Certificates](/profile#certificates).`
    );
  }

  if (/\b(cert|certificate|certificates|quiz|quizzes|exam|score|passing|pass)\b/i.test(query)) {
    return (
      intro +
      `### 📜 Accredited Sanskrit Certificates\n\n` +
      `Earn verifiable **Certificates of Completion**:\n\n` +
      `- Complete the module and score **50% or higher** on the course quiz.\n` +
      `- Your printable certificate with a unique serial code is issued immediately.\n` +
      `- View your certificates on [Profile Certificates](/profile#certificates) or verify any code at [Verify Certificates](/certificate/verify).`
    );
  }

  // 16. Sanskrit Tools (Grammar Analyzer & Shloka Memorizer)
  if (/grammar|sandhi|analyzer|split|dhatu|pratipadika|subhashita|verse|shloka|quote|vibhakti|practice/i.test(query)) {
    return (
      intro +
      `### 🕉️ Sanskrit Practice & Analysis Tools\n\n` +
      `Explore our built-in Sanskrit learning tools:\n\n` +
      `- [Sanskrit Grammar Analyzer](/tools/grammar-analyzer): Vibhakti, Dhatu, Pratipadika & Sandhi analysis\n` +
      `- [Shloka Memorizer](/tools/shloka-memorizer): Guided verse memorization game & practice\n` +
      `- **Quick Access**: Open the **Practice Tab** right inside this floating widget!`
    );
  }

  // 17. Subscriptions, Pricing & Bundles
  if (
    /\b(sub|subscription|subscriptions|tier|tiers|price|pricing|cost|fee|plan|plans|gold|platinum|upgrade|annual|yearly|monthly)\b/i.test(
      query
    )
  ) {
    let bundlesText = '';
    if (extraData?.bundles && extraData.bundles.length > 0) {
      bundlesText =
        `\n\n**Featured Value Bundles:**\n` +
        extraData.bundles
          .slice(0, 3)
          .map((b) => `- **${b.title}**: ₹${b.price} — ${cleanCourseSummary(b.description, 80)}`)
          .join('\n');
    }

    return (
      intro +
      `### 💎 Platform Subscription Plans\n\n` +
      `- **Free Path**: Access introductory free courses, e-books, and trailers.\n` +
      `- **Gold Plan**: Full access to standard courses, podcasts, audiobooks, and study tools.\n` +
      `- **Platinum Plan**: Everything in Gold plus exclusive series, e-books, games, and full platform access.\n` +
      `- **Annual Savings**: Save **15%** with yearly plans (plus our **30-Day Full Refund Guarantee**)!${bundlesText}\n\n` +
      `👉 Compare pricing and subscribe on the [Subscription Page](/subscribe).`
    );
  }

  // 18. Gifting Wisdom & Subscription Vouchers
  if (/\b(gift|gifts|voucher|vouchers|present|donate|sponsor)\b/i.test(query)) {
    return (
      intro +
      `### 🎁 Gift Sanskrit Subscriptions\n\n` +
      `Share Sanskrit learning with friends and family worldwide:\n\n` +
      `- Send digital Gold or Platinum membership e-cards via [Gift Subscriptions](/gift).\n` +
      `- Recipients activate their code anytime at [Redeem Gift Code](/redeem).`
    );
  }

  // 19. Customer Support & Contact Helpdesk
  if (/\b(contact|support|helpdesk|phone|whatsapp|email|call|reach|address|office|admin)\b/i.test(query)) {
    const ci = extraData?.contactInfo || { phone: supportPhone, whatsapp: supportPhone, email: supportEmail };
    const cleanWa = ci.whatsapp.replace(/[^0-9]/g, '');
    return (
      intro +
      `### 📞 Vyoma Sanskrit Helpdesk & Support\n\n` +
      `- **Phone Support**: **${ci.phone}**\n` +
      `- **WhatsApp Direct**: [Chat on WhatsApp](https://wa.me/${cleanWa})\n` +
      `- **Email Support**: [${ci.email}](mailto:${ci.email})\n\n` +
      `You can also switch to the **Contact Tab** above for 1-click contact options!`
    );
  }

  // 20. Account & Navigation Quick-Links
  if (/password|reset|profile|account|login|sign in|register|signup|invoice|email pref/i.test(query)) {
    return (
      intro +
      `### 🧭 Account & Navigation Essentials\n\n` +
      `- [Learner Profile & Bio](/profile): Manage details, coins, offline downloads & invoices\n` +
      `- [Email Preferences](/profile#email-preferences): Choose whether to receive offer & new-course emails\n` +
      `- [Learning Progress](/progress): Track completed courses and quizzes\n` +
      `- [Explore Hub](/explore): Search and filter the full Sanskrit catalog`
    );
  }

  // 21. Broad "What courses / list courses" prompt
  if (/what.*(courses|content|offer)|list.*courses|show.*courses|browse.*courses|all courses/i.test(query)) {
    const featured = courses
      .slice(0, 4)
      .map((c) => {
        const epCount = c._count?.episodes ?? 0;
        const unitLabel = epCount > 0 ? ` (${epCount} ${epCount === 1 ? 'lesson' : 'lessons'})` : '';
        return `- [${c.title.replace(/&amp;/g, '&')}](/watch/${c.id})${unitLabel} — ${c.category || 'Sanskrit'}`;
      })
      .join('\n');

    return (
      intro +
      `### 📚 Explore the Vyoma Sanskrit Library\n\n` +
      `Browse our library across 5 formats: [Videos](/video), [E-Books](/ebook), [Audiobooks](/audiobook), [Podcasts](/podcast), and [Games](/game).\n\n` +
      `**Featured Titles:**\n${featured || '- Browse the full catalog in [Explore Hub](/explore)'}\n\n` +
      `🔎 Search all titles anytime on the [Explore Hub](/explore).`
    );
  }

  // 22. Dynamic Multi-Factor Course Search Engine (requires strong token match, not stray generic words)
  if (courses && courses.length > 0 && meaningfulTokens.length > 0) {
    const scoredCourses = courses
      .map((c) => {
        let score = 0;
        const titleLower = c.title.toLowerCase();
        const descLower = cleanCourseSummary(c.description, 500).toLowerCase();
        const catLower = (c.category || '').toLowerCase();

        if (titleLower === query) score += 100;
        else if (titleLower.includes(query)) score += 50;
        else if (query.includes(titleLower)) score += 40;

        for (const token of meaningfulTokens) {
          if (token.length > 2) {
            if (titleLower.includes(token)) score += 20;
            if (catLower.includes(token)) score += 15;
            if (descLower.includes(token)) score += 5;
          }
        }

        return { ...c, matchScore: score };
      })
      .filter((c) => c.matchScore >= 10)
      .sort((a, b) => b.matchScore - a.matchScore);

    if (scoredCourses.length > 0) {
      const topMatches = scoredCourses.slice(0, 4);
      const matchesText = topMatches
        .map((c) => {
          const epCount = c._count?.episodes ?? 0;
          const episodeInfo = epCount > 0 ? ` (${epCount} ${epCount === 1 ? 'lesson' : 'lessons'})` : '';
          const priceInfo = c.accessLevel === 'FREE' ? 'Free' : c.price ? `₹${c.price}` : 'Gold / Platinum';
          const descPreview = cleanCourseSummary(c.description, 105);
          return `- **[${c.title.replace(/&amp;/g, '&')}](/watch/${c.id})**${episodeInfo}\n  *${c.category || 'Sanskrit'} • ${priceInfo}* — ${descPreview}`;
        })
        .join('\n');

      return (
        intro +
        `### 📚 Recommended Sanskrit Titles\n\n${matchesText}\n\n` +
        `🔎 Browse the full catalog on the [Explore Hub](/explore).`
      );
    }
  }

  // 23. Custom CMS Pages Matcher
  if (extraData?.customPages && extraData.customPages.length > 0) {
    for (const page of extraData.customPages) {
      const pTitle = page.title.toLowerCase();
      if (meaningfulTokens.some((t: string) => pTitle.includes(t)) || query.includes(pTitle)) {
        return (
          intro +
          `### ${page.title}\n\n${cleanCourseSummary(page.content, 320)}\n\nRead more on [${page.title}](/${page.slug}).`
        );
      }
    }
  }

  // 24. Helpful Guardrail / Fallback Overview
  return (
    intro +
    `I am **Vyoma Guru**, your guide for the Vyoma Sanskrit OTT platform. I can help you find:\n\n` +
    `- **Courses & Media**: [Explore Hub](/explore), [E-Books](/ebook), [Podcasts](/podcast), or [Games](/game)\n` +
    `- **Policies & Refunds**: [Privacy Policy](/privacy-policy), [Children's Privacy](/privacy-policy#section-14), [Terms](/terms-and-conditions), or [Refund Policy](/shipping-and-cancellation-and-refund-policy)\n` +
    `- **Account & Help**: [OTT 2.0 User Guide](/faq), [Verify Certificates](/certificate/verify), or [Subscription Plans](/subscribe)\n\n` +
    `Try asking specifically about a course topic, subscription plan, certificate, or policy!`
  );
}
