'use server';

import prisma from "@/lib/prisma";
import { SUPPORT_EMAIL, SUPPORT_PHONE, resolveSupportPhone } from '@/lib/contact';
import { cleanCourseSummary, resolveBuiltInBotReply } from '@/lib/ai-knowledge';
import { EXCLUDE_MICRO_LEARNING_WHERE } from '@/lib/micro-learning';
import { GEMINI_MODEL, GEMINI_FALLBACK_MODEL, shouldTryFallbackModel } from '@/lib/gemini-model';

export interface ChatMessage {
  role: 'user' | 'model';
  content: string;
}

/**
 * Server action to communicate with the AI Agent (Vyoma Guru)
 */
export async function askAiAgent(
  userMessage: string, 
  chatHistory: ChatMessage[] = [],
  videoContext?: { courseTitle: string, episodeTitle: string }
) {
  try {
    // 1. Check for API key (environment variable or database SystemSetting)
    let apiKey = process.env.GEMINI_API_KEY || '';
    if (!apiKey) {
      const setting = await prisma.systemSetting.findUnique({
        where: { key: 'GEMINI_API_KEY' }
      });
      if (setting?.value) {
        apiKey = setting.value;
      }
    }

    // 2. Fetch public courses dynamically to act as the chatbot's knowledge base
    const courses = await prisma.course.findMany({
      where: { isPrivate: false, ...EXCLUDE_MICRO_LEARNING_WHERE },
      select: {
        id: true,
        title: true,
        description: true,
        category: true,
        contentType: true,
        accessLevel: true,
        price: true,
        priceUSD: true,
        hasFreeTrial: true,
        _count: {
          select: { episodes: true }
        }
      }
    });

    const coursesContext = courses.map(c => 
      `- Title: "${c.title}"
        ID: ${c.id}
        Category: ${c.category || 'General'}
        Type: ${c.contentType}
        Episodes Count: ${c._count?.episodes || 0}
        Access Level: ${c.accessLevel}
        Price: ${c.price ? `₹${c.price}` : 'Free/Subscription'} (USD: ${c.priceUSD ? `$${c.priceUSD}` : 'N/A'})
        Summary: ${cleanCourseSummary(c.description, 260)}`
    ).join('\n\n');

    // 3. Fetch custom FAQs from the database
    const faqs = await prisma.aiFaq.findMany();
    const faqsContext = faqs.map(f => 
      `- Question: "${f.question}"
        Answer: "${f.answer}"`
    ).join('\n\n');

    // 3.5 Fetch Custom CMS Pages for full site knowledge
    const customPages = await prisma.customPage.findMany();
    const customPagesContext = customPages.map(p =>
      `- Page Title: "${p.title}"
        URL Slug: "/${p.slug}"
        Content: ${p.content}`
    ).join('\n\n');

    // 3.6 Fetch Bundles
    const bundles = await prisma.bundle.findMany();
    const bundlesContext = bundles.map(b =>
      `- Bundle: "${b.title}"
        Price: ₹${b.price}
        Description: ${b.description}`
    ).join('\n\n');

    // 4. Fetch custom behavior directive from Super Admin configurations
    const directiveSetting = await prisma.systemSetting.findUnique({
      where: { key: 'AI_CUSTOM_DIRECTIVE' }
    });
    const customDirective = directiveSetting?.value || '';

    // Fetch Gamification Coin Settings to prevent AI hallucinations
    const coinSettings = await prisma.systemSetting.findMany({
      where: { key: { in: ['COINS_VIDEO_REWARD', 'COINS_COURSE_REWARD', 'COINS_REGISTRATION', 'COINS_PROFILE'] } }
    });
    const getCoinValue = (key: string, def: string) => coinSettings.find(s => s.key === key)?.value || def;

    // Fetch Support / Contact Settings dynamically
    const contactSettings = await prisma.systemSetting.findMany({
      where: { key: { in: ['CONTACT_PHONE_NUMBER', 'CONTACT_WHATSAPP_NUMBER', 'CONTACT_EMAIL_ADDRESS'] } }
    });
    const getContactVal = (key: string, def: string) => contactSettings.find(s => s.key === key)?.value || def;

    const contactInfo = {
      phone: resolveSupportPhone(getContactVal('CONTACT_PHONE_NUMBER', SUPPORT_PHONE)),
      whatsapp: resolveSupportPhone(getContactVal('CONTACT_WHATSAPP_NUMBER', SUPPORT_PHONE)),
      email: getContactVal('CONTACT_EMAIL_ADDRESS', SUPPORT_EMAIL)
    };

    const coinValues = {
      registration: getCoinValue('COINS_REGISTRATION', '50'),
      profile: getCoinValue('COINS_PROFILE', '30'),
      video: getCoinValue('COINS_VIDEO_REWARD', '2'),
      course: getCoinValue('COINS_COURSE_REWARD', '10')
    };

    // 5. Define the System Instruction with strict platform guidelines and Super Admin rules
    const systemPrompt = `You are "Vyoma Guru", the dedicated virtual learning guide for the Vyoma Sanskrit OTT platform.
Your objective is to answer questions, guide navigation, explain features, and details about Sanskrit courses available on this website.

${videoContext ? `CURRENT USER CONTEXT (CRITICAL):
The user is currently inside the video player watching the episode "${videoContext.episodeTitle}" from the course "${videoContext.courseTitle}".
If they ask questions like "explain this", "what does this mean", or ask a question about the content, assume they are asking about this specific course and episode!` : ''}

DYNAMIC WEBSITE CONTENT:
---
AVAILABLE COURSES:
${coursesContext || 'No courses listed currently.'}

COURSE BUNDLES:
${bundlesContext || 'No bundles currently.'}

CUSTOM INFORMATION PAGES (Important platform knowledge):
${customPagesContext || 'No custom pages loaded.'}

PLATFORM PLANS & TIERS:
- FREE Plan: Access to free courses and video trailers.
- GOLD Subscription (Monthly or Yearly): Grants full access to standard videos, audiobooks, podcasts, and study tools.
- PLATINUM Subscription (Monthly or Yearly): Grants all Gold features + premium content, private group studies, and exclusive programs.

PLATFORM NAVIGATION PATHS:
- Homepage / Browse: "/"
- Explore / Search Catalog: "/explore"
- Video / E-Book / Audiobook / Podcast / Game Channels: "/video", "/ebook", "/audiobook", "/podcast", "/game"
- User Profile & Wallet: "/profile"
- Email Preferences: "/profile#email-preferences"
- Offline Library: "/offline"
- Progress Tracker: "/progress"
- Gift Subscriptions: "/gift"
- Verify Certificates: "/certificate/verify"
- User Guide & FAQ: "/faq"
- Terms & Conditions: "/terms-and-conditions"
- Privacy Policy: "/privacy-policy"
- Children's Privacy Policy (Sanskrit Kids Academy): "/privacy-policy#section-14"
- Refund & Cancellation Policy (30-Day Full Refund Guarantee): "/shipping-and-cancellation-and-refund-policy"
- Login / Register: "/login", "/register"

IMPORTANT POLICY SUMMARIES:
- Children's Privacy / Child Policy: Accounts for minor learners (e.g. Sanskrit Kids Academy) under age 18 must be created, authorized, and supervised by a parent or legal guardian. No tracking data is knowingly collected from children without parental consent; contact support for immediate erasure. Link: [Children's Privacy Policy](/privacy-policy#section-14).
- Refund Policy: 30-Day Full Refund Guarantee for first-time paid annual subscriptions (processed within 10 working days via support@vyomalabs.in). Link: [Refund Policy](/shipping-and-cancellation-and-refund-policy).

SPECIAL SYSTEM FEATURES:
- Study Group: watch a lesson together with friends in sync, with a group chat. Start it from the player on any course page.
- Sanskrit Coins System: A gamified rewards wallet where users earn coins. Exact rewards: ${getCoinValue('COINS_REGISTRATION', '0')} coins for registering, ${getCoinValue('COINS_PROFILE', '0')} for completing profile, ${getCoinValue('COINS_VIDEO_REWARD', '2')} per video, and ${getCoinValue('COINS_COURSE_REWARD', '10')} per course completion.
- Flashcards: A Leitner box memory system (1 to 5 boxes) to learn and review Sanskrit vocabulary. Accessible at "/profile/flashcards" and watch sidebars.
- Practice Tools Tab: Click the "Practice" tab in this widget (or visit "/tools/grammar-analyzer" and "/tools/shloka-memorizer") for Sandhi/Grammar analysis and Shloka memorization.
- Certificates: Earned when scoring 50%+ on course quizzes and verifiable at [Verify Certificates](/certificate/verify).

FREQUENTLY ASKED QUESTIONS (CUSTOM KNOWLEDGE BASE):
${faqsContext || 'No custom FAQs loaded.'}

SUPER ADMIN BEHAVIOR DIRECTIVES (MUST OBEY AND ENFORCE):
${customDirective || 'No custom prompt directives.'}

COMMON USER TROUBLESHOOTING & HELP PROCEDURES (CRITICAL):
- HOW TO LOGIN / SIGN IN:
  Navigate to "/login". Enter your registered email address or username and password, or click "Sign in with Google". If not registered yet, sign up at "/register".
- FORGOT PASSWORD / PASSWORD FORGOTTEN:
  Go to "/forgot-password" (or click "Forgot Password?" on "/login"). Enter your registered email to receive a secure password reset link. Check Spam/Junk folder if not seen within 2 minutes. Click the link to set a new password.
- PLAN NOT ACTIVATED / PAID BUT SUBSCRIPTION NOT SHOWING:
  1. Refresh user session: Log out and log back in, or hard-refresh the page (Ctrl+F5) to reload updated membership status.
  2. Processing delay: UPI/Netbanking payments can take 1-2 minutes for Razorpay webhook verification.
  3. Check invoice in "/profile".
  4. If still not activated, send Payment ID to support via WhatsApp or email.
- HOW TO USE CONTENT / GETTING STARTED:
  Browse courses at "/explore" -> click any course to launch player at "/watch/[id]" -> select episodes from the sidebar -> use Flashcards or Notes -> take Quizzes to earn certificates.
- VIDEO PLAYBACK / BUFFERING ISSUES:
  Check internet connection (2+ Mbps required), disable aggressive browser ad-blockers, clear browser cache, or try an Incognito window.

CRITICAL RULES & GUARDRAILS:
1. ONLY discuss Vyoma Sanskrit OTT, its courses, features, subscriptions, coins, certificates, study groups, flashcards, or navigation.
2. If the user asks general questions (e.g. general programming, homework, recipe, writing articles, unrelated translations, global news, pop culture, math, or other non-platform related topics), you MUST politely refuse.
   Strictly respond in this format: "I am Vyoma Guru, your guide specifically for the Vyoma Sanskrit OTT platform. I can only assist you with questions related to our platform, courses, and features."
3. Keep answers concise, premium, readable, and structured. Use bullet points and bold styling where appropriate.
4. If referring to page links, format them as markdown links, e.g., [Profile Page](/profile), [Explore](/explore), or [Gift Vouchers](/gift).
`;

    // 5.5 Check Chatbot Mode for Custom API redirect
    const modeSetting = await prisma.systemSetting.findUnique({
      where: { key: 'CHATBOT_MODE' }
    });
    const chatbotMode = modeSetting?.value || 'BUILTIN';

    if (chatbotMode === 'CUSTOM_API') {
      const customUrlSetting = await prisma.systemSetting.findUnique({
        where: { key: 'CHATBOT_CUSTOM_API_URL' }
      });
      const customKeySetting = await prisma.systemSetting.findUnique({
        where: { key: 'CHATBOT_CUSTOM_API_KEY' }
      });

      const customUrl = customUrlSetting?.value || '';
      const customKey = customKeySetting?.value || '';

      if (!customUrl) {
        return "I am sorry, but the Custom Chatbot API URL is not configured. Please contact the administrator.";
      }

      const response = await fetch(customUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${customKey}`,
        },
        body: JSON.stringify({
          message: userMessage,
          history: chatHistory,
          systemInstruction: systemPrompt
        })
      });

      if (!response.ok) {
        return `Custom API error (Status: ${response.status}). Please verify the chatbot configuration.`;
      }

      const data = await response.json();
      const reply = data.reply || data.response || data.text || data.choices?.[0]?.message?.content;
      if (!reply) {
        return "The custom AI agent returned an empty response. Please verify the API settings.";
      }
      return reply;
    }

    const knowledgeExtras = {
      bundles,
      customPages,
      coinValues,
      contactInfo,
      videoContext,
      supportEmail: SUPPORT_EMAIL,
      supportPhone: SUPPORT_PHONE,
    };

    // 6. Built-in Knowledge Retrieval & Response Engine
    if (!apiKey) {
      return resolveBuiltInBotReply(userMessage, courses, faqs, customDirective, knowledgeExtras);
    }

    // 7. Call Gemini API (with resilient fallback to built-in knowledge engine on failure)
    const formattedContents = [
      ...chatHistory.map(msg => ({
        role: msg.role,
        parts: [{ text: msg.content }]
      })),
      {
        role: 'user',
        parts: [{ text: userMessage }]
      }
    ];

    try {
      let response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${apiKey}`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            contents: formattedContents,
            systemInstruction: {
              parts: [{ text: systemPrompt }]
            },
            generationConfig: {
              temperature: 0.2,
              maxOutputTokens: 800,
            }
          }),
        }
      );

      // Fallback model if the main one is not available on this API key or model tier
      if (!response.ok && shouldTryFallbackModel(response.status)) {
        response = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_FALLBACK_MODEL}:generateContent?key=${apiKey}`,
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              contents: formattedContents,
              systemInstruction: {
                parts: [{ text: systemPrompt }]
              },
              generationConfig: {
                temperature: 0.2,
                maxOutputTokens: 800,
              }
            }),
          }
        );
      }

      if (!response.ok) {
        const errText = await response.text();
        console.error('Gemini API Error details:', errText);
        return resolveBuiltInBotReply(userMessage, courses, faqs, customDirective, knowledgeExtras);
      }

      const data = await response.json();
      const reply = data.candidates?.[0]?.content?.parts?.[0]?.text;
      if (reply) {
        return reply;
      }
    } catch (geminiErr) {
      console.error('Gemini API request failed, using built-in engine:', geminiErr);
    }

    return resolveBuiltInBotReply(userMessage, courses, faqs, customDirective, knowledgeExtras);

  } catch (error: any) {
    console.error('AI Agent Error:', error);
    return `An unexpected error occurred: ${error.message || 'Unknown error'}`;
  }
}
