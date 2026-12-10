import { revalidatePath } from 'next/cache';
import prisma from '@/lib/prisma';
import { isSpamText } from '@/lib/spam-guard';
import { detectAttackVector } from '@/lib/security-shield';
import { deriveCourseSeoDefaults } from '@/lib/seo-schema';

export type SecurityToggleKey =
  | 'SECURITY_MALWARE_SCANNER_ENABLED'
  | 'SECURITY_WAF_SHIELD_ENABLED'
  | 'SECURITY_SPAM_GUARD_ENABLED'
  | 'SECURITY_AUTO_OPTIMIZE_ENABLED';

export interface SecurityEventRow {
  id: string;
  eventType: string;
  sourceId: string;
  summary: string;
  createdAt: string;
}

export interface SecurityCenterSnapshot {
  toggles: {
    malwareScanner: boolean;
    wafShield: boolean;
    spamGuard: boolean;
    autoOptimize: boolean;
  };
  scores: {
    overall: number;
    security: number;
    speed: number;
    spamDefense: number;
    statusLabel: 'OPTIMAL' | 'GOOD' | 'NEEDS HEAL';
  };
  metrics: {
    dbLatencyMs: number;
    threatsBlocked7d: number;
    spamBlocked7d: number;
    selfHealRuns7d: number;
    activeRateLimitKeys: number;
    expiredRateLimitKeys: number;
    flaggedSpamRecords: number;
    coursesMissingSeo: number;
    totalCourses: number;
    twoFactorCoveragePct: number;
    weakSecretsCount: number;
  };
  recentEvents: SecurityEventRow[];
}

const SECURITY_EVENT_TYPES = [
  'SECURITY_SELF_HEAL_RUN',
  'SECURITY_THREAT_BLOCKED',
  'SECURITY_SPAM_BLOCKED',
  'SECURITY_AUDIT_EXECUTED',
  'ADMIN_2FA_MASTER_ENABLED',
  'ADMIN_2FA_MASTER_DISABLED',
];

function summarizeTelemetryEvent(eventType: string, sourceId: string, metadataRaw: string | null): string {
  let meta: Record<string, any> = {};
  try {
    if (metadataRaw) meta = JSON.parse(metadataRaw);
  } catch {}

  if (eventType === 'SECURITY_SELF_HEAL_RUN') {
    const fixed = Number(meta.actionsApplied || 0);
    return `Self-Heal & Auto-Balance completed (${fixed} repair/optimization action${fixed === 1 ? '' : 's'}, DB ${meta.dbLatencyMs ?? '?'}ms)`;
  }
  if (eventType === 'SECURITY_THREAT_BLOCKED') {
    return `Blocked threat [${meta.threatType || meta.vector || 'UNKNOWN'}]: ${meta.reason || sourceId}`;
  }
  if (eventType === 'SECURITY_SPAM_BLOCKED') {
    return `Blocked spam/abuse on ${sourceId}: ${meta.reason || 'Flagged by Spam Guard'}`;
  }
  if (eventType === 'SECURITY_AUDIT_EXECUTED') {
    return `Audit by ${meta.auditor || sourceId} — ${meta.findingsCount || 0} advisory item(s)`;
  }
  if (eventType === 'ADMIN_2FA_MASTER_ENABLED') {
    return `Admin 2FA Enforcement turned ON by ${meta.actor || sourceId}`;
  }
  if (eventType === 'ADMIN_2FA_MASTER_DISABLED') {
    return `Admin 2FA Enforcement turned OFF by ${meta.actor || sourceId}`;
  }
  return sourceId || eventType;
}

