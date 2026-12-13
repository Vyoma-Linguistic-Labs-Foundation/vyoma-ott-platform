import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { computeMatchScores } from '@/lib/match-score';

export const dynamic = 'force-dynamic';

/** GET: the logged-in user's personal match percent per course id ({} for guests or no history). */
export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ scores: {} });
    const scores = await computeMatchScores(user.id, (user as any).interests);
    return NextResponse.json({ scores });
  } catch (e) {
    console.error('match-scores failed', e);
    return NextResponse.json({ scores: {} });
  }
}
