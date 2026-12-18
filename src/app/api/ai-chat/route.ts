import { NextResponse } from 'next/server';
import { GoogleGenAI } from '@google/genai';
import { checkDistributedRateLimit } from '@/lib/rate-limit';
import { GEMINI_MODEL } from '@/lib/gemini-model';
import prisma from '@/lib/prisma';

const RATE_WINDOW_MS = 60 * 1000; // 1 minute
const MAX_REQUESTS_PER_WINDOW = 15;

function getClientIp(req: Request): string {
  const forwarded = req.headers.get('x-forwarded-for');
  if (forwarded) return forwarded.split(',')[0].trim();
  return req.headers.get('x-real-ip') || 'anonymous';
}

export async function POST(req: Request) {
  try {
    const rateOk = await checkDistributedRateLimit(
      `ai:${getClientIp(req)}`,
      MAX_REQUESTS_PER_WINDOW,
      RATE_WINDOW_MS
    );
    if (!rateOk) {
      return NextResponse.json(
        { reply: 'Too many requests. Please wait a minute before asking another question.' },
        { status: 429 }
      );
    }

    const body = await req.json().catch(() => null);
    const rawMessage = typeof body?.message === 'string' ? body.message.trim() : '';
    if (!rawMessage) {
      return NextResponse.json({ error: 'Message is required.' }, { status: 400 });
    }
    const message = rawMessage.slice(0, 1500);

    const rawHistory = Array.isArray(body?.history) ? body.history.slice(-10) : [];

    // Server env first, then the key saved in Admin → AI Settings (same as the chat widget)
    const apiKey =
      process.env.GEMINI_API_KEY ||
      (await prisma.systemSetting.findUnique({ where: { key: 'GEMINI_API_KEY' } }).catch(() => null))?.value ||
      '';
    if (!apiKey) {
      return NextResponse.json({ reply: 'AI Assistant is currently offline. Please contact support.' });
    }

    const ai = new GoogleGenAI({ apiKey });

    // Formatting history for Gemini (roles: 'user' or 'model')
    const formattedHistory = rawHistory
      .filter((msg: any) => msg && typeof msg.content === 'string')
      .map((msg: any) => ({
        role: msg.role === 'user' ? 'user' : 'model',
        parts: [{ text: msg.content.slice(0, 1000) }]
      }));

    const systemInstruction = `You are the Vyoma OTT AI Learning Assistant. You guide users across courses, curriculum, policies (/privacy-policy, /privacy-policy#section-14 for Children's Privacy, /terms-and-conditions, /shipping-and-cancellation-and-refund-policy for 30-day refunds), user guides (/faq), certificate verification (/certificate/verify), and subscription features (Free, Gold, Platinum with 15% annual savings). Keep answers concise, friendly, helpful, and format links cleanly in markdown.`;

    const chat = ai.chats.create({
      model: GEMINI_MODEL,
      config: {
        systemInstruction,
        temperature: 0.7,
      }
    });

    // We can't pass history directly into create() in the same way with the newest SDK easily,
    // so we'll just append it to the current message for this simple implementation.
    let fullContext = '';
    if (formattedHistory.length > 0) {
      fullContext += "Previous Conversation:\n" + formattedHistory.map((h:any) => `${h.role}: ${h.parts[0].text}`).join("\n") + "\n\n";
    }
    fullContext += `Current User Message: ${message}`;

    const response = await chat.sendMessage({ message: fullContext });

    return NextResponse.json({ reply: response.text });
  } catch (error) {
    console.error('AI Chat Error:', error);
    return NextResponse.json({ reply: 'I encountered an error. Please try again.' });
  }
}