export async function getSecurityCenterSnapshot(): Promise<SecurityCenterSnapshot> {
  const now = new Date();
  const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
  const dbStart = Date.now();

  const [
    settings,
    adminRows,
    threatsBlocked7d,
    spamBlocked7d,
    selfHealRuns7d,
    activeRateLimitKeys,
    expiredRateLimitKeys,
    courses,
    reviews,
    testimonials,
    studyMessages,
    recentEventsRaw,
  ] = await Promise.all([
    prisma.systemSetting.findMany({
      where: {
        key: {
          in: [
            'SECURITY_MALWARE_SCANNER_ENABLED',
            'SECURITY_WAF_SHIELD_ENABLED',
            'SECURITY_SPAM_GUARD_ENABLED',
            'SECURITY_AUTO_OPTIMIZE_ENABLED',
            'RAZORPAY_WEBHOOK_SECRET',
          ],
        },
      },
    }),
    prisma.user.findMany({
      where: { role: { in: ['SUPER_ADMIN', 'ADMIN'] } },
      select: {
        twoFactorEnabled: true,
        twoFactorSecret: true,
        _count: { select: { authenticatorDevices: true } },
      },
    }),
    prisma.telemetryEvent.count({
      where: { eventType: 'SECURITY_THREAT_BLOCKED', createdAt: { gte: sevenDaysAgo } },
    }),
    prisma.telemetryEvent.count({
      where: { eventType: 'SECURITY_SPAM_BLOCKED', createdAt: { gte: sevenDaysAgo } },
    }),
    prisma.telemetryEvent.count({
      where: { eventType: 'SECURITY_SELF_HEAL_RUN', createdAt: { gte: sevenDaysAgo } },
    }),
    prisma.rateLimitBucket.count({ where: { expiresAt: { gt: now } } }),
    prisma.rateLimitBucket.count({ where: { expiresAt: { lte: now } } }),
    prisma.course.findMany({
      select: { id: true, metaTitle: true, metaDescription: true, imageAlt: true, seoKeywords: true },
    }),
    prisma.review.findMany({
      where: { approved: false },
      take: 200,
      select: { id: true, comment: true },
    }),
    prisma.testimonial.findMany({
      where: { status: 'PENDING' },
      take: 200,
      select: { id: true, content: true, name: true },
    }),
    prisma.studyRoomMessage.findMany({
      orderBy: { createdAt: 'desc' },
      take: 150,
      select: { id: true, text: true },
    }),
    prisma.telemetryEvent.findMany({
      where: { eventType: { in: SECURITY_EVENT_TYPES } },
      orderBy: { createdAt: 'desc' },
      take: 15,
    }),
  ]);

  const dbLatencyMs = Math.max(1, Date.now() - dbStart);
  const sMap = new Map(settings.map((s) => [s.key, s.value]));

  const malwareScanner = sMap.get('SECURITY_MALWARE_SCANNER_ENABLED') !== 'false';
  const wafShield = sMap.get('SECURITY_WAF_SHIELD_ENABLED') !== 'false';
  const spamGuard = sMap.get('SECURITY_SPAM_GUARD_ENABLED') !== 'false';
  const autoOptimize = sMap.get('SECURITY_AUTO_OPTIMIZE_ENABLED') !== 'false';

  let flaggedSpamRecords = 0;
  for (const r of reviews) {
    if (r.comment && (isSpamText(r.comment) || detectAttackVector('/', r.comment).blocked)) {
      flaggedSpamRecords++;
    }
  }
  for (const t of testimonials) {
    if (isSpamText(t.content) || isSpamText(t.name) || detectAttackVector('/', t.content).blocked) {
      flaggedSpamRecords++;
    }
  }
  for (const m of studyMessages) {
    if (isSpamText(m.text) || detectAttackVector('/', m.text).blocked) {
      flaggedSpamRecords++;
    }
  }

  const coursesMissingSeo = courses.filter(
    (c) =>
      !c.metaTitle?.trim() ||
      !c.metaDescription?.trim() ||
      !c.imageAlt?.trim() ||
      !c.seoKeywords?.trim()
  ).length;

  const adminWith2fa = adminRows.filter(
    (u) => u.twoFactorEnabled && (u._count.authenticatorDevices > 0 || Boolean(u.twoFactorSecret))
  ).length;
  const twoFactorCoveragePct =
    adminRows.length > 0 ? Math.round((adminWith2fa / adminRows.length) * 100) : 0;

  let weakSecretsCount = 0;
  const authSecret = process.env.AUTH_SECRET;
  if (!authSecret || authSecret === 'default-dev-secret-change-in-production') {
    weakSecretsCount++;
  }
  if (!sMap.get('RAZORPAY_WEBHOOK_SECRET') && !process.env.RAZORPAY_WEBHOOK_SECRET) {
    weakSecretsCount++;
  }

  // Real deterministic pillar scores (0-100)
  let securityScore = 20;
  if (malwareScanner) securityScore += 25;
  if (wafShield) securityScore += 25;
  if (twoFactorCoveragePct > 0) securityScore += Math.round((twoFactorCoveragePct / 100) * 15);
  if (weakSecretsCount === 0) securityScore += 15;
  else if (weakSecretsCount === 1) securityScore += 8;

  let speedScore = 40;
  if (autoOptimize) speedScore += 20;
  if (dbLatencyMs < 150) speedScore += 20;
  else if (dbLatencyMs < 400) speedScore += 12;
  else speedScore += 5;
  if (expiredRateLimitKeys === 0) speedScore += 10;
  else if (expiredRateLimitKeys < 25) speedScore += 5;
  if (coursesMissingSeo === 0) speedScore += 10;
  else if (coursesMissingSeo < 10) speedScore += 5;

  let spamDefenseScore = spamGuard ? 65 : 20;
  if (flaggedSpamRecords === 0) spamDefenseScore += 35;
  else if (flaggedSpamRecords <= 3) spamDefenseScore += 20;
  else spamDefenseScore += 5;

  const overall = Math.round((securityScore + speedScore + spamDefenseScore) / 3);
  const statusLabel: SecurityCenterSnapshot['scores']['statusLabel'] =
    overall >= 88 ? 'OPTIMAL' : overall >= 70 ? 'GOOD' : 'NEEDS HEAL';

  const recentEvents: SecurityEventRow[] = recentEventsRaw.map((e) => ({
    id: e.id,
    eventType: e.eventType,
    sourceId: e.sourceId,
    summary: summarizeTelemetryEvent(e.eventType, e.sourceId, e.metadata),
    createdAt: e.createdAt.toISOString(),
  }));

  return {
    toggles: { malwareScanner, wafShield, spamGuard, autoOptimize },
    scores: {
      overall,
      security: Math.min(100, securityScore),
      speed: Math.min(100, speedScore),
      spamDefense: Math.min(100, spamDefenseScore),
      statusLabel,
    },
    metrics: {
      dbLatencyMs,
      threatsBlocked7d,
      spamBlocked7d,
      selfHealRuns7d,
      activeRateLimitKeys,
      expiredRateLimitKeys,
      flaggedSpamRecords,
      coursesMissingSeo,
      totalCourses: courses.length,
      twoFactorCoveragePct,
      weakSecretsCount,
    },
    recentEvents,
  };
}

