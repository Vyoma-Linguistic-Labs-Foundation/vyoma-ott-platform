import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { requireStaff } from '@/lib/auth';
import { csvCell } from '@/lib/leads-shared';

export const dynamic = 'force-dynamic';

/** CSV of every email-form lead, for Admin → Growth & Leads (admins only). */
export async function GET() {
  try {
    await requireStaff('admin');
  } catch {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }
  const [leads, releases] = await Promise.all([
    prisma.lead.findMany({ orderBy: { createdAt: 'desc' } }),
    prisma.upcomingRelease.findMany({ select: { id: true, title: true } }),
  ]);
  const titles = new Map(releases.map(r => [r.id, r.title]));
  const header = ['email', 'name', 'status', 'source', 'has_account', 'notify_me', 'subscribed_at', 'unsubscribed_at'];
  const rows = leads.map(l => [
    l.email, l.name, l.status, l.source, l.userId ? 'yes' : 'no',
    l.interests.map(id => titles.get(id) || id).join('; '), l.consentAt, l.unsubscribedAt,
  ].map(csvCell).join(','));
  const csv = '﻿' + [header.map(csvCell).join(','), ...rows].join('\r\n');
  return new NextResponse(csv, {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="vyoma-leads-${new Date().toISOString().slice(0, 10)}.csv"`,
      'Cache-Control': 'no-store',
    },
  });
}
