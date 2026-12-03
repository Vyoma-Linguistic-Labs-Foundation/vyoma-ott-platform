import prisma from '@/lib/prisma';

const fallbackBuckets = new Map<string, { count: number; expiresAt: number }>();

/**
 * Distributed fixed-window rate limiter backed by PostgreSQL (`RateLimitBucket`),
 * sharing attempt counters across ECS Fargate tasks with an in-memory fallback.
 */
export async function checkDistributedRateLimit(
  key: string,
  maxAttempts: number,
  windowMs: number
): Promise<boolean> {
  const now = Date.now();
  const expiresAt = new Date(now + windowMs);

  try {
    const existing = await prisma.rateLimitBucket.findUnique({ where: { key } });
    if (!existing || existing.expiresAt.getTime() <= now) {
      await prisma.rateLimitBucket.upsert({
        where: { key },
        create: { key, count: 1, expiresAt },
        update: { count: 1, expiresAt },
      });
      return true;
    }

    if (existing.count >= maxAttempts) {
      return false;
    }

    await prisma.rateLimitBucket.update({
      where: { key },
      data: { count: { increment: 1 } },
    });
    return true;
  } catch {
    const local = fallbackBuckets.get(key);
    if (!local || local.expiresAt <= now) {
      fallbackBuckets.set(key, { count: 1, expiresAt: now + windowMs });
      return true;
    }
    if (local.count >= maxAttempts) return false;
    local.count += 1;
    return true;
  }
}

export async function clearDistributedRateLimit(key: string): Promise<void> {
  fallbackBuckets.delete(key);
  try {
    await prisma.rateLimitBucket.deleteMany({ where: { key } });
  } catch {
    // ignore cleanup failures
  }
}
