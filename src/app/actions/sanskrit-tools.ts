'use server';

import prisma from "@/lib/prisma";
import { GEMINI_MODEL, GEMINI_FALLBACK_MODEL, shouldTryFallbackModel } from '@/lib/gemini-model';

/** Plain message for a failed Gemini call (details go to the server log only). */
function geminiErrorMessage(status: number): string {
  if (status === 400 || status === 401 || status === 403) {
    return 'The grammar analyzer is not set up correctly right now (AI key rejected). Please let the admin team know.';
  }
  if (status === 404) return 'The grammar analyzer needs an update (the AI model it uses is no longer available). Please let the admin team know.';
  if (status === 429) return 'The grammar analyzer is busy right now. Please try again in a minute.';
  if (status >= 500) return 'The AI service is having trouble right now. Please try again in a few minutes.';
  return 'Grammar analysis failed. Please try again.';
}

/**
 * Returns { success, data } or { success: false, error } instead of throwing: errors thrown from a
 * Server Action reach the browser in production only as a generic "Server Components render" message.
 */
export async function analyzeSanskritGrammar(text: string): Promise<{ success: true; data: any } | { success: false; error: string }> {
  try {
    if (!text || !text.trim()) {
      return { success: false, error: 'Please enter a Sanskrit phrase.' };
    }
    if (text.length > 1000) {
      return { success: false, error: 'Please enter a shorter phrase (up to 1000 characters).' };
    }

    let apiKey = '';
    
    // 1. Check for specific Sanskrit Hub key in DB
    const sanskritSetting = await prisma.systemSetting.findUnique({
      where: { key: 'SANSKRIT_GEMINI_KEY' }
    });
    if (sanskritSetting?.value) {
      apiKey = sanskritSetting.value;
    }

    // 2. Fall back to global chatbot key in DB
    if (!apiKey) {
      const globalSetting = await prisma.systemSetting.findUnique({
        where: { key: 'GEMINI_API_KEY' }
      });
      if (globalSetting?.value) {
        apiKey = globalSetting.value;
      }
    }

    // 3. Fall back to environment variable
    if (!apiKey) {
      apiKey = process.env.GEMINI_API_KEY || '';
    }

    if (!apiKey) {
      console.error('Grammar Analyzer: no Gemini key (SANSKRIT_GEMINI_KEY / GEMINI_API_KEY setting or env)');
      return { success: false, error: 'The grammar analyzer is not set up yet. Please let the admin team know.' };
    }

    const prompt = `Analyze the following Sanskrit text: "${text}".
Provide the response strictly as a JSON object with the following fields:
1. "translation": Full English translation.
2. "sandhiSplit": Array of objects showing Sandhi split (compound words). Each object should contain:
   - "word": The original compound word.
   - "split": Array of individual words (components).
   - "rule": The Sandhi rule applied (in simple English/Sanskrit terms).
3. "wordsBreakdown": Array of objects for each Sanskrit word in the sentence. Each object should contain:
   - "word": The word as it appears in the sentence.
   - "root": The dictionary base form (Pratipadika for nouns, Dhatu for verbs).
   - "pos": Part of Speech (Noun, Verb, Indeclinable, Pronoun, Adjective).
   - "analysis": Grammatical analysis (e.g., Vibhakti (Case), Linga (Gender), Vachana (Number) for nouns; Lakara (Tense), Purusha (Person), Vachana for verbs).

Make sure the JSON is valid and only return the JSON, no markdown formatting.`;

    let response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${apiKey}`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: prompt }] }],
          generationConfig: {
            temperature: 0.1,
            responseMimeType: "application/json",
          }
        }),
      }
    );

    if (!response.ok && shouldTryFallbackModel(response.status)) {
      response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_FALLBACK_MODEL}:generateContent?key=${apiKey}`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            contents: [{ role: 'user', parts: [{ text: prompt }] }],
            generationConfig: {
              temperature: 0.1,
              responseMimeType: "application/json",
            }
          }),
        }
      );
    }

    if (!response.ok) {
      const detail = await response.text().catch(() => '');
      console.error(`Grammar Analyzer: Gemini HTTP ${response.status}: ${detail.slice(0, 500)}`);
      return { success: false, error: geminiErrorMessage(response.status) };
    }

    const data = await response.json();
    const replyText = data.candidates?.[0]?.content?.parts?.[0]?.text;

    if (!replyText) {
      console.error('Grammar Analyzer: empty Gemini response', JSON.stringify(data).slice(0, 500));
      return { success: false, error: 'No analysis came back for this phrase. Please try again or rephrase it.' };
    }

    const cleanedReply = replyText.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
    try {
      return { success: true, data: JSON.parse(cleanedReply) };
    } catch {
      console.error('Grammar Analyzer: could not parse Gemini JSON', cleanedReply.slice(0, 500));
      return { success: false, error: 'The analysis came back incomplete. Please try again.' };
    }
  } catch (error: any) {
    console.error('Grammar Analyzer Error:', error);
    return { success: false, error: 'Grammar analysis failed. Please check your connection and try again.' };
  }
}
