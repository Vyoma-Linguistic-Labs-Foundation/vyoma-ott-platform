import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { runContactSync } from '@/lib/mailmodo';

/**
 * Nightly catch-up sync of users to Mailmodo (scheduled job "mailmodo-sync").
 * Real-time syncs cover sign-ups, profile and plan changes; this picks up anything they missed,
 * such as plans that expired and opt-outs. ?full=true resyncs every user.
 */
export async function GET(req: Request) {
  const cronSecret = process.env.CRON_SECRET;
  const isCron = Boolean(cronSecret) && req.headers.get('authorization') === `Bearer ${cronSecret}`;
  if (!isCron) {
    const user = await getCurrentUser();
    if (!user || (user.role !== 'ADMIN' && user.role !== 'SUPER_ADMIN')) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
  }

  const full = new URL(req.url).searchParams.get('full') === 'true';
  const result = await runContactSync({ full });
  // "not enabled" is a normal state, not a failed job
  const status = result.success || result.error === 'Mailmodo is not enabled.' ? 200 : 500;
  return NextResponse.json(result, { status });
}
