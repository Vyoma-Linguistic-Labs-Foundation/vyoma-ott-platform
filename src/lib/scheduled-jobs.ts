import prisma from './prisma';

/**
 * Daily jobs run by the app itself, so no extra AWS scheduler (and no extra IAM) is needed.
 *
 * Every app task checks every 10 minutes. A job runs once per day (India time), after its hour:
 * the first task to claim the day in SystemSetting (one atomic upsert) calls the job's cron
 * endpoint on itself with CRON_SECRET; the other tasks see the day already claimed and skip.
 *
 * Enabled per environment with SCHEDULED_JOBS (stack parameter ScheduledJobs), e.g.
 * "whatsapp-reminders,lifecycle-emails,mailmodo-sync". Empty = nothing runs. These jobs message real users.
 */
const JOBS: Record<string, { path: string; hourIst: number }> = {
  'whatsapp-reminders': { path: '/api/cron/whatsapp-reminders', hourIst: 10 },
  'lifecycle-emails': { path: '/api/cron/lifecycle-emails', hourIst: 11 },
  'mailmodo-sync': { path: '/api/cron/mailmodo-sync', hourIst: 3 },
};

const CHECK_EVERY_MS = 10 * 60 * 1000;
const JOB_TIMEOUT_MS = 15 * 60 * 1000;
const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

function log(level: 'info' | 'error', msg: string, extra: Record<string, unknown> = {}) {
  // JSON lines: "level":"error" feeds the AppErrors CloudWatch metric/alarm
  const line = JSON.stringify({ level, event: 'scheduled_job', msg, ...extra });
  if (level === 'error') console.error(line); else console.log(line);
}

/** Today's date and hour in India time, e.g. { day: '2026-12-03', hour: 10 } */
function istNow() {
  const ist = new Date(Date.now() + IST_OFFSET_MS);
  return { day: ist.toISOString().slice(0, 10), hour: ist.getUTCHours() };
}

/**
 * Claims today's run of a job. One statement, so concurrent tasks cannot both win: the row is
 * created, or updated only when its stored day is earlier than today. Returns true for the winner.
 */
async function claimToday(job: string, day: string): Promise<boolean> {
  const key = `JOB_LAST_RUN_${job.toUpperCase().replace(/-/g, '_')}`;
  const changed = await prisma.$executeRaw`
    INSERT INTO "SystemSetting" ("key", "value", "updatedAt") VALUES (${key}, ${day}, now())
    ON CONFLICT ("key") DO UPDATE SET "value" = EXCLUDED."value", "updatedAt" = now()
    WHERE "SystemSetting"."value" < EXCLUDED."value"`;
  return changed > 0;
}

async function runJob(job: string, path: string) {
  const started = Date.now();
  const port = process.env.PORT || '3000';
  try {
    const res = await fetch(`http://127.0.0.1:${port}${path}`, {
      headers: { Authorization: `Bearer ${process.env.CRON_SECRET}` },
      signal: AbortSignal.timeout(JOB_TIMEOUT_MS),
    });
    const body = (await res.text()).slice(0, 500);
    if (!res.ok) {
      log('error', `job ${job} failed`, { job, status: res.status, body, ms: Date.now() - started });
    } else {
      log('info', `job ${job} done`, { job, status: res.status, body, ms: Date.now() - started });
    }
  } catch (e: any) {
    log('error', `job ${job} failed`, { job, error: e?.message, ms: Date.now() - started });
  }
}

async function tick(enabled: string[]) {
  const { day, hour } = istNow();
  for (const job of enabled) {
    const { path, hourIst } = JOBS[job];
    if (hour < hourIst) continue;
    try {
      if (await claimToday(job, day)) {
        log('info', `job ${job} starting`, { job, day });
        await runJob(job, path);
      }
    } catch (e: any) {
      log('error', `job ${job} could not be claimed`, { job, error: e?.message });
    }
  }
}

let started = false;

export function startScheduledJobs() {
  if (started) return;
  const requested = (process.env.SCHEDULED_JOBS || '').split(',').map(s => s.trim()).filter(Boolean);
  const enabled = requested.filter(j => j in JOBS);
  const unknown = requested.filter(j => !(j in JOBS));
  if (unknown.length) log('error', 'unknown scheduled jobs ignored', { unknown, known: Object.keys(JOBS) });
  if (!enabled.length) return;
  if (!process.env.CRON_SECRET) {
    log('error', 'scheduled jobs need CRON_SECRET; none will run', { enabled });
    return;
  }
  started = true;
  log('info', 'scheduled jobs enabled', { enabled, schedule: Object.fromEntries(enabled.map(j => [j, `daily after ${JOBS[j].hourIst}:00 IST`])) });

  // First check shortly after start (the app is warmed up by then), then every 10 minutes
  setTimeout(() => { tick(enabled).catch(() => {}); }, 2 * 60 * 1000).unref();
  setInterval(() => { tick(enabled).catch(() => {}); }, CHECK_EVERY_MS).unref();
}
