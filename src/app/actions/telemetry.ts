"use server";

import prisma from '@/lib/prisma';
import { getCurrentUser, requireStaff } from '@/lib/auth';

/**
 * Event types a browser may record (through /api/events or this action). Both are reachable by
 * anyone, so only harmless interaction events are accepted. Financial and account events
 * (PLAN_UPGRADE, AUTO_RENEWAL, GIFT_PURCHASED, ...) feed the orders, invoices and analytics
 * screens and must only ever be written by server code after a verified payment.
 */
const CLIENT_EVENT_TYPES = [
  'PAGE_VIEW',
  'BANNER_CLICK',
  'SEARCH',
  'SHARE',
  'PLAYBACK_START',
  'PLAYBACK_ERROR',
] as const;

const MAX_SOURCE_ID_LENGTH = 200;
const MAX_METADATA_LENGTH = 4000;

/**
 * Logs a client interaction event. Returns { success: false } for any event type that is not
 * in CLIENT_EVENT_TYPES, or for oversized input.
 */
export async function logTelemetryEvent(eventType: string, sourceId: string, metadata?: Record<string, any>) {
  try {
    if (!(CLIENT_EVENT_TYPES as readonly string[]).includes(eventType)) {
      return { success: false, error: 'Event type not allowed.' };
    }
    const metadataJson = metadata ? JSON.stringify(metadata) : null;
    if (String(sourceId).length > MAX_SOURCE_ID_LENGTH || (metadataJson && metadataJson.length > MAX_METADATA_LENGTH)) {
      return { success: false, error: 'Event too large.' };
    }

    const user = await getCurrentUser();
    
    await prisma.telemetryEvent.create({
      data: {
        eventType,
        sourceId: String(sourceId),
        userId: user?.id,
        metadata: metadataJson,
      }
    });
    
    return { success: true };
  } catch (error) {
    console.error("Failed to log telemetry event:", error);
    return { success: false };
  }
}

/**
 * Retrieves aggregate telemetry stats for the admin dashboard.
 */
export async function getTelemetryStats() {
  await requireStaff('staff');
  try {
    const totalEvents = await prisma.telemetryEvent.count();
    
    // Group by eventType
    const byTypeRaw = await prisma.telemetryEvent.groupBy({
      by: ['eventType'],
      _count: {
        _all: true,
      },
    });
    
    const byType = byTypeRaw.map(item => ({
      type: item.eventType,
      count: item._count._all
    }));

    // Top Banners
    const topBannersRaw = await prisma.telemetryEvent.groupBy({
      by: ['sourceId'],
      where: { eventType: 'BANNER_CLICK' },
      _count: { _all: true },
      orderBy: { _count: { sourceId: 'desc' } },
      take: 10
    });
    const topBanners = topBannersRaw.map(item => ({
      sourceId: item.sourceId,
      count: item._count._all
    }));

    // Recent events
    const recentEvents = await prisma.telemetryEvent.findMany({
      take: 50,
      orderBy: { createdAt: 'desc' }
    });

    return { success: true, totalEvents, byType, topBanners, recentEvents };
  } catch (error) {
    console.error("Failed to fetch telemetry stats:", error);
    return { success: false, totalEvents: 0, byType: [], topBanners: [], recentEvents: [] };
  }
}