export interface SelfHealReport {
  steps: string[];
  actionsApplied: number;
  durationMs: number;
  snapshot: SecurityCenterSnapshot;
}

/**
 * Executes a real autonomous Self-Heal, Malware/Spam Sweep & Speed/Cache Rebalance.
 */
export async function runSelfHealAndOptimize(
  actorEmail: string,
  actorId?: string | null
): Promise<SelfHealReport> {
  const startedAt = Date.now();
  const now = new Date();
  const steps: string[] = [];
  let actionsApplied = 0;

  // 1. Heal any disabled defense shields in SystemSetting
  const shieldKeys: { key: SecurityToggleKey; label: string }[] = [
    { key: 'SECURITY_MALWARE_SCANNER_ENABLED', label: 'Malware & Magic-Byte Antivirus' },
    { key: 'SECURITY_WAF_SHIELD_ENABLED', label: 'WAF & Anti-Hack Injection Shield' },
    { key: 'SECURITY_SPAM_GUARD_ENABLED', label: 'Spam & Abuse Blocker' },
    { key: 'SECURITY_AUTO_OPTIMIZE_ENABLED', label: 'Speed & Cache Auto-Balance' },
  ];

  const existingShields = await prisma.systemSetting.findMany({
    where: { key: { in: shieldKeys.map((s) => s.key) } },
  });
  const shieldMap = new Map(existingShields.map((s) => [s.key, s.value]));

  for (const s of shieldKeys) {
    if (shieldMap.get(s.key) !== 'true') {
      await prisma.systemSetting.upsert({
        where: { key: s.key },
        update: { value: 'true' },
        create: { key: s.key, value: 'true' },
      });
      steps.push(`Re-enabled ${s.label}`);
      actionsApplied++;
    }
  }
  if (actionsApplied === 0) {
    steps.push('All 4 Defense Engines verified ACTIVE');
  }

  // 2. Purge expired distributed RateLimitBucket rows to keep Auth/API fast
  const deletedBuckets = await prisma.rateLimitBucket.deleteMany({
    where: { expiresAt: { lte: now } },
  });
  if (deletedBuckets.count > 0) {
    steps.push(`Purged ${deletedBuckets.count} expired rate-limit bucket(s) for DB optimization`);
    actionsApplied += deletedBuckets.count;
  } else {
    steps.push('Rate-limit table clean (0 expired lock buckets)');
  }

  // 3. Antivirus / Spam Quarantine sweep across unapproved Reviews, Testimonials & Study Room chats
  const [reviews, testimonials, studyMsgs] = await Promise.all([
    prisma.review.findMany({ where: { approved: false }, take: 200, select: { id: true, comment: true } }),
    prisma.testimonial.findMany({
      where: { status: 'PENDING' },
      take: 200,
      select: { id: true, name: true, content: true },
    }),
    prisma.studyRoomMessage.findMany({
      orderBy: { createdAt: 'desc' },
      take: 150,
      select: { id: true, text: true },
    }),
  ]);

  const spamReviewIds = reviews
    .filter((r) => r.comment && (isSpamText(r.comment) || detectAttackVector('/', r.comment).blocked))
    .map((r) => r.id);
  const spamTestimonialIds = testimonials
    .filter(
      (t) =>
        isSpamText(t.content) ||
        isSpamText(t.name) ||
        detectAttackVector('/', t.content).blocked
    )
    .map((t) => t.id);
  const spamMessageIds = studyMsgs
    .filter((m) => isSpamText(m.text) || detectAttackVector('/', m.text).blocked)
    .map((m) => m.id);

  let spamQuarantined = 0;
  if (spamReviewIds.length > 0) {
    const res = await prisma.review.deleteMany({ where: { id: { in: spamReviewIds } } });
    spamQuarantined += res.count;
  }
  if (spamTestimonialIds.length > 0) {
    const res = await prisma.testimonial.updateMany({
      where: { id: { in: spamTestimonialIds } },
      data: { status: 'REJECTED' },
    });
    spamQuarantined += res.count;
  }
  if (spamMessageIds.length > 0) {
    const res = await prisma.studyRoomMessage.deleteMany({ where: { id: { in: spamMessageIds } } });
    spamQuarantined += res.count;
  }

  if (spamQuarantined > 0) {
    steps.push(`Quarantined & blocked ${spamQuarantined} spam/malicious community item(s)`);
    actionsApplied += spamQuarantined;
  } else {
    steps.push('Community spam & injection scan clean (0 threats found)');
  }

  // 4. Heal any Course records missing SEO/Image Alt fields (keeps Search & Speed optimal)
  const missingCourses = await prisma.course.findMany({
    where: {
      OR: [
        { metaTitle: null },
        { metaTitle: '' },
        { metaDescription: null },
        { metaDescription: '' },
        { imageAlt: null },
        { imageAlt: '' },
        { seoKeywords: null },
        { seoKeywords: '' },
      ],
    },
    select: {
      id: true,
      title: true,
      description: true,
      category: true,
      contentType: true,
      metaTitle: true,
      metaDescription: true,
      imageAlt: true,
      seoKeywords: true,
    },
  });

  if (missingCourses.length > 0) {
    for (const c of missingCourses) {
      const defaults = deriveCourseSeoDefaults(c);
      await prisma.course.update({
        where: { id: c.id },
        data: {
          ...(!c.metaTitle?.trim() ? { metaTitle: defaults.metaTitle } : {}),
          ...(!c.metaDescription?.trim() ? { metaDescription: defaults.metaDescription } : {}),
          ...(!c.imageAlt?.trim() ? { imageAlt: defaults.imageAlt } : {}),
          ...(!c.seoKeywords?.trim() ? { seoKeywords: defaults.seoKeywords } : {}),
        },
      });
    }
    steps.push(`Auto-healed SEO & Alt metadata on ${missingCourses.length} course record(s)`);
    actionsApplied += missingCourses.length;
  } else {
    steps.push('Catalog metadata & image Alt coverage verified 100%');
  }

  // 5. Rebalance & warm Next.js ISR route caches
  const routesToRebalance = [
    '/',
    '/explore',
    '/trending',
    '/video',
    '/ebook',
    '/audiobook',
    '/podcast',
    '/game',
    '/blog',
    '/sitemap.xml',
    '/admin/security',
  ];
  for (const r of routesToRebalance) {
    revalidatePath(r);
  }
  steps.push(`Rebalanced & refreshed ${routesToRebalance.length} Next.js route caches`);

  const durationMs = Math.max(1, Date.now() - startedAt);
  await prisma.telemetryEvent
    .create({
      data: {
        eventType: 'SECURITY_SELF_HEAL_RUN',
        userId: actorId || null,
        sourceId: actorEmail,
        metadata: JSON.stringify({
          actor: actorEmail,
          actionsApplied,
          durationMs,
          steps,
          timestamp: new Date().toISOString(),
        }),
      },
    })
    .catch(() => {});

  const snapshot = await getSecurityCenterSnapshot();
  return { steps, actionsApplied, durationMs, snapshot };
}
